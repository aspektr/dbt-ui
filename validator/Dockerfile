FROM python:3.13-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    DBT_SEND_ANONYMOUS_USAGE_STATS=false \
    PORT=8080

RUN pip install --no-cache-dir \
    dbt-core==1.12.3 \
    dbt-duckdb==1.11.0

COPY packages.yml dbt_project.yml /opt/dbt-validator-dependencies/
RUN dbt deps --project-dir /opt/dbt-validator-dependencies

WORKDIR /app

RUN useradd --system --uid 1001 --create-home validator

COPY --chown=validator:validator server.py ./server.py

USER validator

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8080/health', timeout=3)" || exit 1

CMD ["python", "server.py"]
