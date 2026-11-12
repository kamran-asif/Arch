import sys
from pathlib import Path

WEBHOOKS_DIR = Path(__file__).resolve().parent.parent / "webhooks"
if str(WEBHOOKS_DIR) not in sys.path:
    sys.path.insert(0, str(WEBHOOKS_DIR))

from dedup_cache import DeliveryDedupCache  # noqa: E402


def test_delivery_dedup_suppresses_retries_and_evicts_oldest_lru():
    cache = DeliveryDedupCache(max_entries=2)
    assert cache.check_and_record("github", "deliv-1", 100) is True
    # Immediate duplicate returns False
    assert cache.check_and_record("github", "deliv-1", 101) is False
    # Same ID on different provider namespace is distinct
    assert cache.check_and_record("slack", "deliv-1", 102) is True
    # Third distinct entry evicts least-recently-used ("github:deliv-1" was refreshed at t=101, Wait: move_to_end refreshed github:deliv-1 before slack:deliv-1, so github:deliv-1 is oldest!)
    assert cache.check_and_record("jira", "deliv-2", 103) is True
    assert cache.check_and_record("github", "deliv-1", 104) is True
