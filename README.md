<div align="center">

<img src="frontend/src/assets/logo.svg" alt="Логотип Writechart" width="72">

# Writechart

Строит блок-схемы по ГОСТ из кода программы

[![CI](https://github.com/Fllunn/writechart/actions/workflows/ci.yml/badge.svg)](https://github.com/Fllunn/writechart/actions/workflows/ci.yml)

**[Открыть сайт](https://writechart.fllunn.com/)** · [Архитектура](docs/architecture.md) · [Решения (ADR)](docs/adr/README.md) · [Спецификации](openspec/specs/)

<img src="docs/images/editor.png" alt="Редактор Writechart: слева код на Python, справа построенная по нему блок-схема" width="860">

</div>

## О проекте

Веб-сервис Writechart помогает студентам оформлять алгоритмы. Вставьте код программы, и рядом появится блок-схема, которую можно скачать и вставить в отчёт. При изменении кода схема перестраивается.

## Возможности

- **Четыре языка.** Python, C++, Pascal и C#, для каждого есть шесть готовых примеров.
- **Оформление по ГОСТ.** Размеры блоков, линии, стрелки и подписи ядро рассчитывает само.
- **Длинные схемы.** Схема делится на листы под страницу отчёта, места разрыва отмечены соединителями.
- **Математическая запись.** `sqrt(a + b)` превращается в `√(a + b)`, а `pow(x, 2)` в `x²`. [Список функций](docs/flowchart-math.md)
- **Связь кода и схемы.** Выберите блок, и редактор покажет его строки. Выберите строку, и выделится её блок.
- **Экспорт.** SVG и PNG для отчёта, draw.io для правки схемы вручную.
- **Доступ для ИИ-агентов.** Агент строит схему прямо в чате через MCP-сервер.

На сайте код обрабатывается в браузере и не отправляется на сервер.

### Что поддерживается

| Язык | Конструкции |
| --- | --- |
| Python | ввод и вывод, `if`, `match`, `while`, `for`, функции |
| C++ | `cin` и `cout`, `if`, `switch`, `while`, `do`, `for`, функции |
| Pascal | ввод и вывод, `if`, `case`, `while`, `for`, `repeat`, процедуры и функции |
| C# | консольный ввод и вывод, `if`, `switch`, `while`, `do`, `for`, `foreach`, методы |

Вместо неподдерживаемой конструкции на схеме появляется блок с пометкой, а под кодом выводится предупреждение.

## Как это работает

```mermaid
flowchart LR
    code[Код программы] --> parser[tree-sitter<br>дерево разбора]
    parser --> converter[Конвертер языка<br>структура алгоритма]
    converter --> layout[Раскладка<br>блоки, линии, листы]
    layout --> output[SVG и draw.io]
```

Все языки приводятся к общей структуре алгоритма, поэтому раскладка и отрисовка у них одни и те же. Ядро не зависит от среды: на сайте оно работает в браузере, а запросы через MCP обрабатывает на сервере.

Подробнее: [архитектура](docs/architecture.md) и [устройство конвейера](docs/adr/0018-flowchart-pipeline.md).

## Подключение ИИ-агента

Адрес MCP-сервера: `https://writechart.fllunn.com/mcp`, авторизация не нужна. Например, для Claude Code:

```bash
claude mcp add --transport http writechart https://writechart.fllunn.com/mcp
```

Инструкции для claude.ai, ChatGPT и Cursor открываются на сайте по кнопке «Подключить AI».

| Инструмент | Что делает |
| --- | --- |
| `build_flowchart` | строит схему по коду и возвращает листы в PNG, SVG или draw.io |
| `get_examples` | возвращает примеры программ |

При вызове через MCP код обрабатывается на сервере и не сохраняется. Лимиты схемы: 3000 символов кода, 500 блоков, 20 листов. Лимиты на один IP-адрес: 120 вызовов в минуту и 5000 в день. Устройство сервера описано в [ADR-0027](docs/adr/0027-mcp-server.md).

## Технологии

[![TypeScript, React, Vite, Tailwind CSS, Node.js, Express, PostgreSQL, Vitest](https://skillicons.dev/icons?i=ts,react,vite,tailwind,nodejs,express,postgres,vitest)](https://skillicons.dev)

Монорепозиторий на Yarn 4 и Turborepo, Node.js 24, TypeScript 7.

| Пакет | Что внутри |
| --- | --- |
| [`core/`](core/) | ядро: превращает код в блок-схему, чистый TypeScript |
| [`frontend/`](frontend/) | сайт: React, Vite, CodeMirror, Tailwind CSS, shadcn/ui |
| [`backend/`](backend/) | API и MCP-сервер: Express 5, PostgreSQL |
| [`shared/`](shared/) | общие Zod-схемы и типы для сайта и сервера |
| [`e2e/`](e2e/) | сквозные тесты в браузере: Playwright |

## Запуск для разработки

Нужны Node.js 24 и Docker.

1. Установите зависимости и создайте файл с настройками:

   ```bash
   corepack enable
   yarn install
   cp .env.example .env
   ```

2. В `.env` задайте `POSTGRES_PASSWORD` и впишите тот же пароль в `DATABASE_URL` и `DATABASE_URL_TEST`.

3. Запустите базу и серверы разработки:

   ```bash
   docker compose up -d
   yarn dev
   ```

Адрес сайта появится в терминале.

## Проверки

| Команда | Что проверяет |
| --- | --- |
| `yarn lint` | правила кода и границы модулей |
| `yarn typecheck` | типы |
| `yarn test` | модульные тесты и тесты API, нужна запущенная база |
| `yarn coverage` | покрытие: не ниже 80 % в каждом пакете |
| `yarn e2e` | путь от ввода кода до экспорта в Chromium, нужна запущенная база |

Перед первым запуском `yarn e2e` установите браузер:

```bash
yarn workspace @writechart/e2e playwright install chromium --only-shell
```

GitHub Actions запускает проверки на каждый PR. После слияния в `master` и одобрения владельца новая версия выкладывается на сайт.

## Как мы работаем

Каждая задача проходит путь от issue и спецификации в [OpenSpec](openspec/) до кода и PR. Код пишем вместе с ИИ-агентами: автор задачи утверждает спецификацию до начала работы и проверяет результат.

- [`CONTRIBUTING.md`](CONTRIBUTING.md): как взять задачу и слить PR
- [`AGENTS.md`](AGENTS.md): правила для ИИ-агентов и все команды
- [`docs/adr/`](docs/adr/README.md): архитектурные решения и их причины
