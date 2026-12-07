# Signal

Personal task and planning app (PHP 8.5-FPM + MariaDB 11) at signal.labjag.com; code lives in this folder.

## Run
- Compose file is in the parent folder, ~/docker/signal (not here): `docker compose up -d --build`. Code is bind-mounted, so PHP/JS edits go live without a restart.
- Request path: Cloudflare tunnel -> nginx-proxy -> apache-proxy (~/docker/apache-proxy, serves static files and .htaccess) -> signal-app (PHP-FPM :9000) -> signal-db.
- Database volume: signal-db-data (prod_db-prod-data is kept as a fallback).

## Test
- No test suite. Lint PHP and run real DB checks inside the signal-app / signal-db containers (no local php). Never test against the live `signal` database.

## Deploy
- No CI. Edit code here; rebuild only when the Dockerfile changes. Schema SQL is in sql/.

## Rules
- Never commit .env, keys, passwords or tokens, and never print them. Settings live in ~/docker/signal/.env.
- Ask before deleting data, force-pushing, or dropping databases or volumes.
- Tell the Citric Code session about changes its short description of this app should record.
