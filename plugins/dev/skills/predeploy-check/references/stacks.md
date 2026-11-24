# Особенности наших стеков

Здесь только то, что проверять при деплое.

## Cloudflare Pages (+ Workers, D1, R2)
Типичные проекты: приложения на Pages + D1.
- Деплой пушем в `main` или `wrangler pages deploy`. Откат: прошлый деплой в панели Pages (Deployments → Rollback) или `wrangler rollback` для Workers.
- Секреты только через `wrangler secret put` / переменные проекта, не в `wrangler.toml` и не в коде.
- Заголовки (CSP и др.) — файл `_headers` в папке выкладки.
- D1: индексы проверять `EXPLAIN QUERY PLAN`; копия перед миграцией: `wrangler d1 export <db> --remote --output backup.sql` (файл хранить вне репозитория).
- Логи: `wrangler tail` или Workers Logs в панели.

## Supabase
Типичные проекты: приложения с рейтингом в таблице `scores`.
- В клиенте только anon/publishable key. Service role key — только на сервере.
- RLS включён на всех таблицах, политики проверены под анонимом и под чужим пользователем (пункт 1).
- Advisors в панели (security, performance) без красных пунктов.

## Oracle Cloud: Docker Compose + Caddy
Проекты: Nura, Telegram-трекер задач (`~/team-tasks-bot`, сеть `nura_default`).
- Деплой: `deploy/deploy.sh` (rsync + `docker compose up -d --build`). Для трекера обязателен `DEPLOY_NURA_NETWORK=1`, иначе мини-приложение отдаёт 502.
- Caddy держит Caddyfile через bind-mount: после правки файла контейнер пересоздавать (`--force-recreate caddy`), иначе остаётся старая конфигурация.
- Бэкапы тома сейчас лежат на том же сервере — пункт 13 для этих проектов открыт, пока копии не уходят наружу.
- Откат: прошлый коммит + `deploy.sh`; тег прошлого образа.
- Логи: `docker compose logs --tail=200 <service>`.

## Боты на Маке через launchd
Проекты: Telegram-инбокс, MLBB-бот.
- Перезапуск службы: скрипты `deploy/mac/install.sh`. Лог: `~/Library/Logs/<bot>.log`.
- Токены в Связке ключей или `.env` с правами 600, не в git.
- Python: `pip-audit` по requirements (пункт 14).

## GitHub Pages
Проект: личный сайт. Статика без бэкенда: важны пункты 11 (ничего секретного в репозитории, он публичный) и 15 (CSP через `<meta http-equiv>`, заголовки Pages не настраиваются).

## Vercel
План для телеграм-бота. Секреты в Environment Variables, откат — Promote прошлого деплоя. Заголовки — `vercel.json` → `headers`.

## Express / Node-сервер (как приложения из AI Studio)
- `helmet` для заголовков, `express-rate-limit` для лимитов, `cors({ origin: [...] })` с явным списком.
- Проверка прав в middleware на каждом закрытом маршруте, а не в клиенте.
