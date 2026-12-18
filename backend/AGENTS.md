# AGENTS.md — backend

Сначала прочитай корневой [`../AGENTS.md`](../AGENTS.md): процесс OpenSpec и правила Git действуют и здесь.

## Что здесь

HTTP API: Node.js 24 + TypeScript + Express 5, база PostgreSQL (`docker compose up -d` в корне). ORM ещё не выбрана, не добавляй её без изменения в OpenSpec. Без `DATABASE_URL` бэкенд работает без базы: пула нет, ready отвечает `db: "off"`.

MCP-сервер `POST /mcp` для ИИ-агентов и построение схем на сервере — [ADR-0027](../docs/adr/0027-mcp-server.md).

## Правила папки

- Каждый входящий запрос проверяй Zod-схемой из `@writechart/shared`.
- Не импортируй код из `frontend/`.
- Секреты и адреса бери только из переменных окружения. Новые переменные добавляй в корневой `.env.example` без значений.
- Права доступа проверяй на сервере всегда, даже если фронт уже что-то скрыл.

## Запросы и ошибки

- Проверка запроса — `Schema.parse(req.body)` прямо в обработчике маршрута: тип выводится из схемы, `ZodError` сам уходит в обработчик ошибок (Express 5 передаёт исключения из async-обработчиков) → 400 `validation_failed`. Своего `validate()`-middleware не делай.
- Ожидаемая ошибка — `throw new AppError(status, code, message)` из `src/lib/errors.ts`; `code` — строчные латинские буквы и `_`. Ответ собирает один обработчик `src/lib/http/error-handler.ts` в формате `ApiError` из `@writechart/shared/api-error`.
- Всё прочее обработчик отдаёт как 500 `internal_error` с общим текстом; стек пишется только в лог. Сам не пиши `res.status(4xx/5xx).json(...)` с другим форматом. Единственное исключение — 503 от `GET /api/health/ready`: его тело `{ status, db }` задаёт `ReadyResponse` (`specs/api-health`), мониторинг читает его как ответ проверки, а не как ошибку API.

## Тесты

- Vitest + Supertest, файлы `*.test.ts` рядом с кодом. Граница теста — HTTP-ответ `createApp`; тестовые маршруты добавляй через `registerRoutes`, без моков.
- Настоящая база `writechart_test` в Docker (`DATABASE_URL_TEST` из корневого `.env`), без моков базы. Перед `yarn test`: скопируй `.env.example` в `.env` и запусти `docker compose up -d`. Без базы `src/test-global-setup.ts` роняет тесты с этой подсказкой.
- Ответы с ошибкой разбирай схемой `ApiError`, ответы маршрутов — их схемами из `shared`: так тест проверяет и контракт.

## Структура

```
src/
  app.ts            # createApp({ pool?, logger, mcp?, registerRoutes? }): middleware, маршруты, 404, ошибки; без listen
  server.ts         # env → logger → pool (только при DATABASE_URL) → пул построения → createApp → listen; мягкая остановка
  config/env.ts     # Zod-схема переменных окружения, parseEnv(source)
  lib/              # общее: db.ts, logger.ts, errors.ts
    http/           # обработчик ошибок, client-ip.ts (IP за доверенным прокси и его хеш с солью для логов)
    limits/         # rate-limiter.ts (окна минута/день), concurrency.ts (одновременные вызовы на ключ)
    worker-pool/    # worker_threads: очередь с потолком, таймаут с заменой потока
  modules/<фича>/   # код фичи: <фича>.router.ts и тесты рядом
    render/         # код → схема в потоке: parsers.ts, render.ts, png.ts (resvg), export-svg.ts, render.worker.ts, fonts/
    mcp/            # протокол: mcp.router.ts, mcp-server.ts, call-guard.ts (лимиты вызова), tools/
```

- Новая фича — новая папка `src/modules/<фича>/`. Имена файлов — kebab-case.
- Зависимости (`pool`, `logger`, `mcp`) `createApp` получает аргументом; `pool` необязателен. Глобального состояния нет.
- `render` не знает про MCP; `mcp` — только протокол, лимиты и логи. Код пользователя не пишется в лог.
- Сборка (`vite build`): `dist/server.js`, `dist/render-worker.js`, wasm и шрифты в `dist/render-assets/`, `@resvg/*` (нативный бинарник) в `dist/node_modules/`. Новый файл, который поток читает с диска, добавляй и в `render/assets.ts`, и в плагин `backend/vite.config.ts`.
- Логи — через `req.log` в обработчике (в строке есть id запроса) или через общий логгер. `console` не используй ([ADR-0015](../docs/adr/0015-logging-pino.md)). Исключение — ошибка env на старте, когда логгера ещё нет.

## Правила кода

В dev Node 24 исполняет `.ts` сам, без сборки: он только стирает типы ([ADR-0014](../docs/adr/0014-backend-build-and-runtime.md)). Поэтому:

- Импорт своих файлов — с расширением `.ts`: `import { createApp } from "./app.ts"`.
- Типы импортируй через `import type`.
- Нельзя `enum`, `namespace` с кодом и parameter properties (`constructor(private x)`). Вместо `enum` — объект `as const` или union строк.

Нарушения ловит `yarn typecheck` (`module: nodenext`, `erasableSyntaxOnly`).
