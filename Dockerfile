FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PORT=8000

WORKDIR /app

COPY requirements.txt .
RUN apt-get update \
    && apt-get install -y --no-install-recommends libgomp1 \
    && rm -rf /var/lib/apt/lists/* \
    && python -m pip install --no-cache-dir --upgrade pip \
    && python -m pip install --no-cache-dir -r requirements.txt

COPY app ./app
COPY src ./src
COPY models ./models

EXPOSE 8000

CMD ["sh", "-c", "exec gunicorn app.app:app --bind 0.0.0.0:${PORT:-8000} --workers 1 --threads 2 --timeout 120"]
