# Как работать в команде

Правила для людей. Правила для агентов: [`AGENTS.md`](AGENTS.md). Причины решений: [ADR-0019](docs/adr/0019-team-process.md), [ADR-0020](docs/adr/0020-optional-approval.md).

## Задачи

Задачи живут в GitHub Issues и на доске GitHub Projects проекта.

- **Один issue = одно изменение OpenSpec = одна ветка = один PR.** Строки `tasks.md` в issue не копируй.
- Если работа велика для одного человека, раздели её на несколько изменений OpenSpec, у каждого свой issue.
- Ролей нет: любой берёт любую задачу. Сроков и вех тоже нет.

## Путь задачи по доске

Задача проходит доску один раз. Proposal и код лежат в одной ветке и уходят одним PR.

| Этап | Колонка | Кто двигает |
|---|---|---|
| Идея, никто не взял | Backlog | любой |
| Агент пишет proposal (`/opsx:propose`), ты читаешь и утверждаешь его агенту; агент пишет код по `tasks.md` (`/opsx:apply`) | In progress | автор |
| PR (proposal + код) ждёт CI (и ревью, если автор его попросил) | In review | автор |
| PR слит | Done | GitHub сам, по `Closes #N` |

## Как взять задачу

1. Поставь себя в **Assignee** и переведи карточку в **In progress**.
2. Только потом создавай ветку от `master`: `<тип>/<имя-изменения>`, например `feat/add-flowchart-cpp`.
3. Если у задачи уже есть исполнитель, не трогай её: напиши ему.

## PR

- В тексте PR пиши `Closes #N` (раздел «Задача» в шаблоне). Тогда после слияния issue закроется сам.
- Коммиты по Conventional Commits со scope: `feat(core): add cpp parser`. Типы и примеры: [`AGENTS.md`](AGENTS.md#процесс).

## Ревью

- Proposal утверждает **автор задачи** своему агенту, до кода. PR для этого не нужен.
- Approve на PR **не обязателен**: ruleset `master` его не требует. Исключение — PR, который меняет файлы ворот качества из [`.github/CODEOWNERS`](.github/CODEOWNERS): его утверждает владелец проекта ([ADR-0023](docs/adr/0023-tests-and-ci-protection.md)).
- Нужен второй взгляд — попроси кого-нибудь из команды и дождись ответа перед слиянием.

## Удаление тестов

Проверка `quality-guard` не пропустит PR, в котором тестов в пакете стало меньше, чем в `master`. Если тесты удаляются вместе с функцией, попроси владельца проекта поставить метку `tests-removed`: проверка принимает её, только если метку поставил владелец. Перенос тестов между файлами одного пакета проходит без метки.

## Слияние

1. CI зелёный, ветка актуальна («Update branch», если `master` ушёл вперёд); если просил ревью — оно пройдено.
2. Автор архивирует изменение (`/opsx:archive <имя>`) в той же ветке и коммитит архив последним коммитом.
3. **Сливает автор:** кнопка GitHub, режим merge commit.

## Настройки ruleset `master` (владелец)

Ruleset настраивает владелец репозитория вручную: Settings → Rules → Rulesets → `master`.

- Require status checks to pass: `check`, `e2e`, `quality-guard`; Require branches to be up to date before merging.
- Require a pull request before merging: Required approvals — 0; Require review from Code Owners; Dismiss stale pull request approvals when new commits are pushed. Require approval of the most recent reviewable push не включать: с ней GitHub требует approve на каждый PR.
- Block force pushes; Restrict deletions.
- Bypass list — только владелец.

Новые настройки сначала включаются в режиме **Evaluate**. Проверочный PR меняет файл из `.github/CODEOWNERS` и обычный файл кода: в Evaluate GitHub показывает, что для первого нужен approve владельца, а второй сливается без approve. После этого режим переключается в **Active**.

## Метки

| Группа | Метки |
|---|---|
| Пакет | `core`, `frontend`, `backend`, `shared`, `e2e`, `ci`, `docs` |
| Тип | `feat`, `fix`, `chore` |

Метки ставит тот, кто заводит issue. Форма issue их не ставит.
