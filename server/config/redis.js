/**
 * ACROCARE — Redis Configuration
 * Creates separate publisher and subscriber clients.
 * Publisher: used by services to publish events.
 * Subscriber: used by WebSocket server to receive events and push to clients.
 */
require('dotenv').config();
const { createClient } = require('redis');

const REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379';

// Publisher client (for services and workers)
const publisher = createClient({ url: REDIS_URL });
// Subscriber client (for WebSocket server - must not be shared)
const subscriber = createClient({ url: REDIS_URL });

publisher.on('error', err => console.error('[Redis Publisher Error]', err));
subscriber.on('error', err => console.error('[Redis Subscriber Error]', err));

async function connectRedis() {
  await publisher.connect();
  await subscriber.connect();
  console.log('✅ Redis connected (publisher + subscriber)');
}

/**
 * Publish a JSON event to a Redis channel.
 * IMPORTANT: Never include wellness note content in events.
 */
async function publishEvent(channel, event) {
  if (!publisher.isReady) return;
  await publisher.publish(channel, JSON.stringify(event));
}

/**
 * Redis channel constants
 */
const CHANNELS = {
  APPOINTMENTS: 'acrocare:appointments',
  SESSIONS: 'acrocare:sessions',
  NOTIFICATIONS: 'acrocare:notifications',
  WAITLIST: 'acrocare:waitlist',
  OVERRUN: 'acrocare:overrun',
  ADMIN: 'acrocare:admin',
};

module.exports = { publisher, subscriber, connectRedis, publishEvent, CHANNELS };
