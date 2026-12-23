FROM node:24-bookworm-slim AS web
WORKDIR /app/frontend
COPY frontend/package*.json ./
RUN npm install --no-audit --no-fund
COPY frontend/ ./
ENV VITE_HIREIQ_CLOUD=1
RUN npm run build

FROM python:3.12-slim-bookworm
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 HIREIQ_CLOUD=1
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates && rm -rf /var/lib/apt/lists/*
COPY backend/requirements.txt /app/backend/requirements.txt
RUN pip install --no-cache-dir -r /app/backend/requirements.txt
COPY backend/ /app/backend/
COPY --from=web /app/frontend/dist /app/frontend/dist
RUN useradd --create-home --uid 10001 hireiq
USER hireiq
WORKDIR /app/backend
EXPOSE 10000
CMD ["sh", "-c", "exec python -m uvicorn deploy:app --host 0.0.0.0 --port ${PORT:-10000} --workers 1"]
