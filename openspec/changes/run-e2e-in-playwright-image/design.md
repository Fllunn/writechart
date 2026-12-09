# Design

## Context

- `.github/workflows/ci.yml`: задачи `check` и `e2e` на `ubuntu-latest`, обе с сервисом `postgres:18`, проброшенным на `localhost:5432`, и `DATABASE_URL_TEST` на уровне задачи. В `e2e`: `corepack enable` → `setup-node` (`.nvmrc`, кэш Yarn) → `yarn install --immutable` → `playwright install --with-deps chromium --only-shell` → `yarn e2e` → `upload-artifact` отчёта при падении. `quality-guard.yml` — отдельный workflow, тоже на `ubuntu-latest` с Postgres. `timeout-minutes` нет нигде.
- `e2e/playwright.config.ts` поднимает бэк и `vite preview` на `127.0.0.1` (3100 и 4173), адрес базы берёт из `DATABASE_URL_TEST`; при `CI` — `forbidOnly`, 2 повтора, репортеры `github` и `html`.
- Версия Playwright: `yarn.lock` — `playwright@npm:1.65.1`, `e2e/package.json` — `^1.65.1`. Dependabot/Renovate нет, версия меняется только ручным `yarn up`.
- Документация Playwright (playwright.dev, страницы CI и Docker): пример GitHub Actions с `container: image: mcr.microsoft.com/playwright:v<версия>-noble`; тег закреплять на точной версии — при расхождении с пакетом Playwright не находит браузер и падает сразу; root отключает песочницу Chromium, для своих E2E это допустимо; рекомендованы `--ipc=host` (иначе Chromium может упасть по памяти) и `--init` (зомби-процессы при PID 1); кэшировать браузеры не рекомендуют.
- `core/tests/sheets/timing.test.ts` проверяет требование «Время укладки» спеки `flowchart-generation` (< 500 мс, прогрев и лучший из трёх). `check` запускает тесты только через `yarn coverage` (`vitest run --config vitest.coverage.config.mts --coverage`). Замер на этой машине (1820 блоков, лучший из 10): чистый Node — 58–67 мс, Node с `NODE_V8_COVERAGE` — 206–246 мс, полный `yarn coverage` (12 потоков) — 503 мс, тест падает. Отдельно под покрытием тест зелёный. `quality-guard` считает тесты прямым вызовом `vitest run --config vitest.coverage.config.mts --reporter=json`, а не скриптом `coverage`. CLI-флаг Vitest 5 `--exclude` добавляется к `exclude` конфига, а не заменяет его (Context7).
- `scripts/` — скрипты ворот с тестами Vitest (`yarn test:scripts`, запускается в `check`), весь каталог под CODEOWNERS владельца.

## Goals / Non-Goals

**Goals:** в CI нет шага, который ходит в apt; замер времени меряет код без счётчиков покрытия; любая задача CI обрывается за минуты, а не часы; рассинхрон тега образа и версии Playwright ломает `check`, а не `e2e`.

**Non-Goals:** ускорение `check` и `quality-guard`; изменение требования «Время укладки» и самого теста; изменения в `playwright.config.ts` и тестах E2E; изменения локального запуска.

## Decisions

1. **Контейнер задачи, а не `docker run` в шаге.** `jobs.e2e.container.image: mcr.microsoft.com/playwright:v1.65.1-noble`, `options: --ipc=host --init`. Все шаги, включая `actions/checkout`, `setup-node` и `upload-artifact`, идут внутри контейнера, сервисы видны по имени. *Альтернатива:* `docker run` образа в одном шаге с монтированием рабочей папки — свой запуск Postgres-сети, переменных и кэша, больше YAML ради того же результата.
2. **Root, без `--user`.** GitHub по умолчанию запускает контейнер задачи под root, рабочая папка и `HOME` (`/github/home`) принадлежат root — `setup-node`, кэш Yarn и `node_modules` работают без настройки прав. Песочница Chromium под root выключена; E2E открывает только наш сайт на `127.0.0.1`. *Альтернатива:* `--user 1001` из примера Playwright совпадает с пользователем раннера, но требует проверки прав на `/github/home` и `/__w` — пользы для своих тестов нет.
3. **Node — из `.nvmrc` через `setup-node`, как в `check`.** В образе есть свой Node, но его версия привязана к выпуску Playwright, а проект закрепил Node 24 в `.nvmrc`. `setup-node` ставит нужную версию поверх и даёт тот же кэш Yarn. Кэш Yarn вызывает `yarn` внутри `setup-node`, поэтому `corepack enable` идёт до него — на Node образа, а в нём corepack нет (с Node 25 corepack не входит в Node; первый прогон упал с `corepack: not found`). В образе (Node 26.13.1) ещё и глобальный Yarn 1.22.22 через npm: он занимает `/usr/bin/yarn`, и установка пакета `corepack` падает с `EEXIST`. Поэтому первым шагом `npm uninstall -g yarn && npm install -g corepack@0.37.0`, дальше как в `check`. Проверено локально на образе: после шага и Node 24 впереди в PATH `yarn --version` — 4.18.1, `yarn config get cacheFolder` отдаёт путь. Yarn в репозитории не лежит (`.yarnrc.yml` без `yarnPath`), corepack и так качает Yarn 4.18.1 из npm-реестра, нового сервера шаг не добавляет. *Альтернативы:* два вызова `setup-node` (без кэша → `corepack enable` → с кэшем) — повтор шага; `setup-node` без кэша — каждый прогон качает все пакеты; свой `actions/cache` для папки Yarn — 8–10 строк вместо одной; `npm install -g --force corepack` — перезаписывает чужой файл, оставляет сломанный пакет `yarn`.
4. **База — по имени сервиса.** В `e2e` `DATABASE_URL_TEST: postgresql://writechart:writechart@postgres:5432/writechart_test`, блок `ports` убран: из контейнера задачи сервис доступен по метке `postgres` в общей сети Docker. `check` и `quality-guard` остаются на раннере и `localhost`.
5. **Тег в `ci.yml` руками + тест сверки** (`scripts/playwright-image.mjs`, `scripts/playwright-image.test.mjs`). Модуль без новых зависимостей: читает тег образа из `ci.yml` регулярным выражением по `mcr.microsoft.com/playwright:v<версия>-noble` (ровно одно вхождение), версию из `yarn.lock` — из записи `"playwright@npm:…"` (`resolution: "playwright@npm:<версия>"`), версию из `e2e/package.json` — поле `devDependencies["@playwright/test"]`. Тесты:
   - юнит-тесты разбора на строках-образцах: тег найден; тега нет или их два — ошибка; версия из записи lock-файла; диапазон `^1.2.3` в `package.json` не считается точной версией;
   - тест репозитория: тег образа == версия `playwright` в `yarn.lock` == версия `@playwright/test` в `e2e/package.json`.

   Сообщение об ошибке говорит, какие три места обновить. *Альтернативы:* отдельная задача читает версию из `yarn.lock` и передаёт в `container.image` через `needs.<job>.outputs` — лишняя задача с очередью, а ошибка видна только в CI; без проверки — рассинхрон ломает `e2e` уже после слияния обновления.
6. **Точная версия `@playwright/test`** (`1.65.1`). Обновление становится видимой правкой `package.json`, а не только `yarn.lock`; тест из решения 5 держит равенство.
7. **Таймауты на уровне задачи**: `check` 20, `e2e` 15, `quality-guard` 25 минут — примерно 2–3× от обычного времени с запасом на медленный раннер; `quality-guard` дольше, потому что ставит зависимости и гоняет тесты дважды. Отдельные таймауты шагов не ставим: зависнуть может любой шаг с сетью (загрузка образа, `yarn install`), таймаут задачи покрывает все.
8. **ADR-0024** фиксирует выбор образа, синхронизацию версий, отказ от кэша и повтора и вынос замеров времени (решение 9); `docs/architecture.md` §7 и `e2e/AGENTS.md` описывают новые шаги `e2e`.

9. **Замеры времени — `*.perf.test.ts` вне прогона покрытия.** `core/tests/sheets/timing.test.ts` → `layout-time.perf.test.ts` (содержимое то же). Корневые `coverage` и `coverage:detail` получают `--exclude "**/*.perf.test.ts"`, новый `test:perf` — `vitest run --config vitest.coverage.config.mts .perf.test` (фильтр по имени файла). В `check` шаг `yarn test:perf` идёт после `yarn coverage`, один — как `test:scripts`. Локальный `yarn test` замер по-прежнему запускает: без покрытия ~60 мс при лимите 500. `quality-guard` вызывает Vitest напрямую без исключения, поэтому счёт тестов не меняется, а удаление замера он поймает. Соглашение `*.perf.test.ts` — в `core/AGENTS.md`. *Альтернативы:* поднять порог под покрытием — меняет спеку и всё равно зависит от нагрузки; пропускать проверку под покрытием — `expect` в условии, ворота запрещают (`vitest/no-conditional-expect`); отдельный проект Vitest с `fileParallelism: false` — под `--coverage` код всё равно со счётчиками.

## Risks / Trade-offs

- [Загрузка образа (~2 ГБ с MCR) медленная или тоже зависает] → таймаут 15 минут обрывает задачу; время загрузки замерить в пробном прогоне. Повторится — отдельная задача.
- [В образе нет `git`, `actions/checkout` скачает архив через API без `.git`] → снято: в образе есть `/usr/bin/git` (проверено локально).
- [GitHub не принимает `--ipc=host` или `--init` в `container.options`] → видно на старте задачи в пробном прогоне; без флага `--init` можно жить, без `--ipc=host` — проверить стабильность Chromium.
- [Таймауты окажутся тесными на медленном раннере] → значения уточнить по фактическим длительностям; правка одной строки владельцем.
- [Файлы в рабочей папке принадлежат root] → раннеры GitHub одноразовые, на следующий запуск не влияет.
- [Без замера покрытие `core` упадёт ниже 80 %] → укладку и листы покрывают другие тесты (`sheets.test.ts` и др.); проверить при реализации, при падении остановиться и спросить, тесты молча не дописывать.
- [Обновление Playwright требует трёх правок] → тест сверки падает в `check` с подсказкой.

## Migration Plan

1. Реализация в ветке, PR по `Closes #72`. CI этого PR — пробный прогон: в логе `e2e` проверить время `Initialize containers`, checkout с `.git`, доступ к базе, зелёные тесты.
2. Проверить артефакт при падении: временный коммит с падающим тестом E2E в ветке, убедиться, что `playwright-report` загружен, откатить коммит. Коммиты делает человек.
3. Слияние при зелёном CI; имена обязательных проверок (`check`, `e2e`, `quality-guard`) не меняются, ruleset трогать не нужно.

Откат — revert PR.

## Open Questions

Нет. Таймауты сверены с первым зелёным прогоном в контейнере (PR #73: `check` 67 с, `e2e` 78 с, `quality-guard` 74 с, загрузка образа ~30 с); владелец оставил 20/15/25 минут.
