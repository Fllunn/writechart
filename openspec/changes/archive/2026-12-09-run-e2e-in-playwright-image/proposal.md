# E2E в CI в образе Playwright, таймауты задач и замеры времени

## Why

В PR #66 задача `e2e` висела больше 6 минут на `playwright install --with-deps chromium --only-shell`: apt медленно качал системные пакеты (dbus, шрифты, libasound2) с `azure.archive.ubuntu.com`, до `yarn e2e` дело не дошло. Обычно шаг занимает 15–40 секунд. Ни у одной задачи CI нет `timeout-minutes`, поэтому зависшая задача висит до лимита GitHub — 6 часов. [Issue #72](https://github.com/Fllunn/writechart/issues/72)

Вторая причина красного CI — замер времени `core/tests/sheets/timing.test.ts` (требование «Время укладки»: < 500 мс). В CI он идёт только внутри `yarn coverage`, под счётчиками V8 и рядом с остальными тестами, и падает с 503 мс, хотя сама укладка занимает ~60 мс. Владелец проекта решил исправить это в этом же изменении, без отдельного issue.

## What Changes

- **Задача `e2e` идёт в контейнере** `mcr.microsoft.com/playwright:v1.65.1-noble` — официальном образе Playwright (Microsoft, Ubuntu 24.04) с Chromium и системными библиотеками. Шаг `playwright install --with-deps` убираем: apt в CI больше не вызывается. Контейнер под root, `options: --ipc=host --init`.
- **База из контейнера** доступна по имени сервиса: `DATABASE_URL_TEST` с хостом `postgres:5432`, проброс `ports` в `e2e` не нужен.
- **Версия Playwright закреплена:** `@playwright/test` в `e2e/package.json` — `1.65.1` вместо `^1.65.1`. Тест в `scripts/` проверяет, что тег образа в `ci.yml` совпадает с версией пакета `playwright` в `yarn.lock`: расхождение ловится в `check` и локально в `yarn test`, а не на запуске `e2e`.
- **`timeout-minutes`:** `check` — 20, `e2e` — 15, `quality-guard` — 25. Зависание обрывается за минуты, задачу можно перезапустить.
- **Замеры времени вне прогона покрытия.** Тест переименован в `layout-time.perf.test.ts`; `yarn coverage` исключает `**/*.perf.test.ts`, новый скрипт `yarn test:perf` гоняет только замеры, без покрытия и в одиночку — отдельным шагом в `check` после `yarn coverage`. Требование спеки не меняется. `quality-guard` считает тесты без исключения, число тестов не меняется.
- **Документы:** ADR-0024 «E2E в образе Playwright, таймауты и замеры времени», строка в `docs/adr/README.md`, раздел CI в `docs/architecture.md` и `e2e/AGENTS.md`, комментарии в `ci.yml`.

## Не делаем

- Кэш `~/.cache/ms-playwright`: по документации Playwright восстановление кэша не быстрее скачивания, а системные пакеты под Linux не кэшируются — зависание было именно на apt.
- Повтор установки на `ubuntu-latest`: повтор идёт к тому же медленному зеркалу.
- Запасной шаг `playwright install` на случай медленной загрузки образа: зависание обрывает таймаут.
- Закрепление образа по digest (`@sha256:…`): образ официальный, тег версии сверяет тест.
- Контейнер для `check` и `quality-guard`: браузер им не нужен, apt они не вызывают.
- Локальный запуск E2E не меняется: `yarn workspace @writechart/e2e playwright install chromium --only-shell` остаётся для разработчиков.

## Capabilities

Изменение касается CI и инструментов разработки. Требования к поведению приложения не меняются (`skip_specs: true`).

## Impact

- Изменяемые файлы (под CODEOWNERS владельца): `.github/workflows/ci.yml`, `.github/workflows/quality-guard.yml`, корневой `package.json` (`coverage`, `coverage:detail`, `test:perf`), `core/AGENTS.md`.
- Переименование `core/tests/sheets/timing.test.ts` → `layout-time.perf.test.ts`, содержимое теста не меняется. `e2e/playwright.config.ts` не меняется.
- `e2e/package.json` — точная версия `@playwright/test`; `yarn.lock` не меняется (уже 1.65.1).
- Новые файлы: `scripts/playwright-image.mjs` и `scripts/playwright-image.test.mjs` (под CODEOWNERS), `docs/adr/0024-e2e-playwright-image.md`.
- Документы: `docs/adr/README.md`, `docs/architecture.md`, `e2e/AGENTS.md`, `core/AGENTS.md`.
- Обновление Playwright теперь — три правки в одном PR: версия в `e2e/package.json`, `yarn.lock`, тег образа в `ci.yml`; тест не даст забыть тег.
- Новых зависимостей нет. Проверка на GitHub — пробный прогон CI в PR, его запускает человек.
