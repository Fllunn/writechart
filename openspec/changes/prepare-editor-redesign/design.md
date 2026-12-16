# Design

## Context

Мотивация — в `proposal.md`. Текущее состояние:

- Ядро рисует все соединительные линии в одной группе `g`, без связи с блоками. Блок в SVG — `g[data-block-id]`. У фигуры есть `sourceRange`. Строка `else` и отдельные комментарии не входят ни в один диапазон.
- Воркер отдаёт `sourceBlocks` (`collectSourceBlocks`), страница выбирает блок по строке курсора (`blockAtLine`, `use-code-navigation.ts`) и подсвечивает его в SVG (`use-block-navigation.ts`).
- Поле кода — `code-input.tsx` (textarea) и `code-selection.ts`. Черновики языков хранит `home-page.tsx`.
- Настройки — три ключа `localStorage`: `writechart:show-comments` и `writechart:split-sheets` (`use-stored-flag.ts`, строки `"true"`/`"false"`) и `writechart:flowchart-appearance` (`use-flowchart-appearance.ts`, JSON `{ preset, custom }`).
- Ворота: файл до 300 строк кода, функция до 80, сложность до 20; во фронте `pages → features → lib`, фича не импортирует другую фичу (`scripts/check-imports.mjs`); покрытие пакета не ниже 80 %. Структура фронта (решение 0) затрагивает файлы ворот `frontend/tsconfig.json`, новый `frontend/tsconfig.test.json`, `frontend/vite.config.ts`, `.oxlintrc.json` (исключение `flowchart-view.tsx` меняет путь, исключение страницы убирается) и `frontend/AGENTS.md`; их правку утверждает владелец проекта.
- Фича `features/flowchart/` — 44 файла в одной папке (воркер, вид, масштаб, сетка, навигация, поле кода, хранение галочек); тесты лежат рядом с кодом, подмена `Worker` повторяется в 7 тестовых файлах. У `home-page.tsx` исключение `max-lines-per-function`.
- Прототип (`D:\Projects\writechart-prototype\src`) — ориентир для вида и поведения редактора (`editor.tsx`, `editor.css`). Код из него не копируется.

## Goals / Non-Goals

**Goals:**
- Связь линий и блоков — только из данных ядра, одинаковая для всех языков.
- Один источник текста: состояние CodeMirror. Страница получает текст активного языка и передаёт его в `useFlowchart`.
- Модуль настроек, который второе изменение расширит новыми полями без новой миграции.

**Non-Goals:**
- Новый внешний вид страницы, шапка, меню, диалог настроек, анимация связей — изменение `redesign-editor-interface`.
- Координаты ошибок внутри строки (были в работе #54) — только выделение строки.
- Задержка перед построением схемы: схема строится на каждое изменение, как сейчас.
- Симметричная экранная раскладка ромба и «Вид для печати» из прототипа — не переносятся совсем.
- Zustand и GSAP.

## Decisions

### 0. Структура фронта

```
frontend/
├─ src/
│  ├─ pages/home-page/      home-page.tsx (только сборка) + use-*.ts — связка фич страницы
│  ├─ lib/                  utils.ts, safe-storage.ts
│  └─ features/
│     ├─ code-editor/       (решение 4)
│     ├─ settings/          (решение 6)
│     └─ flowchart/
│        ├─ engine/         flowchart.worker.ts, flowchart-protocol.ts, flowchart-client.ts, use-flowchart.ts, flowchart-source.ts
│        ├─ canvas/         flowchart-view.tsx, grid-paper.tsx, grid-anchor.ts, page-grid.ts
│        ├─ zoom/           use-zoom.ts, zoom-controls.tsx, zoom-geometry.ts, zoom-input.ts, zoom-viewport.tsx
│        ├─ navigation/     use-block-navigation.ts, use-code-navigation.ts
│        ├─ appearance/     flowchart-appearance-panel.tsx
│        ├─ export/         без изменений
│        └─ sample-code.ts  до переноса в ядро во втором изменении
└─ tests/                   зеркало src/ (features/…, pages/…, lib/…), setup.ts
   └─ support/              fake-worker.ts, memory-storage.ts, помощники рендера
```

- **Тесты в `frontend/tests/`**, как в ядре (`core/tests/`), со своим `tsconfig.test.json`. `test-guard` уже считает тесты в `<пакет>/tests/`, покрытие по-прежнему считается по `src/`, правило Oxlint для `**/tests/**` уже действует. Альтернативы: папки `__tests__/` (тесты снова среди кода) и тесты рядом с кодом (как сейчас: папки фич перегружены).
- **Подпапки `flowchart`** по зонам ответственности; дерево второго изменения (`flowchart/canvas/`, `flowchart/export/`) ложится на них без переделки. Только перенос файлов и импортов, поведение не меняется.
- **Папка страницы** `pages/home-page/`: связка фич (курсор ↔ схема, настройки → параметры схемы) живёт в хуках страницы, потому что фича не импортирует другую фичу. Исключение `max-lines-per-function` страницы убирается, когда состояние уйдёт в `settings` и `code-editor` (задача 5.7).
- Слой `app/` не вводится: `main.tsx` и `routes.tsx` малы, а новый слой потребовал бы правки `scripts/check-imports.mjs`.
- Бэк не меняется; разделение его тестов — отдельная задача.

### 1. Пометки линий — атрибуты `data-from` и `data-to` на `path` линии

`renderSvg` ставит атрибуты на элемент `path` каждой `FlowLine` из полей `from` и `to`. Наконечники стрелок (`polygon`) не помечаются: анимации второго изменения нужен путь линии.

- Альтернатива: обернуть каждую линию в `g` с атрибутами. Меняет структуру SVG и все снимки сильнее, выгоды нет.
- Альтернатива из прототипа: отдавать через протокол список `from` в порядке линий и искать `path` по индексу. Ломается при любом изменении порядка элементов в `renderSvg`.

DOMPurify сохраняет `data-*` по умолчанию; в `FORBID_ATTR` фронта их нет. Атрибуты попадают и в скачанный SVG, как уже попадает `data-block-id`: на вид они не влияют. draw.io не меняется. Снимки `core/tests/__snapshots__/*.svg` пересоздаются, в диффе только новые атрибуты.

### 2. Связанные строки — поле `relatedLines` у шага и фигуры

- `StepBase` в `structure.ts` и `Shape` в `drawing.ts` получают `relatedLines?: readonly number[]` (по возрастанию, без повторов, без строк из `sourceRange`).
- Перенос в фигуру — там же, где `sourceRange` (`layout/steps.ts` `stepSource`, `layout/measure.ts`); разбиение на листы копирует фигуру целиком, отдельной работы нет. Соединители поля не получают.
- `else`: разбор каждого языка записывает строку ключевого слова `else` (узел `else_clause` в Python, `else` в Pascal, C++ и C#) в `relatedLines` шага `if`. Для C++ и C# это строка, где стоит `else`, то есть и `} else {`. `elif`/`else if` — отдельный ромб со своим диапазоном.
- Комментарии: модули `python-comments.ts`, `pascal-comments.ts`, `cpp-comments.ts` уже находят инструкцию для каждого комментария по правилам спеки. Привязка выполняется всегда, а текст `comment` попадает в шаг только при параметре `comments`. Строки привязанных комментариев (кроме строки самой инструкции) добавляются в `relatedLines` шага. C# комментарии не поддерживает — только `else`.
- SVG от `relatedLines` не зависит, поэтому требование «без параметра комментариев SVG совпадает байт в байт» сохраняется.

Альтернатива из прототипа — регулярные выражения по тексту строки во фронте: не знают языка, ошибаются на строках внутри многострочных конструкций и дублируют правила ядра.

### 3. Протокол воркера: одно новое поле

`FlowchartSourceBlock` (`flowchart-source.ts`) получает `relatedLines`; `collectSourceBlocks` копирует его. Остальной протокол и `FlowchartClient` не меняются. `blockAtLine` сначала ищет самый узкий диапазон с этой строкой (как сейчас), затем — блок, у которого строка в `relatedLines`.

### 4. Фича `code-editor`: один `EditorView`, состояние на язык

```
frontend/src/features/code-editor/
├─ code-editor.tsx         компонент: host-элемент, жизненный цикл EditorView, ref-методы
├─ editor-extensions.ts    язык, тема, подсветка, keymap, номера строк, атрибуты доступности
├─ editor-theme.ts         тёмная тема и цвета токенов по прототипу (editor.css, HighlightStyle)
├─ editor-documents.ts     Map<язык, EditorState>: создание из примера, сохранение прокрутки
├─ error-lines.ts          StateField с декорациями строк ошибок и маркерами номеров
└─ editor-selection.ts     выделение диапазона из схемы, строка курсора для схемы
```

- **Один `EditorView` и `view.setState` при смене языка.** Перед сменой состояние и `scrollTop` текущего языка сохраняются в `Map`, после смены прокрутка восстанавливается. Альтернативы: четыре смонтированных редактора (лишние DOM и память) или `key={language}` (теряет историю, нарушает спеку).
- **Тип языка** — `FlowchartOptions["language"]` из `@writechart/core/flowchart`: фича не импортирует `features/flowchart`.
- **API компонента:** пропсы `language`, `initialDocuments` (примеры), `errorLines`, `selection?: SourceRange`, `onChange(code)`, `onCaretLine(line)`; ref-метод `replace(code)` для шаблонов.
- **Отмена загрузки шаблона одним Ctrl+Z:** `replace` отправляет одну транзакцию с заменой всего текста и `isolateHistory.of("full")`.
- **Курсор и схема без петли:** выделение из схемы отправляется с аннотацией программного выбора; `onCaretLine` вызывается только для транзакций пользователя (`select`, `input`, `delete`, `undo`, `redo`). Это заменяет сравнение диапазонов из `code-selection.ts`.
- **Ошибки:** эффект `setErrorLines` задаёт декорации строк и маркеры номеров; при `docChanged` декорации снимаются до следующего результата (спека «Правка после ошибки»).
- **Клавиши:** `defaultKeymap`, `historyKeymap`, `closeBracketsKeymap`, `indentWithTab`; отступ 4 пробела (`indentUnit`). Escape включает `temporarilySetTabFocusMode`, поэтому следующий Tab выводит фокус из поля. Встроенное поведение проверить в браузере и связать Escape явно, если по умолчанию его нет.
- **Режимы языков:** `@codemirror/lang-python`, `@codemirror/lang-cpp`, `StreamLanguage` из `@codemirror/legacy-modes` для Pascal (`pascal`) и C# (`csharp` из `clike`). Режимы маленькие и грузятся сразу, без динамического импорта.
- **Шрифт:** `@fontsource-variable/jetbrains-mono` подключается в `code-editor.tsx`, как Tinos в `home-page.tsx`.
- **Подписи:** `contentAttributes` задают `aria-label="Код программы"` и подсказку про Escape → Tab (как сейчас `sr-only`).

### 5. Страница собирает фичи

`home-page.tsx` хранит язык и текст активного языка (зеркало из `onChange`) для `useFlowchart`; тексты всех языков хранит `code-editor`. Шаблон загружается через `editorRef.current?.replace(code)`. Чтобы страница не росла (у неё уже исключение `max-lines-per-function`), связывание вынести в хук фичи, если нужно: правило границ запрещает `code-editor` импортировать `flowchart`, поэтому связь курсора и схемы остаётся в `use-code-navigation.ts` фичи `flowchart`, а страница передаёт значения между ними.

### 6. Фича `settings` и `lib/safe-storage.ts`

```
frontend/src/lib/safe-storage.ts           readItem / writeItem: try/catch, ошибки не выходят наружу
frontend/src/features/settings/
├─ settings-model.ts    тип Settings, значения по умолчанию, parseSettings (проверка полей), версия
├─ legacy-settings.ts   чтение трёх прежних ключей → Settings
└─ use-settings.ts      хук: { settings, update(patch) }
```

- Ключ `writechart:settings`, значение `{ version: 1, settings: { comments, splitSheets, appearance: { preset, custom } } }`. Значения по умолчанию — как сейчас.
- `parseSettings` проверяет каждое поле отдельно: неизвестное или неверное поле получает значение по умолчанию, неизвестная версия даёт все значения по умолчанию. Поля, которые добавит второе изменение (сетка, размер шрифта, перенос, анимация), добавятся с умолчаниями без смены версии: старая запись без них остаётся валидной.
- Миграция: если нового ключа нет, читаются прежние ключи, результат записывается в новый ключ. Прежние ключи **не удаляются**: при откате старая версия страницы продолжит их читать.
- Проверка без Zod: `localStorage` — не данные между фронтом и бэком, правило про `shared/` не действует. Ручная проверка, как в нынешнем `use-flowchart-appearance.ts`.
- Zustand не нужен: настройки читает только страница и передаёт фичам пропсами (фичи не импортируют друг друга), а сохранение — несколько строк в `safe-storage`.
- Существующие галочки и `FlowchartAppearancePanel` получают значения из `useSettings`; разметка не меняется. `use-stored-flag.ts` и `use-flowchart-appearance.ts` удаляются, их тесты переносятся на новый модуль с теми же сценариями.

### 7. Тесты

- **Ядро:** тесты пометок линий (ветвление, слияние, лист с соединителем); тесты `relatedLines` для `else` в четырёх языках и комментариев в Python, Pascal, C++, включая выключенный параметр `comments`; пересоздание SVG-снимков.
- **Фронт, Vitest + jsdom:** CodeMirror работает в jsdom без раскладки. Проверять состояние: смену языка с сохранением истории, `replace` и одну отмену, декорации ошибок и их снятие, вызовы `onCaretLine` только от пользователя, выбор блока по `relatedLines`, разбор и миграцию настроек, ошибки хранилища. Геометрию и прокрутку проверять в E2E.
- **Существующие тесты** `code-input.test.tsx`, `home-page*.test.tsx`, `use-flowchart-appearance.test.ts` и E2E с `getByTestId("line-numbers")` адаптируются к новому полю с теми же сценариями. Число тестов в каждом пакете не меньше прежнего.
- **E2E:** ввод в поле `textbox «Код программы»`, отмена и повтор, Escape → Tab, смена языка с сохранением курсора, курсор на `else` подсвечивает ромб, перенос настроек из прежних ключей (запись в `localStorage` до загрузки страницы). Набор 500 строк Python без потери символов, итоговая схема соответствует тексту.

### 8. Документация

- `docs/adr/0026-codemirror-editor.md` — на основе ADR из ветки `feat/add-codemirror-editor` (`git show feat/add-codemirror-editor:docs/adr/0025-codemirror-editor.md`): номер 0026, ссылки на #56, без поиска и подсказок, данные о загрузках и уязвимостях обновить на дату внедрения. Строка в `docs/adr/README.md`.
- `docs/architecture.md` — раздел 4: поле кода CodeMirror, пометки линий и связанные строки.
- `frontend/AGENTS.md`, раздел «Схема», — новые фичи `code-editor` и `settings`, ключ настроек. Файл ворот: правку утверждает владелец проекта.

## Risks / Trade-offs

- [Большой дифф переносов скрывает правки логики] → структура фронта отдельным коммитом без правок логики, число тестов прежнее, `git diff -M` показывает только переименования и импорты.
- [SVG-снимков много, дифф большой] → пересоздать отдельным коммитом и проверить скриптом, что изменились только атрибуты `data-from`/`data-to` у `path`.
- [Режимы legacy-modes для Pascal и C# подсвечивают проще, чем Lezer-грамматики] → требование только к ключевым словам и комментариям; сторонние пакеты не добавлять без согласования.
- [Escape → Tab в CodeMirror работает временно (около 2 с или до следующей клавиши)] → поведение спеки совпадает для обычного ввода; закрепить E2E-тестом.
- [jsdom не измеряет раскладку CodeMirror] → в юнит-тестах проверять состояние, геометрию — в Playwright.
- [Объём сборки растёт из-за CodeMirror] → записать размер `dist/assets` до и после в описание PR; динамическую загрузку редактора не делать: поле нужно сразу при открытии.
- [Файлы ворот: `frontend/AGENTS.md`] → правку утверждает владелец проекта (CODEOWNERS).
- [Покрытие фронта может упасть ниже 80 %] → тесты на каждый модуль фичи; `code-editor.tsx` держать тонким, логику — в чистых функциях.

## Migration Plan

0. Фронт: структура (решение 0) отдельным коммитом, только переносы.
1. Ядро: пометки линий и `relatedLines`, снимки.
2. Фронт: `safe-storage` и `settings`, переключить страницу на `useSettings`.
3. Фронт: `code-editor`, заменить `CodeInput`, удалить `code-input.tsx` и `code-selection.ts`.
4. Документация и ADR.

Откат — возврат PR: прежние ключи настроек не удаляются, поэтому старая страница работает с ними без потерь. Значения, изменённые после обновления, при откате не сохранятся.
