# Writechart

[![CI](https://github.com/Fllunn/writechart/actions/workflows/ci.yml/badge.svg)](https://github.com/Fllunn/writechart/actions/workflows/ci.yml)

Веб-сервис, который строит блок-схемы алгоритмов по коду на Python, C++, Pascal и C#. Схемы — по ГОСТ 19.701-90 и ЕСПД. Для студентов и преподавателей.

## Статус

В редакторе выберите язык и откройте меню «Примеры». Для каждого языка доступны шесть программ. При первом открытии строится «Сумма чётных чисел».

В примере «Площадь квадрата» видны вызов функции, степень и комментарий. «Последовательный вывод чисел» при стандартных настройках занимает два листа. Одинаковые метки соединителей показывают, где продолжается схема.

## Стек

[![Стек](https://skillicons.dev/icons?i=ts,react,vite,tailwind,nodejs,express,postgres,vitest)](https://skillicons.dev)

Монорепо: Yarn 4 workspaces + Turborepo, Node 24, TypeScript 7.

| Пакет | Что внутри |
| --- | --- |
| `frontend/` | React + Vite SPA, React Router, TanStack Query, Zustand, shadcn/ui |
| `backend/` | Node.js + TypeScript + Express 5, PostgreSQL |
| `shared/` | Zod-схемы, типы, константы для фронта и бэка |
| `core/` | Ядро схем: код → блок-схема по ГОСТ; чистый TypeScript без DOM и Node |
| `e2e/` | E2E-тесты Playwright: собранный фронт + бэк + база в Chromium |

Инструменты: Oxlint, oxfmt, knip, Vitest, Playwright.

## Запуск для разработки

Нужны Node 24 (`.nvmrc`) и Docker.

```bash
corepack enable          # один раз: включает Yarn из package.json
yarn install
cp .env.example .env     # впиши пароль в POSTGRES_PASSWORD и в оба URL, подсказки — в файле
docker compose up -d     # PostgreSQL
yarn dev                 # dev-серверы фронта и бэка
```

Поддерживаемые функции и примеры подписей описаны в [документации по математической записи](docs/flowchart-math.md).

## MCP-сервер

Бэкенд отдаёт удалённый MCP-сервер `POST /mcp` (Streamable HTTP, без авторизации) для ИИ-агентов: инструменты `build_flowchart` (код → листы PNG, SVG или draw.io) и `get_examples`. На сайте промпт, по которому агент подключится сам, и шаги для ручного подключения — в кнопке «Подключить AI». Устройство, лимиты и выкат — [ADR-0027](docs/adr/0027-mcp-server.md).

Проверка локально, база не нужна:

```bash
yarn workspace @writechart/backend dev                                  # http://127.0.0.1:3000
claude mcp add --transport http writechart http://127.0.0.1:3000/mcp   # Claude Code
```

Сборка `yarn workspace @writechart/backend build` кладёт в `backend/dist` сервер, поток построения, wasm, шрифты и `@resvg`; её можно запустить без `node_modules` репозитория: `node dist/server.js`. Через MCP код обрабатывается на сервере и не сохраняется; лимиты: 3000 символов, 500 блоков, 20 листов, 10 вызовов в минуту и 200 в день с IP.

## Тесты и покрытие

`yarn test` запускает тесты четырёх пакетов. `yarn coverage` запускает те же тесты со сбором покрытия V8. Для обеих команд нужна доступная тестовая PostgreSQL по `DATABASE_URL_TEST`.

`yarn coverage` выводит пять строк: итог проекта и результаты core, frontend, backend, shared. Колонки показывают процент выполненных строк (`lines`), пройденных ветвей (`branches`), вызванных функций (`functions`) и выполненных инструкций (`statements`). Та же таблица видна в логе PR.

`yarn coverage:detail` запускает те же тесты и показывает покрытие каждого файла с номерами непокрытых строк. Обе команды записывают полный LCOV в `coverage/lcov.info`.

Остальные команды (сборка, линтер, E2E) — в [`AGENTS.md`](AGENTS.md#команды).

## Как мы работаем

Любая работа начинается с изменения в [OpenSpec](openspec/): сначала proposal, потом код. Git — GitHub Flow: ветка от `master`, PR в `master`, слияние при зелёном CI (approve не обязателен). Задачи — в GitHub Issues и на доске Projects: одна задача = одно изменение OpenSpec = один PR.

Как взять задачу, пройти ревью и слить PR: [`CONTRIBUTING.md`](CONTRIBUTING.md). Подробнее: [`AGENTS.md`](AGENTS.md), [`docs/architecture.md`](docs/architecture.md), [`docs/adr/`](docs/adr/).
