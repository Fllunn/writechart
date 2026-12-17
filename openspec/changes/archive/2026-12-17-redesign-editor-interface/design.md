# Design

## Context

Мотивация — `proposal.md`. Это изменение начинается после `prepare-editor-redesign` в той же ветке: уже есть фича `code-editor` (CodeMirror), фича `settings` (`useSettings`, `lib/safe-storage.ts`), `relatedLines` у блоков и атрибуты `data-from`/`data-to` у линий SVG.

Остаётся из основного проекта и не переписывается: воркер, `FlowchartClient`, `useFlowchart`, экспорт файлов (`export/download-sheet.ts`, `svg-image.ts`, `png-*.ts`, draw.io в воркере), движок масштаба (`use-zoom.ts`, `zoom-geometry.ts`, `zoom-input.ts`), `GridPaper`, `use-block-navigation.ts`, DOMPurify перед вставкой SVG.

Прототип (`D:\Projects\writechart-prototype\src`): `main.tsx`, `topbar.tsx`, `code-tools.tsx`, `canvas.tsx`, `controls.tsx`, `*.css` — образец вида, размеров, текстов и состояний. Не образец кода: `screen.ts`, `pan.ts`, `animation.ts`, `model.ts`, `examples.ts` (`lineForBlock`), `engine/`, `standalone.mjs` не переносятся.

Ограничения ворот (`AGENTS.md`, ADR-0022): файл до 300 строк кода, функция до 80, сложность до 20; во фронте `pages → features → lib`, фича не импортирует другую фичу; покрытие пакета ≥ 80 %; у страницы исключений ворот нет (последнее убрано в `prepare-editor-redesign`), новых не добавлять. Тесты лежат в `frontend/tests/` по пути исходника (`tests/features/...`, `tests/pages/home-page/...`).

## Goals / Non-Goals

**Goals:**
- Каждая часть интерфейса — в своей фиче; связи между фичами — только через страницу.
- Одно место для каждого действия и статуса (автор задачи против дублей).
- Поведение проверяемо юнит-тестами без браузерной раскладки; геометрия, касания и доступность — в Playwright.

**Non-Goals:**
- Логотипы языков (заглушки), тёмная тема всей страницы (тёмный только редактор), сохранение кода между посещениями, задержка перед построением, симметричная раскладка ромба, «Вид для печати», двойной щелчок по холсту.

## Decisions

### 1. Фичи и папки

```
frontend/src/
├─ pages/home-page/
│  ├─ home-page.tsx             собирает фичи, передаёт значения и колбэки
│  ├─ use-home-page.ts          связка фич (из первого изменения): код ↔ схема, документ, уведомления
│  ├─ use-code-documents.ts     язык и текст активного языка (из первого изменения)
│  └─ use-page-flowchart.ts     схема по настройкам, строки ошибок (из первого изменения)
│                               editor-options.tsx, template-picker.tsx, flowchart-messages.tsx
│                               удаляются: их заменяют панели фич
├─ components/ui/                shadcn (CLI 4.23.0): button, dropdown-menu, dialog, alert-dialog, tabs, switch, separator
├─ lib/
│  ├─ safe-storage.ts            (из первого изменения)
│  ├─ use-media-query.ts         matchMedia с подпиской
│  └─ file-name.ts               имя файла из названия (правила спеки экспорта)
└─ features/
   ├─ workspace/                 каркас без знания о схеме и коде
   │  ├─ workspace-layout.tsx    слоты topbar/code/chart, разделитель, вкладки, развёртывание
   │  ├─ split-divider.tsx       separator: мышь, клавиши, aria-valuemin/max/now
   │  ├─ topbar.tsx              «Writechart», слоты кнопок
   │  ├─ help-dialog.tsx         разделы клавиш приходят пропсом
   │  ├─ notice.tsx, use-notice.ts  одно уведомление, пауза при наведении и фокусе, действие-кнопка
   ├─ code-editor/               (из первого изменения) + code-toolbar.tsx, code-footer.tsx, language-menu.tsx,
   │                             language-badge.tsx (заглушки), editor-shortcuts.ts (таблица для справки)
   ├─ examples/                  examples-menu.tsx, replace-dialog.tsx, catalog.ts
   ├─ document/                  use-documents.ts: язык → { title, base } (base — текст последней загрузки)
   ├─ settings/                  (из первого изменения) + settings-dialog.tsx, новые поля,
   │                             appearance-fields.tsx (из flowchart/appearance/flowchart-appearance-panel.tsx)
   └─ flowchart/
      ├─ navigation/             use-block-navigation.ts остаётся; use-code-navigation.ts уходит в canvas/use-block-selection.ts
      ├─ canvas/                 (из первого изменения: flowchart-view, grid-paper) + chart-toolbar.tsx, sheet-pager.tsx, chart-status.tsx, empty-chart.tsx,
      │                          stale-banner.tsx, canvas-shortcuts.ts, use-current-sheet.ts,
      │                          use-block-selection.ts, trace-links.ts
      └─ export/                 + export-menu.tsx, export-name.tsx
```

- Альтернатива «одна фича `workspace` со всем внутри» отклонена: огромная фича, тесты и границы размываются.
- `workspace` не импортирует `code-editor` и `flowchart`: получает готовые элементы слотами (`code`, `chart`, `actions`). Поэтому каркас тестируется без воркера и CodeMirror.

### 2. Владельцы состояния

| Данные | Владелец | Где хранится |
|---|---|---|
| Текст, история, курсор, прокрутка по языкам | `code-editor` | `EditorState` в памяти страницы |
| Текущий язык, текст активного языка | страница (`pages/home-page/use-code-documents.ts`) | `useState` |
| Название и `base` по языкам | `document` | `useReducer` в памяти страницы |
| Настройки, ширина разделителя | `settings` | `writechart:settings` |
| Вкладка, развёртывание | `workspace` | `useState` |
| Схема, ошибки, блоки | `useFlowchart` | воркер |
| Масштаб, прокрутка, текущий лист | `flowchart` | DOM через ref |
| Выделенный блок, счётчик повтора анимации | `flowchart/canvas/use-block-selection.ts` | `useState` |
| Уведомление | `workspace/use-notice.ts` | `useState` |

Zustand не используется: каждое значение читает одна фича или страница, которая передаёт его пропсами.

### 3. Название не связано с историей правок

Прототип возвращал старое название при Ctrl+Z через кэш «текст → название». Это скрытая связь двух владельцев. Здесь название меняется только загрузкой примера, очисткой и переименованием; Ctrl+Z меняет только текст. `base` нужен для вопроса «Заменить текущий код?»: вопрос задаётся, если текст не пустой и отличается от `base` и от кода выбранного примера.

### 4. Примеры

`examples/catalog.ts` строит список по языку из `@writechart/core/sample-code`. Примеры Pascal и C++ сейчас лежат во фронте (`features/flowchart/sample-code.ts`), а фича `examples` не может импортировать `flowchart`. Решение: перенести их в `core/src/sample-code.ts` рядом с Python и C#, фронтовый файл удалить. Ядро и так проверяет, что примеры строятся (тесты ядра на примеры дополнить Pascal и C++). Заголовок примера при открытии — «Пример» в меню, название схемы после загрузки — «Блок-схема».

### 5. Текущий лист и счётчик

`use-current-sheet.ts` слушает `scroll` и `resize` области (через `requestAnimationFrame`) и вызывает `visiblePage` из `zoom-geometry.ts` по замерам листов (`measure` из `use-zoom.ts` вынести в общий модуль). Переход к листу: `scrollTop` к верху листа минус высота подписи «Лист N», масштаб не меняется. Экспорт берёт тот же индекс — один источник.

### 6. Выделение блока и анимация

- `use-block-selection.ts` объединяется с `flowchart/navigation/use-code-navigation.ts` (файл удаляется): `active` (блок), `select(block, from: "code" | "canvas")`, `clear()`, `replay` (счётчик). Курсор, выставленный программой (открытие страницы, загрузка примера), выделения не даёт: `onCaretLine` из первого изменения вызывается только для действий пользователя.
- Сброс: `code-editor` получает проп `onBlankClick` (щелчок ниже последней строки или правее текста без перемещения курсора на строку блока); холст снимает выделение при щелчке не по `[data-block-id][role=button]`; переход листа кнопками и меню вызывает `clear()`. Прокрутка, масштаб, развёртывание и меню `clear()` не вызывают.
- `trace-links.ts`: для выделенного блока находит `path[data-from="<id>"]` в SVG листа, клонирует путь с классом следа и запускает `Element.animate` (`stroke-dashoffset` от длины до 0, затем прозрачность), фигуре — короткую вспышку заливки. Длительности из прототипа (`animation.ts`: 0,29/0,44 с линия, 0,28/0,53 с заливка). Клоны удаляются в `finished` и при размонтировании. Отключение: настройка `linkAnimation === false` или `matchMedia("(prefers-reduced-motion: reduce)")`.
- Альтернатива GSAP отклонена автором задачи; WAAPI есть во всех целевых браузерах.

### 7. Холст: мышь и клавиши

- `zoom-input.ts`: левая кнопка мыши тоже перемещает полотно, если сдвиг больше 5 px; после такого перемещения следующий `click` в фазе захвата гасится, поэтому блок не выделяется. Правая кнопка и касания — как сейчас. Двойного щелчка нет.
- `canvas-shortcuts.ts` — таблица `{ keys, label, run }`. Обработчик `keydown` области и раздел справки строятся из неё. Шаг «+»/«−» — `buttonStep` из `zoom-geometry.ts`, «0» — `fit("page")`. Аналогично `editor-shortcuts.ts` описывает клавиши CodeMirror для справки (отмена, повтор, Escape → Tab); справка получает обе таблицы от страницы.

### 8. Развёртывание и Escape

Escape обрабатывается `onKeyDown` региона схемы, только если `event.currentTarget.contains(event.target)` и `!event.defaultPrevented`. Меню и диалоги Base UI отрисованы в портале: React поднимает их события по дереву компонентов, поэтому проверка DOM-вложенности обязательна. Глобального обработчика на `window` нет (в прототипе он искал диалоги в DOM).

### 9. Телефон

`useMediaQuery("(max-width: 760px)")`. На телефоне `Tabs` (shadcn) с обеими панелями смонтированными (`keepMounted`), скрытая — `hidden` и `inert`. Нажатие на блок: `select(block, "canvas")` и `notify("Строка N", { action: "Показать в коде" })`; действие переключает вкладку и выделяет строки в редакторе. На широком экране нажатие на блок сразу выделяет строки.

### 10. Экспорт и имя

- `export-menu.tsx` живёт в `flowchart/export`: использует `downloadSheet` и `exportDrawio` текущего `useFlowchart`. Название приходит пропсом от страницы, переименование отдаётся колбэком в `document`.
- `downloadSheet` получает базовое имя вместо `writechart`; суффикс `-лист-N` при нескольких листах. Имя строит `lib/file-name.ts`. Скачивание кода (`code-editor/code-toolbar.tsx`) использует тот же `file-name.ts` и `export/download-file.ts` переносится в `lib/download-file.ts` (нужен двум фичам).
- Поле названия в меню: `Item` с `closeOnClick={false}`; поле — обычный `input` с `stopPropagation` клавиш, чтобы навигация меню не перехватывала ввод (как в прототипе `ExportName`). Enter и уход фокуса сохраняют непустое значение, Escape отменяет.
- Уведомления экспорта — через `notify`; ошибка — `alert`.

### 11. Стили

- Токены цветов, радиусов, теней и шрифтов прототипа (`index.css` прототипа, `:root`) переносятся в `frontend/src/index.css` как переменные темы Tailwind 4 (`@theme`). Шрифт интерфейса — Geist (уже в зависимостях), редактора — JetBrains Mono (первое изменение).
- Компоненты стилизуются классами Tailwind. Селекторы внутри SVG ядра (выделенный блок, наведение, фокус, след анимации) — в одном файле `flowchart/canvas/canvas.css`, импортируемом из компонента холста. Глобальные CSS-файлы прототипа не переносятся.
- Размеры и отступы — по прототипу при 1440, 1280, 768 и 375 px (`checks/size*.png` прототипа можно открыть как образец; сверка — по DOM-замерам в Playwright, не по скриншотам).

### 12. Тесты

- Юнит: `file-name.ts`, `use-documents.ts`, каталог примеров и правило вопроса о замене, `use-notice.ts` (таймер, пауза), `split-divider.tsx` (клавиши, пределы, aria), `canvas-shortcuts.ts`, `use-block-selection.ts` (правила сброса), `trace-links.ts` (клоны создаются и удаляются, отключение по настройке и `prefers-reduced-motion`; `Element.animate` подменяется в jsdom), `use-current-sheet.ts` (выбор по замерам), `export-menu.tsx` (подписи охвата, недоступность), диалог настроек и «Сбросить».
- Тесты страницы `frontend/tests/pages/home-page/*.test.ts(x)` переписываются под новые элементы с теми же сценариями; число тестов не уменьшается.
- E2E: существующие сценарии под новые селекторы; новые — переименование и имена файлов, подтверждение замены, счётчик листов, клавиши холста, перемещение левой кнопкой, развёртывание и Escape, телефон 375 × 812 (вкладки, отметка ошибки, нажатие на блок и «Показать в коде»), axe (`@axe-core/playwright`) без нарушений: открытие, ошибка, меню экспорта, настройки, справка, телефон.

## Risks / Trade-offs

- [Большой PR: два изменения, много файлов] → задачи по группам с проверками; коммиты по группам; автор PR — человек.
- [Архив зависит от чужих неархивированных изменений `export-flowchart-drawio` и `add-flowchart-csharp`] → автор архивирует их до архива этого изменения; без этого `openspec archive` откажет на MODIFIED их требований.
- [`home-page.tsx` разрастётся] → страница только связывает: панели собираются внутри фич (`code-editor/code-toolbar.tsx`, `flowchart/canvas/chart-toolbar.tsx`), страница передаёт значения. Связывание уже вынесено в хуки страницы `pages/home-page/use-*.ts` (фича не импортирует фичу); если хук приближается к пределам ворот, разбить его на несколько `use-*.ts` страницы, не добавлять исключений.
- [События порталов Base UI доходят до региона схемы] → проверка DOM-вложенности (решение 8) и E2E «Escape в меню».
- [Перемещение левой кнопкой мешает выделению текста подписей] → текст SVG не выделяется (`user-select: none` на холсте), как в прототипе.
- [shadcn-компоненты добавляют код без тестов] → покрытие фронта считать после добавления; компоненты используются в тестах фич.
- [Метки-заглушки потом заменят логотипы] → `language-badge.tsx` — единственное место замены.

## Migration Plan

1. Порядок групп в `tasks.md`; после каждой — тесты группы зелёные.
2. Перед архивом этого изменения: архив `prepare-editor-redesign`; автор архивирует `export-flowchart-drawio` и `add-flowchart-csharp`.
3. Откат — возврат PR. Новые поля настроек со значениями по умолчанию не мешают прежней версии (она их игнорирует).
