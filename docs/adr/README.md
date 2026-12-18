# Архитектурные решения (ADR)

Каждое значимое решение — отдельный файл: Контекст → Решение → Варианты → Последствия. Новое решение получает следующий номер; старые не переписываются: если решение меняется, пишется новый ADR со ссылкой на старый.

| № | Решение | Статус |
|---|---|---|
| [0001](0001-monorepo.md) | Монорепо frontend / backend / shared | принято |
| [0002](0002-frontend-spa.md) | React + Vite SPA без метафреймворка | принято («пока») |
| [0003](0003-backend-express.md) | Express 5 + TypeScript | принято («пока») |
| [0004](0004-database-postgresql.md) | PostgreSQL | принято |
| [0005](0005-yarn-turborepo.md) | Yarn 4 (node-modules) + Turborepo | принято |
| [0006](0006-node-24.md) | Node.js 24 LTS | принято |
| [0007](0007-shared-zod.md) | Zod-схемы в shared | принято («пока») |
| [0008](0008-frontend-libraries.md) | React Router, TanStack Query, Zustand, shadcn/ui | принято («пока») |
| [0009](0009-testing.md) | Тесты, линтер, форматтер | принято; линтер и форматтер заменены ADR-0012, минимальное покрытие — ADR-0022 |
| [0010](0010-git-process.md) | GitHub Flow, merge commit, Conventional Commits | принято; одобрения заменены ADR-0019 |
| [0011](0011-ai-development.md) | AGENTS.md и OpenSpec | принято; скиллы и MCP дополнены ADR-0013 |
| [0012](0012-ts7-oxc-tooling.md) | TypeScript 7, Oxlint, oxfmt и knip вместо ESLint и Prettier | принято |
| [0013](0013-agent-skills-and-mcp.md) | Сторонние скиллы агентов и Context7 | принято |
| [0014](0014-backend-build-and-runtime.md) | Запуск и сборка бэка: Node без сборки в dev, Vite на прод | принято |
| [0015](0015-logging-pino.md) | Логи бэка: pino и pino-http | принято |
| [0016](0016-core-package.md) | Ядро схем в пакете `core` без DOM и Node | принято |
| [0017](0017-parser-tree-sitter.md) | Парсер кода — tree-sitter | принято |
| [0018](0018-flowchart-pipeline.md) | Схема: структура → чертёж → SVG, своя раскладка | принято |
| [0019](0019-team-process.md) | Командный процесс: Issues, доска, ревью | принято; обязательный approve отменён ADR-0020 |
| [0020](0020-optional-approval.md) | Approve на PR не обязателен | принято; для файлов ворот approve владельца — ADR-0023 |
| [0021](0021-report-page-layout.md) | Укладка схемы в страницу отчёта | принято |
| [0022](0022-quality-gates.md) | Ворота качества в CI: покрытие, размер, сложность, границы модулей | принято |
| [0023](0023-tests-and-ci-protection.md) | Защита тестов и CI от обхода: CODEOWNERS и quality-guard | принято |
| [0024](0024-e2e-playwright-image.md) | E2E в CI в образе Playwright, таймауты задач и замеры времени | принято |
| [0025](0025-deploy-frontend.md) | Выкат фронта из CI после одобрения владельца | принято; выкат бэка дополнен ADR-0027 |
| [0026](0026-codemirror-editor.md) | CodeMirror 6 для поля кода | принято |
| [0027](0027-mcp-server.md) | MCP-сервер для ИИ-агентов, построение схем на сервере и выкат бэка | принято |
