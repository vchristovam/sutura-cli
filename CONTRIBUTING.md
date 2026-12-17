# Contributing to Sutura

Use Node.js 24 and npm 11. Run `npm ci` from a clean checkout. The repository contains one ESM package, with two executable names and a shared application layer.

## Where changes belong

| Path                                      | Responsibility                                                                                                              |
| ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `src/pipelines/<name>/`                   | One support procedure, its arguments, decisions, fixtures and tests. Start with the [pipeline guide](docs/contributing.md). |
| `src/operations/`                         | Reusable observations, operation definitions and eligibility checks.                                                        |
| `src/core/`                               | Pipeline registration, validation, authorization, review, execution and verification.                                       |
| `src/commands/`, `src/tui.tsx`, `src/ui/` | Command parsing, help and terminal presentation. Keep business rules out of these interfaces.                               |
| `test/`                                   | Shared contracts, subprocess tests, keyboard interactions, build and release checks.                                        |
| `scripts/`                                | Documentation generation, package verification and terminal smoke checks.                                                   |
| `docs/`, `templates/`                     | Operator and author documentation, plus a working pipeline example.                                                         |
| `.changeset/`, `.github/`                 | Pending release notes, CI and dependency updates.                                                                           |

The TypeScript build emits `dist/` and clears it on each build. Do not edit generated JavaScript or [the command reference](docs/commands.md) by hand.

## Before opening a pull request

1. Add a regression case for changed behavior. Use synthetic identifiers and assert both the expected result and forbidden effects.
2. Run `npm run docs` if command definitions or example outcomes changed.
3. For operator-facing changes, run `npm run changeset` and include the new file in your pull request. Read the [release policy](docs/releases.md) before choosing a bump.
4. Run `npm run format` and inspect the diff. Run `npm run check` and `npm run test:package`. On Linux or WSL, exercise the terminal with `python3 scripts/terminal-smoke.py node dist/cli.js` using Python 3.11 or newer.
5. Describe the affected support scenario, how you verified it and any compatibility or migration impact. Keep ticket data, credentials, tarballs and local logs out of Git.

## Focused checks

| Command                 | Purpose                                                                                                         |
| ----------------------- | --------------------------------------------------------------------------------------------------------------- |
| `npm run typecheck`     | Check source and tests without emitting JavaScript.                                                             |
| `npm run lint`          | Run ESLint with type information for the application and tests, plus React hook rules. Warnings fail the check. |
| `npm run format:check`  | Check Prettier formatting without editing files.                                                                |
| `npm test`              | Clean the build directory, compile and run shared and colocated Node tests.                                     |
| `npm run docs:check`    | Compare a freshly built catalog with the generated reference.                                                   |
| `npm run release:check` | Check manifest, lockfile, executable mappings and the newest changelog entry.                                   |
| `npm run test:package`  | Pack and install outside the checkout, then check both executables and the bundled changelog.                   |

Branch workflows use [ESLint flat config](https://eslint.org/docs/latest/use/configure/configuration-files), [typed linting](https://typescript-eslint.io/getting-started/typed-linting/), [Prettier](https://prettier.io/docs/cli#--check) and the [GitHub Node.js CI pattern](https://docs.github.com/en/actions/automating-builds-and-tests/building-and-testing-nodejs). Review dependency bot updates like any other change.
