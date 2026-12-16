# Tasks

Перед началом: ветка от свежего `master` (её создаёт человек), прочитать `AGENTS.md`, `frontend/AGENTS.md`, `core/AGENTS.md`, `design.md` этого изменения. Прототип `D:\Projects\writechart-prototype\src` (`editor.tsx`, `editor.css`) — только образец вида редактора, код не копировать.

## 1. Ядро: пометки линий

- [ ] 1.1 В `core/src/svg/render-svg.ts` ставить на `path` каждой линии `data-from` и `data-to` из `FlowLine.from`/`to` (атрибут только при наличии поля, наконечники не помечать). Тестами в `core/tests/svg/` проверить ветвление (обе линии ромба с его id, `data-to` у каждой), линию, входящую в линию (нет `data-to`), лист с соединителем (нет `data-from`), отсутствие новых элементов.
- [ ] 1.2 Пересоздать `core/tests/__snapshots__/*.svg` и скриптом в папке scratchpad сравнить старые и новые снимки после удаления атрибутов `data-from`/`data-to`: файлы должны совпасть байт в байт. Результат записать в описание PR.

## 2. Ядро: связанные строки

- [ ] 2.1 Добавить `relatedLines?: readonly number[]` в `StepBase` (`structure.ts`) и `Shape` (`drawing.ts`), переносить в фигуру рядом с `sourceRange` (`layout/steps.ts`, `layout/measure.ts`). Тест: фигура получает поле шага, терминаторы и соединители — нет; при разбиении на листы поле сохраняется (по образцу `core/tests/flowchart-source-range.test.ts`).
- [ ] 2.2 `else` → `relatedLines` шага `if` в `languages/python.ts`, `pascal.ts`, `cpp.ts`, `csharp.ts`. Тесты на каждый язык: `else` на своей строке, `} else {` в C++ и C#, `elif`/`else if` остаются отдельными ромбами без лишних связанных строк.
- [ ] 2.3 Комментарии → `relatedLines`: в `python-comments.ts`, `pascal-comments.ts`, `cpp-comments.ts` выполнять привязку всегда, текст `comment` класть в шаг только при параметре `comments`. Тесты: строки комментария над инструкцией связаны с её блоком при выключенном и включённом параметре; комментарий перед пустой строкой и в конце тела не связан; строка связана не более чем с одним блоком; SVG без параметра совпадает со SVG без комментариев (существующий тест не меняется).
- [ ] 2.4 Прогнать `yarn workspace @writechart/core test` и покрытие ядра (`yarn coverage`), убедиться, что тесты `gost-check` и замер времени раскладки зелёные.

## 3. Фронт: связанные строки в навигации

- [ ] 3.1 `flowchart-source.ts`: `FlowchartSourceBlock.relatedLines`, копирование в `collectSourceBlocks`, `blockAtLine` — сначала самый узкий диапазон, затем `relatedLines`. Тесты в `flowchart-source.test.ts`: строка `else`, строка комментария, пустая строка без блока, приоритет диапазона над связанной строкой.

## 4. Фронт: настройки

- [ ] 4.1 `frontend/src/lib/safe-storage.ts`: чтение и запись `localStorage` без исключений наружу. Тесты: недоступное хранилище, ошибка записи.
- [ ] 4.2 `frontend/src/features/settings/`: `settings-model.ts` (тип, умолчания, `parseSettings` по полям, версия 1), `legacy-settings.ts` (три прежних ключа, прежние ключи не удалять), `use-settings.ts`. Тесты: перенос каждого прежнего ключа, повреждённая запись и неизвестная версия → умолчания, неверное поле → умолчание только этого поля, ошибка записи → значение действует в памяти.
- [ ] 4.3 Переключить `home-page.tsx`, галочки и `FlowchartAppearancePanel` на `useSettings`; удалить `use-stored-flag.ts` и `use-flowchart-appearance.ts`, их тесты перенести на новый модуль с теми же сценариями. Существующие тесты страницы и E2E `flowchart-appearance.spec.ts` должны пройти без изменения сценариев.

## 5. Фронт: редактор CodeMirror

- [ ] 5.1 Добавить зависимости в `frontend/package.json` (точные версии из `git show feat/add-codemirror-editor:frontend/package.json`, без `@codemirror/search`; плюс `@lezer/highlight`, `@fontsource-variable/jetbrains-mono`), сверить API по Context7, проверить уязвимости фактических версий из `yarn.lock` (`yarn npm audit`). Проверить `yarn install`, `yarn deps`.
- [ ] 5.2 `features/code-editor/editor-extensions.ts` и `editor-theme.ts`: режимы четырёх языков, тёмная тема и цвета токенов по прототипу, номера строк (клик ставит курсор), текущая строка, парные скобки, закрытие скобок и кавычек, история, `indentWithTab` с отступом 4 пробела, Escape → Tab выводит фокус, `aria-label="Код программы"` и подсказка про Escape. Тесты: Tab и Shift+Tab на одной и нескольких строках, закрытие `(`, подсветка ключевого слова и комментария в Pascal (класс токена в DOM).
- [ ] 5.3 `editor-documents.ts` и `code-editor.tsx`: один `EditorView`, `EditorState` на язык, сохранение и восстановление прокрутки, ref-метод `replace` с `isolateHistory`. Тесты: смена языка сохраняет текст, курсор и историю каждого; отмена в Python не трогает C++; `replace` отменяется одним Ctrl+Z; повторный выбор того же шаблона после правки.
- [ ] 5.4 `error-lines.ts` и `editor-selection.ts`: выделение строк ошибок (фон строки и номер), снятие при правке; выделение диапазона из схемы без вызова `onCaretLine`; `onCaretLine` только для действий пользователя. Тесты на каждое поведение.
- [ ] 5.5 Заменить `CodeInput` в `home-page.tsx`, удалить `code-input.tsx` и `code-selection.ts`, адаптировать `code-input.test.tsx` и `home-page*.test.tsx` к новому полю с теми же сценариями. Проверить, что число тестов фронта не уменьшилось (`yarn workspace @writechart/frontend test`), а `home-page.tsx` не стал длиннее.
- [ ] 5.6 Адаптировать E2E (`e2e/tests/*.spec.ts`: ввод в поле, `line-numbers`) и добавить сценарии из дельты `flowchart-editor`: отмена и повтор, Escape → Tab, возврат к языку с прежним курсором и прокруткой, отмена загрузки шаблона, курсор на `else` и на комментарии подсвечивает блок, перенос настроек из прежних ключей. Набор 500 строк Python: текст в поле совпадает с набранным, схема построена. Проверить `yarn e2e`.

## 6. Документация

- [ ] 6.1 `docs/adr/0026-codemirror-editor.md` на основе ADR из ветки `feat/add-codemirror-editor` (номер 0026, #56, без поиска и подсказок, свежие данные о загрузках и аудите), строка в `docs/adr/README.md`. Проверить ссылки в файле.
- [ ] 6.2 `docs/architecture.md` (раздел 4: поле CodeMirror, пометки линий, связанные строки) и раздел «Схема» в `frontend/AGENTS.md` (фичи `code-editor` и `settings`, ключ `writechart:settings`; файл ворот — сообщить владельцу проекта).

## 7. Итоговая проверка

- [ ] 7.1 `yarn openspec validate prepare-editor-redesign --strict`, `yarn lint`, `yarn typecheck`, `yarn test`, `yarn coverage`, `yarn format` дважды и `yarn format:check`, `yarn deps`, `yarn build`, `yarn e2e` — все зелёные. Размер `frontend/dist/assets` до и после записать в описание PR.
- [ ] 7.2 Проверить в Playwright сценарий вручную скриптом: открыть страницу, ввести ошибку, исправить, переключить языки, загрузить шаблон и отменить; axe на поле кода без нарушений.

## Workflow follow-up

- Предложить человеку название коммита и текст PR с `Refs #56` (issue закроет второе изменение `redesign-editor-interface`).
- После зелёного CI — архив изменения в той же ветке; коммит архива и слияние делает человек.
