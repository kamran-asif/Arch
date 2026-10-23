class TokenBucketRateLimiter {
  constructor({ capacity = 12, refillPerSec = 2 } = {}) {
    this.capacity = capacity;
    this.refillPerSec = refillPerSec;
    this.buckets = new Map();
  }

  allow(clientKey, nowMs = Date.now()) {
    if (!clientKey) return false;
    let state = this.buckets.get(clientKey);
    if (!state) {
      state = { tokens: this.capacity, lastRefillMs: nowMs };
      this.buckets.set(clientKey, state);
    }

    const elapsedSec = Math.max(0, (nowMs - state.lastRefillMs) / 1000);
    if (elapsedSec > 0) {
      state.tokens = Math.min(this.capacity, state.tokens + elapsedSec * this.refillPerSec);
      state.lastRefillMs = nowMs;
    }

    if (state.tokens < 1) {
      return false;
    }
    state.tokens -= 1;
    return true;
  }
}

module.exports = { TokenBucketRateLimiter };
