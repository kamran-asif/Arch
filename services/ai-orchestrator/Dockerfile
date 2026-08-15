FROM python:3.11-slim
WORKDIR /app
COPY services/ai-orchestrator/requirements.txt ./requirements.txt
RUN pip install --no-cache-dir -r requirements.txt
COPY proto ./proto
COPY scripts ./scripts
COPY services/search-service/hybrid_ranker.py ./services/search-service/hybrid_ranker.py
COPY services/ai-orchestrator ./services/ai-orchestrator
RUN python scripts/compile_protos.py
EXPOSE 50053
CMD ["python", "services/ai-orchestrator/main.py"]
