const assert = require('assert');
const { TokenBucketRateLimiter } = require('../services/chat-service/rate_limiter');

const limiter = new TokenBucketRateLimiter({ capacity: 3, refillPerSec: 1 });
const baseMs = 1_700_000_000_000;

assert.strictEqual(limiter.allow('client-1', baseMs), true);
assert.strictEqual(limiter.allow('client-1', baseMs), true);
assert.strictEqual(limiter.allow('client-1', baseMs), true);
// 4th immediate burst request is throttled
assert.strictEqual(limiter.allow('client-1', baseMs), false);

// Separate client has independent bucket
assert.strictEqual(limiter.allow('client-2', baseMs), true);

// After 1.2s, 1 token refills for client-1
assert.strictEqual(limiter.allow('client-1', baseMs + 1200), true);

console.log('All ChatService token-bucket rate limiter tests passed.');
