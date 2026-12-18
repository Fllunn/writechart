# Архитектура Writechart

Статус: базовая архитектура, этап 1, и первая версия схем: Python → блок-схема по ГОСТ в браузере (раздел 4). Фронт и бэк с MCP-сервером выкатываются из CI (раздел 7, [ADR-0027](adr/0027-mcp-server.md)). Редактор кода и экспорт — впереди.

## 1. Общая схема

```
Браузер — SPA (React + Vite)
   │  HTTPS, JSON
   ▼
Backend — Node.js 24 + TypeScript + Express 5
   │  SQL
   ▼
PostgreSQL (Docker)

shared/ — Zod-схемы, типы и константы; их импортируют frontend и backend
core/   — ядро схем: код → блок-схема по ГОСТ в SVG; сейчас его импортирует frontend (в Web Worker), потом backend
```

Фронт и бэк — отдельные пакеты и отдельные процессы. Контракт между ними — Zod-схемы в `shared/`: одна схема проверяет форму в браузере и запрос на сервере, а TypeScript-тип выводится из неё же.

## 2. Стек

| Область | Выбор | Причина | ADR |
|---|---|---|---|
| Репозиторий | монорепо `frontend/` + `backend/` + `shared/` + `core/` | одна правка API и UI в одном PR, общие типы без публикации пакетов | [0001](adr/0001-monorepo.md) |
| Фронт | React + Vite, SPA | SSR не нужен: редактор работает в браузере; бэкенд виден как отдельная часть | [0002](adr/0002-frontend-spa.md) |
| Бэк | Express 5 + TypeScript | фреймворк из курса Node.js, мало потребляет ресурсов | [0003](adr/0003-backend-express.md) |
| Запуск и сборка бэка | dev — `node --watch` (Node 24 стирает типы), прод — `vite build` в один `dist/server.js` | без шага сборки в dev; на проде не нужен `node_modules` | [0014](adr/0014-backend-build-and-runtime.md) |
| Логи | pino + pino-http, pino-pretty только в dev | JSON в stdout, id у каждого запроса | [0015](adr/0015-logging-pino.md) |
| БД | PostgreSQL | реляционные данные: пользователи, схемы, история, шаблоны | [0004](adr/0004-database-postgresql.md) |
| Драйвер БД | `pg` (`Pool`), без ORM | Drizzle и Prisma 7 работают поверх `pg`, выбор ORM код не ломает | — |
| ORM | не выбрана (Drizzle или Prisma 7) | решение отложено | — |
| Пакеты и задачи | Yarn 4.18.1 (`node-modules`) + Turborepo | совместимость со всеми инструментами; кэш и порядок задач | [0005](adr/0005-yarn-turborepo.md) |
| Node | 24 LTS | официально поддерживается всеми инструментами стека, Corepack в комплекте | [0006](adr/0006-node-24.md) |
| Контракт API | Zod в `shared/` | одна схема для фронта, бэка и типов | [0007](adr/0007-shared-zod.md) |
| Ядро схем | пакет `core/` без сборки, без типов DOM и Node | один код строит схему в браузере, а позже и на бэке | [0016](adr/0016-core-package.md) |
| Парсер кода | tree-sitter (`web-tree-sitter` + грамматики, wasm) | грамматики для всех нужных языков, опытная команда | [0017](adr/0017-parser-tree-sitter.md) |
| Схема | структура → чертёж → SVG, своя раскладка, SVG строит ядро | одна реализация для страницы, экспорта и проверки по ГОСТ | [0018](adr/0018-flowchart-pipeline.md) |
| Листы для отчёта | чертёж → разрезы → листы 165 × 257 мм, шрифт 2,5–3,5 мм, соединители ГОСТ | схема вставляется в отчёт без ручной нарезки | [0021](adr/0021-report-page-layout.md) |
| Библиотеки фронта | React Router, TanStack Query, Zustand, shadcn/ui | разделение серверных и интерфейсных данных | [0008](adr/0008-frontend-libraries.md) |
| TypeScript | 7 (компилятор на Go) | в 8–12 раз быстрее на полной сборке по данным Microsoft; без второй версии TS | [0012](adr/0012-ts7-oxc-tooling.md) |
| Тесты | Vitest, React Testing Library, Supertest, Playwright | пирамида тестов, настоящая база в тестах | [0009](adr/0009-testing.md) |
| Линтер и форматтер | Oxlint (+ oxlint-tsgolint), oxfmt, knip | работают с TS 7; typescript-eslint его не поддерживает | [0012](adr/0012-ts7-oxc-tooling.md) |
| Git | GitHub Flow, merge commit, Conventional Commits | простой процесс для 4 человек, вклад каждого виден | [0010](adr/0010-git-process.md) |
| Разработка с ИИ | AGENTS.md в каждом пакете + OpenSpec | агенты работают по спекам и правилам | [0011](adr/0011-ai-development.md) |
| Скиллы и MCP | сторонние скиллы в репозитории, Context7 | одни правила у всей команды, свежая документация библиотек | [0013](adr/0013-agent-skills-and-mcp.md) |

## 3. Структура репозитория

```
writechart/
├─ frontend/                 # SPA: Vite 8, React 19, React Router 8, TanStack Query, Tailwind 4, shadcn/ui (AGENTS.md внутри)
│  ├─ src/pages/home-page/   # страница / и её хуки связки фич (use-*.ts)
│  ├─ src/features/          # workspace, code-editor, examples, document, settings, flowchart
│  ├─ src/components/        # ui/ (shadcn), app-menu.tsx (общие меню и кнопки панелей)
│  ├─ src/lib/               # safe-storage, file-name, download-file, use-media-query
│  └─ tests/                 # Vitest по образцу src/
├─ backend/                  # API: Express 5, pg, pino; сборка Vite в dist/server.js (AGENTS.md внутри)
│  └─ src/                   # app.ts, server.ts, config/, lib/, modules/<фича>/
├─ shared/                   # Zod-схемы, типы, константы (AGENTS.md внутри)
│  └─ src/
├─ core/                     # ядро схем: чистый TypeScript без DOM и Node (AGENTS.md внутри)
│  └─ src/
├─ e2e/                      # E2E на Playwright: собранный фронт + бэк + база в Chromium (AGENTS.md внутри)
│  └─ tests/
├─ openspec/                 # спеки и изменения OpenSpec
│  ├─ specs/                 # текущие спеки по доменам
│  ├─ changes/               # изменения в работе
│  │  └─ archive/            # завершённые изменения
│  └─ config.yaml
├─ docs/
│  ├─ architecture.md        # этот файл
│  ├─ agents-setup.md        # настройка агентов для участников (Context7, скиллы)
│  └─ adr/                   # архитектурные решения
├─ docker/postgres/          # init-скрипт тестовой базы
├─ .agents/skills/           # скиллы для Codex: OpenSpec и сторонние
├─ .claude/                  # скиллы (OpenSpec и сторонние) и команды для Claude Code
├─ .codex/config.toml        # MCP-серверы для Codex (Context7)
├─ .github/                  # шаблон PR, workflows/ci.yml (CI)
├─ AGENTS.md                 # главные инструкции для агентов
├─ CLAUDE.md                 # ссылка на AGENTS.md
├─ README.md                 # о проекте, запуск для разработки
├─ .mcp.json                 # MCP-серверы для Claude Code (Context7)
├─ skills-lock.json          # источник и коммит каждого стороннего скилла
├─ docker-compose.yml        # PostgreSQL: writechart + writechart_test
├─ package.json              # workspaces, packageManager, engines, скрипты dev/build/lint/typecheck/test/format/deps
├─ turbo.json                # задачи Turborepo: build, dev, typecheck, test
├─ tsconfig.base.json        # общие настройки TypeScript, пакеты наследуют через extends
├─ .oxlintrc.json            # Oxlint
├─ .oxfmtrc.json             # oxfmt
├─ .yarnrc.yml               # nodeLinker: node-modules
├─ .nvmrc                    # 24
└─ .gitignore, .gitattributes, .editorconfig, .env.example, .dockerignore
```

## 4. Устройство схем

На сайте схема строится в браузере, код на сервер не уходит. Код уходит на сервер только через MCP (`POST /mcp`, [ADR-0027](adr/0027-mcp-server.md)): бэкенд строит схему тем же ядром в отдельном потоке (`backend/src/modules/render`) и не сохраняет код.

```
frontend: страница / (src/pages/home-page/home-page.tsx), поле кода CodeMirror
   │  текст активного языка при каждом изменении (только последний)
   ▼
frontend: Web Worker (src/features/flowchart/engine/flowchart.worker.ts)
   │  web-tree-sitter + грамматика языка (wasm) → дерево разбора
   ▼
core/src/flowchart.ts
   languages/<язык>.ts   дерево → структура; ошибки разбора, предупреждения, лимиты
   languages/notation.ts  выражения → математическая запись
   layout/               структура → чертёж: размеры фигур от текста, линии, стрелки (мм)
   sheets/               чертежи частей → листы отчёта: разрезы, соединители, масштаб (по настройке)
   svg/                  чертёж → SVG (белый список, экранирование)
   │  { sheets, warnings, errors }
   ▼
frontend: DOMPurify → схема на странице; ошибка — последняя удачная схема бледная,
          плашка «Схема от предыдущей версии кода» с «К ошибке»
```

- Оформление основано на образцах draw.io. Контуры фигур чёрные толщиной 2 px, соединительные линии чёрные толщиной 1 px, заливка белая. На отрезках влево и вверх по умолчанию стоят стрелки `classic`. Чёрные подписи «да» и «нет» кеглем 11 px расположены сбоку от линий.
- Прямоугольники, параллелограммы и блоки «Начало» и «Конец» имеют общую высоту. Терминаторы рисуются «таблетками» шириной с прямоугольники на своей оси. На оси с параллелограммами края прямоугольников и терминаторов выровнены по серединам скосов. Все ромбы имеют одинаковый размер по самому требовательному условию и пропорцию 1,86 : 1.
- Во всех четырёх языках редактор по умолчанию показывает комментарии. Сохранённая настройка «Показывать комментарии» действует и при экспорте. Ядро рисует их при `comments: true`. Символ «Комментарий» — скобка «[» с текстом справа от блока и пунктир 1 px к блоку. Место под комментарий резервирует коробка конструкции, поэтому линии его обходят; комментарий ромба и шестиугольника стоит правее того, что конструкция занимает на его высоте.
- При кегле 3,5 мм вертикальный промежуток между блоками составляет 4,9 мм, а от нижней вершины ромба до блока под ним — 11,9 мм. Пиксель макета равен одной двенадцатой кегля. Чертёж и размеры SVG задаются в миллиметрах.
- `core/src/gost/gost-check.ts` проверяет правила чертежа и согласованной раскладки, включая размеры фигур, выходы ромба, линии, стрелки, пересечения и размещение текста. Сейчас проверка запускается в тестах ядра.
- Ширина текста — таблица шрифта Tinos в ядре (`core/src/layout/fonts/tinos.ts`), поэтому SVG одинаковый в браузере и в Node.
- По настройке «Разбивать на листы» (по умолчанию включена) схема укладывается в страницу отчёта по ГОСТ 7.32: листы 165 × 257 мм (альбомные 257 × 165), шрифт в отчёте 2,5–3,5 мм, общий масштаб, колонки слева направо и соединители ГОСТ на разрезах. SVG листа имеет размер в отчёте, на странице листы идут один под другим — [ADR-0021](adr/0021-report-page-layout.md).
- Построение дольше 2 с — воркер останавливается и создаётся заново.
- Поле кода — CodeMirror 6 (`features/code-editor/`, [ADR-0026](adr/0026-codemirror-editor.md)): один `EditorView`, `EditorState` на язык (свои текст, курсор, история), подсветка четырёх языков, строки ошибок по диагностике ядра. Страница держит копию текста активного языка и передаёт её воркеру.
- Связь кода и схемы — только из данных ядра. Блок SVG — `g[data-block-id]`; `path` каждой соединительной линии помечен `data-from` (id блока, откуда линия выходит) и `data-to` (куда входит; у линии в линию и у листа с соединителем атрибута нет). Фигура несёт `sourceRange` и `relatedLines` — строки, которые относятся к блоку вне диапазона: `else` у ромба `if`, строки комментариев над инструкцией (привязка выполняется и без настройки «Показывать комментарии»; SVG от `relatedLines` не зависит). Воркер отдаёт их в `sourceBlocks`, курсор на строке выбирает самый узкий диапазон, затем блок по `relatedLines`.
- Настройки страницы — одна запись `writechart:settings` с версией (`features/settings/`); значения прежних ключей переносятся в неё при первом открытии. Поля, добавленные позже (сетка, размер шрифта, перенос строк, анимация связей, ширина разделителя), читаются без смены версии: нет поля — значение по умолчанию.
- Интерфейс страницы (#56): шапка («Справка», «Настройки», «Экспорт»), область кода и область схемы с разделителем; до 760 px — вкладки «Код» и «Схема» (`features/workspace/`). Каждая часть — своя фича, связи между фичами — только в хуках страницы `pages/home-page/use-*.ts`. В `core/src/sample-code.ts` хранятся шесть примеров для каждого языка. При открытии и загрузке примера название схемы совпадает с пунктом меню. Тесты ядра проверяют все шесть фигур, комментарии, степени и парные соединители двух листов при стандартных настройках. Название схемы (`features/document/`) задаёт имена всех скачиваемых файлов (`lib/file-name.ts`); экспорт — одно меню: SVG и PNG текущего листа, draw.io всех листов.
- Выделение блока и анимация связей: строка курсора или нажатие на блок выбирают блок (`flowchart/canvas/use-block-selection.ts`); выходящие из блока линии `path[data-from]` прорисовываются клонами на WAAPI (`trace-links.ts`), клоны удаляются после анимации; отключается настройкой и `prefers-reduced-motion`.
- Клавиши поля кода и области схемы — таблицы (`code-editor/editor-shortcuts.ts`, `flowchart/canvas/canvas-shortcuts.ts`): из них строятся и обработчики, и справка.
- Подробно — [ADR-0017](adr/0017-parser-tree-sitter.md), [ADR-0018](adr/0018-flowchart-pipeline.md), `core/AGENTS.md`, `frontend/AGENTS.md`.

## 5. Процесс разработки

- **Git:** GitHub Flow. Ветка от `master`, PR в `master`. Прямой пуш в `master` запрещён, approve не обязателен ([ADR-0020](adr/0020-optional-approval.md)), слияние только при зелёном CI и актуальной ветке («Update branch», если `master` ушёл вперёд), режим — merge commit.
- **Коммиты:** Conventional Commits со scope (`fix(security): ...`). Автопроверки пока нет.
- **OpenSpec:** каждая работа начинается с изменения в `openspec/changes/`. Автор задачи утверждает proposal своему агенту, агент выполняет `tasks.md`; перед слиянием изменение архивируется в той же ветке, последним коммитом.
- **ИИ-агенты:** Claude Code и Codex. Commit, push и PR делает только человек; агент предлагает текст. Сторонние скиллы лежат в репозитории, документацию библиотек агенты берут из Context7 ([ADR-0013](adr/0013-agent-skills-and-mcp.md)).

## 6. Тесты

| Слой | Инструмент | Что проверяем |
|---|---|---|
| Юнит | Vitest | функции, Zod-схемы, логика |
| Компоненты | Vitest + React Testing Library на jsdom | сложные формы и часть обычных |
| API | Vitest + Supertest | маршруты, права доступа, ошибки |
| База в тестах | PostgreSQL `writechart_test` в Docker | настоящие запросы и миграции |
| E2E | Playwright | главные сценарии |

Установлены: Vitest (`shared/`, `core/`, `frontend/`, `backend/`), React Testing Library с jsdom (`frontend/`), Supertest и база `writechart_test` в тестах (`backend/`). Тесты бэка без базы падают с подсказкой: скопируй `.env.example` в `.env` и запусти `docker compose up -d`. Установлен Playwright (`e2e/`, `yarn e2e`): turbo собирает фронт и бэк, Playwright поднимает `vite preview` (4173) и `dist/server.js` (3100) с базой `writechart_test` и гоняет тесты в Chromium.

Минимальный процент покрытия пока не требуем.

## 7. CI/CD

GitHub Actions, `.github/workflows/ci.yml`: workflow `CI`, две задачи идут параллельно: `check` на `ubuntu-latest` и `e2e` в контейнере образа Playwright ([ADR-0024](adr/0024-e2e-playwright-image.md)).

- **Когда:** каждый PR в `master` и каждый push в `master` (то есть после слияния). Запуски на `master` наполняют кэш Yarn, которым пользуются все PR.
- **Шаги `check`:** `corepack enable` → Node из `.nvmrc` с кэшем Yarn → `yarn install --immutable` → `yarn lint`, `yarn format:check`, `yarn deps`, `yarn typecheck`, `yarn coverage` (без замеров времени `*.perf.test.ts`), `yarn test:perf` (замеры отдельно, без покрытия), `yarn test:scripts`, `yarn build`.
- **Шаги `e2e`:** в контейнере `mcr.microsoft.com/playwright:v<версия>-noble` (Chromium и системные библиотеки уже в образе, тег совпадает с версией Playwright в `yarn.lock` — проверяет `scripts/playwright-image.test.mjs`) `npm uninstall -g yarn && npm install -g corepack` (в образе Yarn 1 и нет corepack), дальше те же шаги до `yarn install --immutable` → `yarn e2e`; при падении HTML-отчёт с trace — артефакт `playwright-report` на 14 дней.
- **База:** сервис `postgres:18` в задачах `check` и `e2e` (`POSTGRES_DB: writechart_test`) и `DATABASE_URL_TEST` на уровне задачи — для тестов бэка в `yarn test` (`localhost:5432`) и для бэка в `yarn e2e` (из контейнера — `postgres:5432`).
- **Таймауты:** `check` — 20 минут, `e2e` — 15, `quality-guard` — 25; зависший шаг обрывается, задачу можно перезапустить.
- **Защита `master`** (настройки GitHub): обязательные проверки `check` и `e2e`, ветка должна быть актуальной перед слиянием.

Выкат фронта ([ADR-0025](adr/0025-deploy-frontend.md)): две задачи в том же workflow, только на push в `master` и после зелёных `check` и `e2e` того же коммита; на PR они пропускаются.

- **`package`:** без секретов — `yarn install --immutable`, сборка фронта, сжатые копии `.gz` и `.br` рядом с текстовыми файлами и список файлов сборки `assets.txt` (`scripts/compress-static.mjs`), артефакт `site` на 7 дней. Таймаут — 15 минут.
- **`deploy`:** в environment `production`, идёт только после одобрения владельца. Получает артефакт и секреты подключения, кода из репозитория не выполняет (ни checkout, ни `yarn`, ни `node`). Заливает сборку rsync по SSH: новые файлы `assets/` добавляются к прежним, файлы релиза — в новую папку, затем атомарно переключается ссылка на текущий релиз. Таймаут — 10 минут.
- **Правила выката** (секреты только у `deploy`, в ней нет кода из репозитория, порядок задач и условия запуска) проверяет `scripts/deploy-workflow.test.mjs`.
- **Очередь:** новый push в `master` отменяет прошлый запуск, включая выкат, который ждёт одобрения.

## 8. Отложено

- ORM (Drizzle или Prisma 7), миграции и очистка базы между тестами — вместе
- `trust proxy`, `compression` — изменение про выкат бэка
- `express-rate-limit` — выкат бэка и вход (без правильного `trust proxy` считает IP неверно)
- `cookie-parser` — вход
- как прод отдаёт `/api`, Docker-образ бэка — выкат бэка
- отдельная CI-задача для тестов с базой — когда тесты с базой станут заметно тормозить CI
- выкат бэка и окружения (staging, preview)
- заголовки экспорта SVG — изменение про экспорт: `Content-Disposition: attachment`, `Content-Security-Policy: sandbox`
- другие MCP-серверы (shadcn, PostgreSQL) — вместе с изменениями, где они нужны
- автопроверка сообщений коммитов
- трекер задач, роли и CODEOWNERS
