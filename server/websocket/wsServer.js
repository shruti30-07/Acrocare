/**
 * ACROCARE — WebSocket Server (Feature 3: Push-Based Live Notifications)
 *
 * - Authenticates connections via JWT token in query string
 * - Subscribes to all Redis channels
 * - Routes messages to authorized connected clients only
 * - Handles reconnection and stale connection cleanup
 * - Never exposes wellness note content in payloads
 */
const { WebSocketServer } = require('ws');
const jwt = require('jsonwebtoken');
const { subscriber, CHANNELS } = require('../config/redis');

const clients = new Map(); // userId → Set<WebSocket>

/**
 * authenticate WebSocket connection via ?token=... query param
 */
function authenticateWsConnection(req) {
  try {
    const url = new URL(req.url, 'http://localhost');
    const token = url.searchParams.get('token');
    if (!token) return null;
    return jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    return null;
  }
}

/**
 * sendToUser — Send a JSON message to all WebSocket connections for a user.
 */
function sendToUser(userId, message) {
  const userSockets = clients.get(userId);
  if (!userSockets) return;

  const data = JSON.stringify(message);
  for (const ws of userSockets) {
    if (ws.readyState === 1 /* OPEN */) {
      try {
        ws.send(data);
      } catch (err) {
        console.error('[WS] Send error:', err);
      }
    }
  }
}

/**
 * sendToRole — Send to all users of a specific role (e.g., admin broadcasts).
 */
function sendToRole(role, message) {
  for (const [userId, sockets] of clients.entries()) {
    for (const ws of sockets) {
      if (ws.userRole === role && ws.readyState === 1) {
        try {
          ws.send(JSON.stringify(message));
        } catch {}
      }
    }
  }
}

/**
 * Handle incoming Redis messages and route to appropriate WebSocket clients.
 */
async function handleRedisMessage(channel, messageStr) {
  let event;
  try {
    event = JSON.parse(messageStr);
  } catch {
    return;
  }

  switch (channel) {
    case CHANNELS.NOTIFICATIONS: {
      // Route to specific user
      if (event.targetUserId) {
        sendToUser(event.targetUserId, {
          type: 'NOTIFICATION',
          notification: event.notification
        });
      }
      break;
    }

    case CHANNELS.APPOINTMENTS: {
      // Notify involved parties
      if (event.studentId || event.studentUserId) {
        sendToUser(event.studentUserId || event.studentId, {
          type: 'APPOINTMENT_UPDATE',
          event
        });
      }
      // Notify counsellor
      if (event.counsellorUserId) {
        sendToUser(event.counsellorUserId, { type: 'APPOINTMENT_UPDATE', event });
      }
      // Notify admin role
      sendToRole('admin', { type: 'APPOINTMENT_UPDATE', event });
      break;
    }

    case CHANNELS.SESSIONS: {
      if (event.studentUserId) {
        sendToUser(event.studentUserId, { type: 'SESSION_UPDATE', event });
      }
      if (event.counsellorUserId) {
        sendToUser(event.counsellorUserId, { type: 'SESSION_UPDATE', event });
      }
      sendToRole('admin', { type: 'SESSION_UPDATE', event });
      break;
    }

    case CHANNELS.OVERRUN: {
      if (event.studentUserId) {
        sendToUser(event.studentUserId, { type: 'OVERRUN_UPDATE', event });
      }
      if (event.counsellorUserId) {
        sendToUser(event.counsellorUserId, { type: 'OVERRUN_UPDATE', event });
      }
      sendToRole('admin', { type: 'OVERRUN_UPDATE', event });
      break;
    }

    case CHANNELS.WAITLIST: {
      if (event.studentUserId) {
        sendToUser(event.studentUserId, { type: 'WAITLIST_UPDATE', event });
      }
      sendToRole('admin', { type: 'WAITLIST_UPDATE', event });
      break;
    }

    case CHANNELS.ADMIN: {
      sendToRole('admin', { type: 'ADMIN_UPDATE', event });
      break;
    }
  }
}

/**
 * initWebSocketServer — Attaches WS server to existing HTTP server.
 */
async function initWebSocketServer(httpServer) {
  const wss = new WebSocketServer({ server: httpServer, path: '/ws' });

  // Subscribe to all Redis channels
  const allChannels = Object.values(CHANNELS);
  for (const channel of allChannels) {
    await subscriber.subscribe(channel, handleRedisMessage);
  }
  console.log(`✅ WebSocket server subscribed to ${allChannels.length} Redis channels`);

  wss.on('connection', (ws, req) => {
    const user = authenticateWsConnection(req);
    if (!user) {
      ws.close(4001, 'Unauthorized');
      return;
    }

    ws.userId = user.id;
    ws.userRole = user.role;

    // Add to clients map
    if (!clients.has(user.id)) {
      clients.set(user.id, new Set());
    }
    clients.get(user.id).add(ws);

    console.log(`[WS] Connected: ${user.email} (${user.role}) — ${clients.size} unique users online`);

    // Send welcome/confirmation
    ws.send(JSON.stringify({
      type: 'CONNECTED',
      message: 'Real-time connection established',
      userId: user.id,
      timestamp: new Date().toISOString()
    }));

    // Heartbeat: respond to pings
    ws.isAlive = true;
    ws.on('pong', () => { ws.isAlive = true; });

    ws.on('message', (data) => {
      try {
        const msg = JSON.parse(data);
        if (msg.type === 'PING') {
          ws.send(JSON.stringify({ type: 'PONG', timestamp: new Date().toISOString() }));
        }
      } catch {}
    });

    ws.on('close', () => {
      const userSockets = clients.get(user.id);
      if (userSockets) {
        userSockets.delete(ws);
        if (userSockets.size === 0) clients.delete(user.id);
      }
      console.log(`[WS] Disconnected: ${user.email}`);
    });

    ws.on('error', (err) => {
      console.error(`[WS] Error for ${user.email}:`, err.message);
    });
  });

  // Heartbeat interval — clean up dead connections every 30s
  const heartbeat = setInterval(() => {
    wss.clients.forEach(ws => {
      if (!ws.isAlive) {
        ws.terminate();
        return;
      }
      ws.isAlive = false;
      ws.ping();
    });
  }, 30000);

  wss.on('close', () => clearInterval(heartbeat));

  return wss;
}

module.exports = { initWebSocketServer, sendToUser, sendToRole };
