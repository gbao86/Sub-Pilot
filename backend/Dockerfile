FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

RUN apt-get update && apt-get install -y --no-install-recommends \
    ffmpeg \
    fontconfig \
    libnss3 \
    libatk1.0-0 \
    libgbm1 \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY backend/requirements.txt /app/backend/requirements.txt
RUN pip install --no-cache-dir -r /app/backend/requirements.txt \
    && playwright install chromium \
    && playwright install-deps chromium

COPY backend /app/backend
RUN mkdir -p /usr/share/fonts/custom \
    && cp -r /app/backend/services/processor/presets/fonts/. /usr/share/fonts/custom/ \
    && fc-cache -f -v

EXPOSE 8000

CMD ["python", "-m", "backend.entrypoints.docker_worker"]
