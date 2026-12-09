# План реализации #72

## 1. Версия Playwright и тест сверки

- [x] 1.1 В `e2e/package.json` заменить `"@playwright/test": "^1.65.1"` на `"1.65.1"` (решение 6). Проверить: `yarn install` не меняет `yarn.lock` кроме строки диапазона в записи `@writechart/e2e`, `resolution` остаётся `playwright@npm:1.65.1`; `yarn deps` зелёный.
- [x] 1.2 Написать `scripts/playwright-image.mjs` и `scripts/playwright-image.test.mjs` (решение 5): разбор тега образа из `ci.yml`, версии `playwright` из `yarn.lock`, точной версии `@playwright/test` из `e2e/package.json`; юнит-тесты на образцах (тег найден; тега нет или два — ошибка; версия из записи lock-файла; диапазон `^` — ошибка) и тест репозитория на равенство трёх версий с сообщением, какие места обновить. Тест репозитория пишется до шага 2.1 и падает, пока в `ci.yml` нет образа. Проверить: `yarn test:scripts` — юнит-тесты зелёные, тест репозитория красный с понятным сообщением.

## 2. Workflow

- [x] 2.1 `.github/workflows/ci.yml`, задача `e2e` (решения 1–4): `container` с `mcr.microsoft.com/playwright:v1.65.1-noble` и `options: --ipc=host --init`; убрать `ports` у сервиса и шаг `playwright install`; `DATABASE_URL_TEST` с хостом `postgres`; комментарии о причине (образ вместо apt, синхрон тега с тестом из 1.2). Проверить: `yarn test:scripts` полностью зелёный (тест репозитория из 1.2 проходит); временная правка тега на `v1.65.0` в рабочей копии роняет тест, правка возвращена; `yarn format:check` проходит.
- [x] 2.2 `timeout-minutes` (решение 7): `check` — 20, `e2e` — 15 в `ci.yml`; `quality-guard` — 25 в `quality-guard.yml`. Проверить: оба файла разбираются как YAML (`node -e` с парсером `yaml` из `node_modules`, если он там есть, иначе `actionlint`, если установлен; иначе — глазами и в пробном прогоне 5.2), `yarn format:check` проходит.

## 3. Документы

- [x] 3.1 `docs/adr/0024-e2e-playwright-image.md` (Контекст → Решение → Варианты → Последствия, как у соседних ADR): образ, root и флаги, синхрон версий тестом, таймауты; варианты — кэш браузеров, повтор установки, digest, задача-вычислитель тега. Строка в `docs/adr/README.md`. Проверить: формат и ссылки как у ADR-0022/0023.
- [x] 3.2 `docs/architecture.md` §7: `e2e` в контейнере образа Playwright, база по имени `postgres`, таймауты задач; `e2e/AGENTS.md`: CI-абзац — образ, тег синхронен с версией пакета, обновление Playwright = три правки (`e2e/package.json`, `yarn.lock`, тег в `ci.yml`). Локальная команда `playwright install chromium --only-shell` остаётся. Проверить: поиск `with-deps` вне `openspec/` находит только историю в «Контексте» ADR-0024.

## 4. Замеры времени вне прогона покрытия

- [x] 4.1 Переименовать `core/tests/sheets/timing.test.ts` в `core/tests/sheets/layout-time.perf.test.ts` (решение 9), содержимое не менять, кроме комментария: замер идёт без покрытия, шагом `test:perf`. Проверить: `yarn workspace @writechart/core vitest run` находит файл, тест зелёный.
- [x] 4.2 Корневой `package.json` (решение 9): к `coverage` и `coverage:detail` дописать `--exclude "**/*.perf.test.ts"`; новый скрипт `test:perf` — `vitest run --config vitest.coverage.config.mts .perf.test`. Проверить: `yarn coverage` не запускает `layout-time.perf.test.ts` (нет в выводе), пороги 80 % всех пакетов проходят — если `core` ниже 80 %, остановиться и спросить; `yarn test:perf` запускает только этот файл и зелёный; `yarn coverage` три раза подряд зелёный.
- [x] 4.3 `ci.yml`, задача `check`: шаг `yarn test:perf` после `yarn coverage` с комментарием (замеры без счётчиков покрытия и в одиночку, требование спеки «Время укладки»). Проверить: `yarn format:check`; YAML разбирается; `quality-guard` не меняется — локальный прогон `vitest run --config vitest.coverage.config.mts --reporter=json` на ветке и на `master` + `node scripts/test-guard.mjs` даёт равный счёт `core` и код 0.
- [x] 4.4 Документы: в ADR-0024 пункт 5 «Замеры времени — вне прогона покрытия» (замеры: чистый Node ~60 мс, под V8-покрытием ~210 мс, полный `yarn coverage` — 503 мс при лимите 500), варианты — порог под покрытием, пропуск проверки под покрытием; заголовок ADR и строка в `docs/adr/README.md` — «E2E в образе Playwright, таймауты и замеры времени»; `docs/architecture.md` §7 — шаг `test:perf` в `check`; `core/AGENTS.md` — соглашение `*.perf.test.ts`, если там описаны тесты. Проверить: ссылки и формат как у соседних ADR.

## 5. Проверка изменения

- [x] 5.1 Локальные проверки: `yarn openspec validate run-e2e-in-playwright-image --strict`, `yarn lint`, `yarn typecheck`, `yarn test`, `yarn coverage`, `yarn test:perf`, `yarn format:check`, `yarn deps`, `yarn build`, `yarn e2e`. Все зелёные.
- [x] 5.2 Пробный прогон CI (пушит человек, PR с `Closes #72`): в логе `e2e` — время `Initialize containers` (загрузка образа), `actions/checkout` с `git` (есть `.git`), бэк достучался до базы `postgres`, тесты зелёные; задачи `check` (включая шаг `test:perf`), `e2e`, `quality-guard` зелёные. Результат и время загрузки образа записаны в PR. При отсутствии `git` или отказе флагов — остановиться и решить с человеком.
- [x] 5.3 Проверка артефакта (отменена владельцем): шаг `upload-artifact` и путь `e2e/playwright-report/` не менялись, отчёт в образе создаётся (локальный прогон с `CI=true`). Риск — нет отчёта при первом настоящем падении `e2e`; CI от этого не краснеет. Временные коммиты с падающим тестом остались бы в истории PR.

## Workflow follow-up

- Предложить человеку тексты коммитов и PR с `Closes #72`.
- По фактическим длительностям из 5.2 при необходимости уточнить таймауты (правка владельца).
- После зелёного CI — `/opsx:archive` в той же ветке; архив коммитит и PR сливает автор.
