import { Queue } from 'bullmq';
import IORedis from 'ioredis';

let _connection;
let _queue;

export function getRedisConnection() {
  if (_connection) return _connection;
  const redisUrl = process.env.REDIS_URL || 'redis://localhost:6379';

  // lazyConnect prevents immediate connection spam during server startup
  _connection = new IORedis(redisUrl, { maxRetriesPerRequest: null, lazyConnect: true });
  _connection.on('error', () => {
    // avoid noisy logs; endpoints will surface actionable errors when used
  });
  return _connection;
}

export function getTranscriptionQueue() {
  if (_queue) return _queue;
  _queue = new Queue('transcriptions', { connection: getRedisConnection() });
  return _queue;
}

