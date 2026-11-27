.PHONY: protos test test-py test-node bench up down

protos:
	python scripts/compile_protos.py

test-py:
	pytest -v

test-node:
	node tests/test_auth_jwt.js
	node tests/test_user_service.js
	node tests/test_notification_service.js
	node tests/test_rate_limiter.js

test: test-py test-node

bench:
	python benchmarks/bench_hybrid_rrf.py

up:
	docker compose up -d --build

down:
	docker compose down
