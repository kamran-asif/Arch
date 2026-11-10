from collections import OrderedDict
import threading


class DeliveryDedupCache:
    """Thread-safe bounded LRU set tracking processed webhook delivery IDs."""

    def __init__(self, max_entries: int = 10000):
        if max_entries <= 0:
            raise ValueError("max_entries must be positive")
        self._max_entries = max_entries
        self._lock = threading.Lock()
        self._entries: "OrderedDict[str, int]" = OrderedDict()

    def check_and_record(self, source: str, delivery_id: str, timestamp: int = 0) -> bool:
        """
        Return True if (source, delivery_id) is seen for the first time and record it;
        return False if it is a duplicate redelivery.
        """
        key = f"{source}:{delivery_id}"
        with self._lock:
            if key in self._entries:
                self._entries.move_to_end(key)
                return False
            if len(self._entries) >= self._max_entries:
                self._entries.popitem(last=False)
            self._entries[key] = timestamp
            return True
