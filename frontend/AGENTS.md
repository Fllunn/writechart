# AGENTS.md — frontend

Сначала прочитай корневой [`../AGENTS.md`](../AGENTS.md): процесс OpenSpec и правила Git действуют и здесь.

## Что здесь

SPA для браузера: React 19 + Vite 8. Установлено:
- React Router 8, data mode — страницы и переходы; маршруты описаны одним массивом в `src/routes.tsx`. `createBrowserRouter` бери из `react-router`, а `RouterProvider` — из `react-router/dom` (эта версия подключает `flushSync` из `react-dom`);
- TanStack Query — всё, что приходит с сервера (кэш, повторы, обновление); `QueryClientProvider` подключён в `src/main.tsx`;
- Tailwind CSS 4 (плагин `@tailwindcss/vite`, настройка в `src/index.css`);
- shadcn/ui на основе Base UI, стиль nova (`components.json`).

Схема: `web-tree-sitter`, `tree-sitter-python`, `tree-sitter-cpp`, `dompurify`, `@fontsource/tinos` и ядро `@writechart/core`; поле кода: пакеты `@codemirror/*`, `@lezer/highlight`, `@fontsource-variable/jetbrains-mono` (раздел «Схема» ниже).

Решено, но пока не установлено: Zustand — состояние интерфейса, которого нет на сервере (тема, выделенный блок, масштаб).

Алиас `@/` указывает на `src/` (`paths` в `tsconfig.json` и `tsconfig.app.json`, `resolve.alias` в `vite.config.ts`).

TypeScript разделён, как в шаблоне Vite: `tsconfig.app.json` — код в `src/` с типами браузера (`vite/client`) и `allowImportingTsExtensions` (исходники ядра импортируют свои файлы с `.ts`), `tsconfig.node.json` — `vite.config.ts` с типами Node, `tsconfig.json` — ссылки на оба. Проверка — `tsc -b`. Поэтому `process`, `Buffer` и `node:*` в `src/` дают ошибку типов.

## Схема: `src/features/flowchart/`, `code-editor/`, `settings/`

Главная страница строит блок-схему из кода в браузере, код не уходит на сервер.

Подпапки `features/flowchart/`:
- `engine/` — `flowchart.worker.ts` (Web Worker: по первому сообщению загружает грамматику Python, Pascal, C++ или C#, разбирает код и вызывает ядро с тем же языком; сообщения — `flowchart-protocol.ts`), `flowchart-client.ts`, `use-flowchart.ts` (один воркер, только последний код, таймаут 2 с — `terminate()` и новый воркер, последняя удачная схема при ошибке), `flowchart-source.ts` (блоки с `sourceRange` и `relatedLines`, `blockAtLine`).
- `canvas/` — `flowchart-view.tsx` и сетка листа. SVG каждого листа из ядра всегда проходит `DOMPurify.sanitize(svg, { USE_PROFILES: { svg: true } })` перед `dangerouslySetInnerHTML`: второй слой к белому списку строителя ядра. Атрибуты `data-block-id`, `data-from`, `data-to` DOMPurify сохраняет.
- `zoom/` — масштаб; `navigation/` — связь курсора и блоков схемы; `appearance/` — панель оформления; `export/` — PNG, SVG, draw.io; `sample-code.ts` — примеры полей.
- WASM парсера и грамматик подключается импортом `?url`. Pascal и C# используют ресурсы ядра (`@writechart/core/pascal-grammar.wasm`, `csharp-grammar.wasm`), Python и C++ — файлы пакетов `tree-sitter-python` и `tree-sitter-cpp`. Vite помещает файлы в `dist/assets`. Воркер собирается форматом `es` (`worker.format` в `vite.config.ts`).

`features/code-editor/` — поле кода на CodeMirror 6 ([ADR-0026](../docs/adr/0026-codemirror-editor.md)): один `EditorView`, `EditorState` на язык (`editor-documents.ts`), расширения и клавиши (`editor-extensions.ts`), тема (`editor-theme.ts`), строки ошибок (`error-lines.ts`), выделение блока со схемы и строка курсора (`editor-selection.ts`). Ref-метод `replace` загружает шаблон одним шагом истории. Тип языка — из `@writechart/core/flowchart`, фича `flowchart` не импортируется.

`features/settings/` — настройки страницы одной записью `writechart:settings` (`{ version: 1, settings: { comments, splitSheets, appearance } }`): `settings-model.ts` (умолчания, проверка каждого поля), `legacy-settings.ts` (перенос прежних ключей `writechart:show-comments`, `writechart:split-sheets`, `writechart:flowchart-appearance`; их не удалять), `use-settings.ts`. Чтение и запись `localStorage` без исключений — `src/lib/safe-storage.ts`.

Страница `pages/home-page/` связывает фичи (фича не импортирует другую фичу): `use-home-page.ts` — курсор ↔ схема, настройки → параметры схемы; `home-page.tsx` только собирает разметку.

Новая функция со своими компонентами, хуками и воркерами — своя папка `src/features/<имя>/`; страница в `src/pages/` её только собирает. В jsdom нет `Worker`: тесты подменяют его через `tests/support/fake-worker.ts`.

## shadcn/ui

Компоненты добавляй, только когда они нужны:

```bash
cd frontend
yarn dlx shadcn@4.23.0 add <компонент>
```

Пакет `shadcn` стоит в `dependencies`: из него `src/index.css` берёт `shadcn/tailwind.css`. `cn` для классов — в `src/lib/utils.ts`.

Все команды CLI запускай из `frontend/`. Из корня репозитория CLI отвечает `monorepo_root`, поэтому авто-контекст скилла `shadcn` (`shadcn info`) там пустой. Контекст проекта (алиасы, стиль, база, пути) получай так:

```bash
cd frontend
yarn dlx shadcn@4.23.0 info
```

## Правила папки

- Данные с сервера держи в TanStack Query, не копируй их в Zustand.
- Типы и проверку данных API бери из `@writechart/shared`, не описывай их здесь второй раз.
- Не импортируй код из `backend/`.
- Импортируй библиотеки по конкретным путям, не через barrel-файлы с `export *`.
- Не импортируй `node:*` в `src/`: это код для браузера.
- Компонент держи в файле, который экспортирует только компоненты (константы можно). Иначе не работает Fast Refresh; это проверяет правило Oxlint `react/only-export-components`.
- Страница — папка `src/pages/<имя>/`: `<имя>.tsx` и хуки страницы `use-*.ts` (`src/pages/home-page/home-page.tsx`). Массив маршрутов в `src/routes.tsx` только импортирует их.
- Имена файлов — kebab-case (`home-page.tsx`), как у компонентов shadcn (`components/ui/button.tsx`). Имена компонентов внутри — PascalCase (`HomePage`).
- Код функции — в `src/features/<имя>/`. Тесты — в `tests/` по образцу `src/` (`tests/features/code-editor/code-editor.test.tsx` для `src/features/code-editor/code-editor.tsx`), со своим `tsconfig.test.json`. Общие подмены и помощники (`fake-worker.ts`, `memory-storage.ts`, `code-editor.ts`) — в `tests/support/`.
- Тесты: Vitest + React Testing Library на jsdom (`yarn workspace @writechart/frontend test`), для сложных форм и части обычных компонентов. Импорты из `vitest` явные (`globals` выключен), поэтому DOM после каждого теста чистит `afterEach(cleanup)` в `tests/setup.ts`. E2E главных сценариев на Playwright — в пакете [`e2e/`](../e2e/AGENTS.md).
