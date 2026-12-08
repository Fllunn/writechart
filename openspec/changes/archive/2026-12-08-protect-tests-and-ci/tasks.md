# План реализации #45

## 1. CODEOWNERS

- [x] 1.1 Создать `.github/CODEOWNERS` с `@Fllunn` на пути из proposal, только в трёх формах шаблонов из design (решение 1). Написать в `scripts/` модуль разбора CODEOWNERS (шаблон → проверка пути) с тестами: каждый шаблон файла разбирается и совпадает хотя бы с одним файлом из `git ls-files`; `core/package.json`, `core/src/index.ts` и новый тестовый файл не защищены; `scripts/check-imports.mjs`, `frontend/vite.config.ts`, `.github/workflows/ci.yml` защищены. Проверить: `yarn test:scripts` зелёный.

## 2. Скрипты quality-guard

- [x] 2.1 `scripts/check-disable-comments.mjs`: поиск комментариев-отключений из proposal в файлах `git ls-files` пакетов, `e2e` и `scripts`, сам скрипт и его тест исключены по имени. Тесты на каждую строку списка и на чистый файл. Проверить: на репозитории скрипт завершается с 0, на временном файле с `// @ts-ignore` — с 1 и путём к файлу.
- [x] 2.2 `scripts/test-guard.mjs`: функция подсчёта тестов по пакету из JSON-отчёта Vitest и сравнения с базой; функция проверки метки `tests-removed` по списку событий PR и логину владельца; CLI, который принимает два отчёта и файл событий. Тесты: число не изменилось, выросло, упало без метки, упало с меткой владельца, упало с меткой от другого человека, метку сняли и поставили снова, тесты перенесли между файлами одного пакета. Проверить: `yarn test:scripts` зелёный; CLI на двух реальных отчётах (`vitest run --reporter=json`) текущего дерева печатает счёт по пакетам и завершается с 0.

## 3. Workflow quality-guard

- [x] 3.1 Создать `.github/workflows/quality-guard.yml` (решения 2–5): триггер `pull_request` с метками, сервис PostgreSQL, права `contents: read`, `issues: read`, `pull-requests: read`; шаги — выкладка PR и базового коммита, установка, два прогона Vitest с JSON-отчётом, события PR через `gh api`, `test-guard.mjs`, `check-disable-comments.mjs`. Проверить: `yarn format:check` проходит, YAML разбирается (`node -e` с парсером из зависимостей или `actionlint`, если есть локально); локальный прогон тех же команд на этой ветке против `master` даёт 0.

## 4. Хук агентов (отменён)

- [x] 4.1 Убрать хук агентов (решение 6 в design): удалить `scripts/agent-guard.mjs` с тестами и `.claude/settings.json`, вернуть `.codex/config.toml` к виду в `master`, убрать упоминания хука из документов. Проверить: `git diff master -- .codex/config.toml` пуст, поиск `agent-guard` и `WRITECHART_GUARD` вне `openspec/` ничего не находит, `yarn test:scripts` зелёный.

## 5. Документы

- [x] 5.1 `AGENTS.md`: строка «существующие тесты — спецификация» и ссылка на ADR-0023. `CONTRIBUTING.md`: метка `tests-removed`, список настроек ruleset и проверочный PR в режиме Evaluate. Проверить: ссылки открываются, текст не дублирует CODEOWNERS списком путей, а ссылается на файл.
- [x] 5.2 `docs/adr/0023-tests-and-ci-protection.md` (Контекст → Решение → Варианты → Последствия), строка в `docs/adr/README.md`, пометка в статусе ADR-0020 о частичном исключении. Проверить: формат как у соседних ADR.

## 6. Проверка изменения

- [x] 6.1 Выполнить `yarn openspec validate protect-tests-and-ci --strict`, `yarn lint`, `yarn typecheck`, `yarn test`, `yarn coverage`, `yarn format:check`, `yarn deps`, `yarn build`, `yarn e2e`. Все зелёные.

## Workflow follow-up

- Предложить человеку текст коммитов и PR с `Closes #45`.
- Владелец: добавить `quality-guard` и review код-овнеров в ruleset в режиме Evaluate, проверить на тестовом PR, переключить в Active.
- После зелёного CI — `/opsx:archive` в той же ветке; архив коммитит и PR сливает автор.
