/**
 * ACROCARE — Main Server Entry Point
 * Starts Express API + WebSocket server + background workers.
 */
require('dotenv').config();

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const http = require('http');

const { connectRedis, subscriber, CHANNELS } = require('./config/redis');
const { initWebSocketServer } = require('./websocket/wsServer');
const { startOverrunDetector, stopOverrunDetector } = require('./workers/overrunDetector');
const { startWaitlistMatcher, stopWaitlistMatcher, triggerWaitlistMatch } = require('./workers/waitlistMatcher');
const { apiLimiter } = require('./middleware/rateLimiter');

// Routes
const authRoutes = require('./routes/auth');
const counsellorRoutes = require('./routes/counsellors');
const appointmentRoutes = require('./routes/appointments');
const sessionRoutes = require('./routes/sessions');
const waitlistRoutes = require('./routes/waitlist');
const wellnessRoutes = require('./routes/wellness');
const notificationRoutes = require('./routes/notifications');
const adminRoutes = require('./routes/admin');
const studentRoutes = require('./routes/students');

const app = express();
const PORT = process.env.PORT || 3001;

// --- Security middleware ---
app.use(helmet({
  crossOriginEmbedderPolicy: false,
  contentSecurityPolicy: false,
}));

app.use(cors({
  origin: process.env.CLIENT_URL || 'http://localhost:5173',
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));

app.use(express.json({ limit: '10kb' }));
app.use(express.urlencoded({ extended: false }));
app.use(apiLimiter);

// --- Health check ---
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString(), service: 'ACROCARE API' });
});

// --- API Routes ---
app.use('/api/auth', authRoutes);
app.use('/api/students', studentRoutes);
app.use('/api/counsellors', counsellorRoutes);
app.use('/api/appointments', appointmentRoutes);
app.use('/api/sessions', sessionRoutes);
app.use('/api/waitlist', waitlistRoutes);
app.use('/api/wellness-records', wellnessRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/admin', adminRoutes);

// --- 404 handler ---
app.use((req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

// --- Global error handler ---
app.use((err, req, res, next) => {
  console.error('[Express Error]', err);
  // Never expose internal error details in production
  res.status(err.status || 500).json({
    error: process.env.NODE_ENV === 'production' ? 'Internal server error' : err.message
  });
});

// --- Create HTTP server ---
const httpServer = http.createServer(app);

// --- Subscribe to Redis appointment events to trigger waitlist matcher ---
async function setupRedisSubscriptions() {
  await subscriber.subscribe(CHANNELS.APPOINTMENTS, async (messageStr) => {
    try {
      const event = JSON.parse(messageStr);
      if (event.type === 'APPOINTMENT_CANCELLED' && event.counsellorId) {
        await triggerWaitlistMatch({
          counsellorId: event.counsellorId,
          slotId: event.slotId,
          scheduledStart: event.scheduledStart,
          scheduledEnd: event.scheduledEnd
        });
      }
    } catch (err) {
      console.error('[Redis APPOINTMENT subscription]', err);
    }
  });
}

// --- Start everything ---
async function startServer() {
  try {
    // Connect Redis
    await connectRedis();

    // Initialize WebSocket server (subscribes to Redis channels)
    await initWebSocketServer(httpServer);

    // Set up additional Redis subscriptions
    await setupRedisSubscriptions();

    // Start background workers
    startOverrunDetector();
    startWaitlistMatcher();

    // Start HTTP server
    httpServer.listen(PORT, () => {
      console.log(`\n🚀 ACROCARE Server running on port ${PORT}`);
      console.log(`   API:       http://localhost:${PORT}/api`);
      console.log(`   WebSocket: ws://localhost:${PORT}/ws`);
      console.log(`   Health:    http://localhost:${PORT}/health`);
      console.log(`   Mode:      ${process.env.NODE_ENV || 'development'}\n`);
    });

    // Graceful shutdown
    const shutdown = async (signal) => {
      console.log(`\n[${signal}] Shutting down gracefully...`);
      stopOverrunDetector();
      stopWaitlistMatcher();
      httpServer.close(() => {
        console.log('HTTP server closed');
        process.exit(0);
      });
    };

    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));

  } catch (err) {
    console.error('Failed to start server:', err);
    process.exit(1);
  }
}

startServer();

module.exports = { app, httpServer }; // For testing
