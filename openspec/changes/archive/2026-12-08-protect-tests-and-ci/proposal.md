# Защита тестов, CI и конфигов проверок от обхода

## Why

Ворота качества из [ADR-0022](../../../docs/adr/0022-quality-gates.md) можно обойти одним PR: ослабить тест, удалить его, отключить правило комментарием или снизить порог в конфиге. Команда работает с ИИ-агентами, и агент, у которого падает тест, может пойти по короткому пути. Владелец проекта не хочет ревьюить каждый PR, поэтому защита должна быть автоматической, а его участие — только когда меняют сами ворота. [Issue #45](https://github.com/Fllunn/writechart/issues/45)

## What Changes

- **CODEOWNERS.** Владелец проекта — код-овнер файлов ворот: `.github/**`, `CODEOWNERS`, `.oxlintrc.json`, `vitest.coverage.config.mts`, `*/vite.config.ts`, `*/vitest.config.ts`, `scripts/**`, `turbo.json`, `tsconfig*.json` в корне и в пакетах, корневой `package.json`, `e2e/playwright.config.ts`, `AGENTS.md` в корне и в пакетах, `CLAUDE.md`, `.claude/**`, `.agents/**`, `.codex/**`. `package.json` пакетов не входит: добавление зависимости не требует владельца.
- **Ruleset `master`** (настраивает владелец по списку в документации): обязательные проверки `check`, `e2e`, `quality-guard`; review от код-овнеров при 0 обязательных approve; сброс устаревших approve при новом пуше; approve последнего пуша; запрет force push и удаления; ветка актуальна с `master`; обход — только владелец. Сначала режим Evaluate на тестовом PR, потом Active.
- **CI-задача `quality-guard`**:
  - число тестов в каждом пакете (`core`, `frontend`, `backend`, `shared`) не меньше, чем в базовом коммите PR;
  - уменьшение допускается только с меткой `tests-removed`, которую поставил владелец; метку от другого человека проверка не принимает;
  - запрет комментариев-отключений в коде и тестах: `oxlint-disable`, `eslint-disable`, `v8 ignore`, `c8 ignore`, `istanbul ignore`, `@ts-ignore`, `@ts-expect-error`, `@ts-nocheck`. Исключения — только через конфиг, который защищён CODEOWNERS.
- **`AGENTS.md`:** одна строка «существующие тесты — спецификация: упал тест — чини код, изменить тест решает человек»; проверяет результат CI.
- **Документы:** ADR-0023 «Защита тестов и CI» — частичное исключение из ADR-0020 (approve нужен только для файлов ворот); пометка в ADR-0020; настройки ruleset и метка `tests-removed` — в `CONTRIBUTING.md`.

## Не делаем

- Мутационное тестирование — отдельная задача.
- Защита от администратора репозитория: владелец может обойти ruleset, это осознанно.
- **Хук для ИИ-агентов** (запрет правки файлов ворот и вопрос перед правкой существующего теста в Claude Code и Codex). Был в первой версии изменения и убран при реализации: каждому агенту нужно отдельное доверие, в Codex на Windows хук не сработал, а результат и так проверяют CODEOWNERS и `quality-guard`. Подробности — в ADR-0023.

## Capabilities

Изменение касается процесса и инструментов разработки. Требования к поведению приложения не меняются (`skip_specs: true`).

## Impact

- Новые файлы: `.github/CODEOWNERS`, `.github/workflows/quality-guard.yml`, `scripts/codeowners.mjs` (проверка шаблонов CODEOWNERS), `scripts/test-guard.mjs`, `scripts/check-disable-comments.mjs` с тестами, `docs/adr/0023-tests-and-ci-protection.md`.
- Изменяемые: `AGENTS.md`, `CONTRIBUTING.md`, `docs/adr/0020-optional-approval.md`, `docs/adr/README.md`.
- Ruleset на GitHub меняет владелец вручную; агент git и настройки GitHub не трогает.
- Новых зависимостей нет.
