class BoundedIdempotencyCache {
  constructor(maxEntries = 5000) {
    this.maxEntries = maxEntries;
    this.seen = new Map();
  }

  has(key) {
    return Boolean(key) && this.seen.has(key);
  }

  get(key) {
    if (!key || !this.seen.has(key)) return null;
    const val = this.seen.get(key);
    // Refresh insertion order for LRU behavior
    this.seen.delete(key);
    this.seen.set(key, val);
    return val;
  }

  set(key, value) {
    if (!key) return;
    if (this.seen.has(key)) {
      this.seen.delete(key);
    } else if (this.seen.size >= this.maxEntries) {
      const oldestKey = this.seen.keys().next().value;
      this.seen.delete(oldestKey);
    }
    this.seen.set(key, value);
  }
}

module.exports = { BoundedIdempotencyCache };
