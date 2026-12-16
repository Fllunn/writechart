# План реализации deploy-frontend

## 1. Сжатие сборки

- [x] 1.1 Тест-первым написать `scripts/compress-static.test.mjs` и `scripts/compress-static.mjs` (решения 3, 4): для текстовых расширений рядом пишутся `.gz` (уровень 9, без имени и времени) и `.br` (качество 11), каждый распаковывается обратно в исходные байты; шрифты и файлы с неизвестным расширением не сжимаются; сжатая копия не пишется, если не меньше исходного; повторный запуск на той же папке даёт те же байты и не сжимает уже сжатые `.gz`/`.br`; `assets.txt` — отсортированный список имён из `assets/` вместе с `.gz`/`.br`. Тесты на временной папке. Проверить: `yarn test:scripts` зелёный, `yarn lint`, `yarn format:check`, `yarn deps` проходят.
- [x] 1.2 Запустить на настоящей сборке: `yarn build`, `node scripts/compress-static.mjs frontend/dist`. Проверить: у `index-*.js`, `*.css`, всех `.wasm` есть `.gz` и `.br`, у шрифтов нет; `.br` грамматик меньше `.gz`; `frontend/dist/assets.txt` перечисляет все файлы `assets/`. Размеры первого захода (gzip и brotli) — в PR.

## 2. Тест инвариантов выката

- [x] 2.1 Тест-первым написать `scripts/deploy-workflow.test.mjs` и `scripts/deploy-workflow.mjs` (решение 9): разбор блоков задач `ci.yml` под `jobs:`; правила — у `deploy` `environment: production` и `needs: package`; в `deploy` нет `actions/checkout`, `setup-node`, `yarn`, `npm`, `node`; `secrets.` только в `deploy`; `package` зависит от `check` и `e2e`; у `package` и `deploy` условие на push в `master`. Юнит-тесты на образцах: каждое нарушение даёт ошибку с понятным текстом, корректный образец проходит. Тест на настоящем `ci.yml` пишется сразу и падает, пока задач нет. Проверить: `yarn test:scripts` — юнит-тесты зелёные, тест на `ci.yml` красный с понятным сообщением.

## 3. Задачи `package` и `deploy` в `ci.yml`

- [x] 3.1 Задача `package` (решения 1, 2, 4, 5, 10): `needs: [check, e2e]`, условие push в `master`, `timeout-minutes: 15`; шаги как в `check` до `yarn install --immutable`, затем сборка только фронта, `node scripts/compress-static.mjs frontend/dist`, `actions/upload-artifact@v7` (`site`, `retention-days: 7`, `if-no-files-found: error`). Комментарии — почему у задачи нет секретов. Проверить: правила теста 2.1 для `package` выполняются; `yarn format:check`.
- [x] 3.2 Задача `deploy` (решения 2, 5–8, 10): `needs: package`, условие push в `master`, `environment: production` без `url`, `timeout-minutes: 10`; шаги — `actions/download-artifact` (версию, совместимую с `upload-artifact@v7`, сверить через Context7), ключ и `known_hosts` из секретов во временные файлы `600`, имя релиза `YYYYMMDD-HHMMSS-<sha7>`, три rsync по порядку (`assets/` без удаления → файлы релиза в новую папку → ссылка на текущий релиз через `rsync -l`), SSH с `StrictHostKeyChecking=yes` и `IdentitiesOnly=yes`, порт из `vars.DEPLOY_PORT`; без `set -x`, без `-v`; удаление временных файлов с `if: always()`. Комментарии — почему нет кода из репозитория и почему такой порядок; о сервере в комментариях ничего. Проверить: `yarn test:scripts` полностью зелёный (тест на `ci.yml` проходит); временная вставка `actions/checkout` в `deploy` в рабочей копии роняет тест, правка возвращена; YAML разбирается (парсер из `node_modules`, если есть, иначе `actionlint`, иначе глазами и в первом прогоне); `yarn format:check`.

## 4. Документы

- [x] 4.1 `docs/adr/0025-deploy-frontend.md` (Контекст → Решение → Варианты → Последствия, как ADR-0024): выкат фронта из CI, разделение задач, одобрение владельца, атомарное переключение, сжатие на `node:zlib`, отказ от Marketplace-действий и `workflow_run`. Строка в `docs/adr/README.md`. Проверить: формат и ссылки как у соседних ADR; в тексте нет сведений о сервере.
- [x] 4.2 `docs/architecture.md`: в §7 задачи `package` и `deploy` (после `check` и `e2e`, только push в `master`, одобрение владельца в environment `production`) вместо «Деплой — на свой сервер, детали отложены»; в «Отложено» убрать пункты про деплой фронта и CSP страниц, оставить выкат бэка, `trust proxy`, `compression`, `express-rate-limit`, staging/preview; строка «Статус» в начале файла. Проверить: в тексте нет сведений о сервере.

## 5. Проверка изменения

- [x] 5.1 Локальные проверки: `yarn openspec validate deploy-frontend --strict`, `yarn lint`, `yarn typecheck`, `yarn test`, `yarn coverage`, `yarn format:check`, `yarn deps`, `yarn build`, `yarn e2e`. Все зелёные. В диффе ветки нет сведений о сервере (адрес, домен, пути, юзер, ПО сервера).
- [x] 5.2 PR (пушит и открывает человек): на PR `check`, `e2e`, `quality-guard` зелёные, `package` и `deploy` пропущены.

## Workflow follow-up

- Предложить человеку тексты коммита и PR (без `Closes`: issue нет), без сведений о сервере.
- После зелёного CI — `/opsx:archive` в той же ветке; архив коммитит и PR сливает автор.
- Первый выкат после слияния (одобряет владелец): `package` и `deploy` зелёные, в логе `deploy` нет адреса и списка файлов; сайт открывается новой сборкой; в браузере проверены все языки (Python, Pascal, C++, C#), построение схемы, экспорт PNG и SVG, консоль без ошибок; файлы `assets/` приходят сжатыми, повторный заход берёт их из кэша.
