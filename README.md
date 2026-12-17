# Sutura CLI

Sutura is a command-line toolkit for developers supporting **institutional fixed-income trades**. It turns recurring support scenarios into reusable procedures that a developer can run from a shell or follow step by step in an interactive terminal.

Each **pipeline** handles one support scenario. It defines the information to collect, the checks to run, how to interpret the findings and which corrections an operator can review. Pipelines can share **operations**, such as a lookup, without sharing the same inputs or decision rules.

For example, a support team could write separate pipelines for a trade missing from the booking system, an allocation that does not match the executed quantity, or a settlement instruction rejected by a custodian. Each would start from a different symptom and collect different evidence.

**Version 0.2 ships one example pipeline** for a missing settlement account. Its account and counterparty operations demonstrate how a pipeline combines checks and verifies an approved correction. The scenarios above illustrate possible future pipelines. All data and services are simulated in memory. Sutura has no live integrations and never posts a ticket.

## Run from source

Use Node.js 24 LTS and npm 11. Install once, then work offline.

```sh
npm ci
npm run build
npm run typecheck
npm test
npm start
```

Use `node dist/cli.js` in place of `sutura` when running from a checkout. After installation, both `sutura` and its compatibility alias `support` are available. Run `npm run check` for strict TypeScript checks, tests and a generated reference check.

## Find and run a pipeline

Run `sutura` to browse the catalog interactively. From a shell, use `sutura --help` to list commands or `sutura catalog --json` to inspect their inputs and possible effects. Each pipeline defines its own positional arguments.

```text
sutura <pipeline> --help
sutura <pipeline> <arguments...>
sutura <pipeline> <arguments...> --json
```

The default command runs a diagnosis and previews any proposed changes. For pipelines that permit corrections, `--apply` opens a confirmation prompt in an interactive terminal. JSON and stdin requests are read-only. Each CLI process starts a fresh case.

### Example pipeline for a missing settlement account

In this example, a developer needs to find out why a settlement account is unavailable for booking. The first argument is the account reference and the second is the intended counterparty's CNPJ. This pipeline also accepts a booking desk and a ticket reference.

```sh
sutura missing-account --help
sutura missing-account AC-42 00DEMO00A00100
sutura missing-account AC-42 00DEMO00A00100 --json
sutura missing-account AC-42 00DEMO00A00100 --apply
```

Direct calls to this pipeline use the `both-missing` demo snapshot. After confirmation, Sutura creates and verifies the counterparty before registering the account. It then checks whether the account is available for booking. The [command reference](docs/commands.md) lists all 14 fixtures for this example and the four operations you can run separately.

## Work through a case interactively

Choose a pipeline, supply the case details and review the findings. If a correction is available, press Y to confirm the listed changes together or Esc to cancel. Select the plain-text result to copy it into a ticket.

| Screen | Controls |
| --- | --- |
| Catalog | Up and Down move focus. Enter opens the selection. |
| Setup | Left and Right cycle scenarios. Up and Down choose a field. Enter replaces its value, Ctrl+U clears the draft and Esc goes back. R runs checks. |
| Investigation | Space expands stored evidence. Enter supplies missing information. For pending delivery, R rechecks and F finishes with a pending summary. |
| Review | E edits a field and recomputes. X simulates access expiry. On the next confirmation, use A to sign back in or B to change operator. Both require a new review. |
| Result | R repeats diagnosis against the same destination. N clears the case. Q exits. Use PgUp and PgDn for longer screens. |

## Add or remove a pipeline

Each pipeline lives in its own folder under [`src/pipelines/`](src/pipelines). Its definition supplies the command, argument descriptions, terminal catalog entry and generated documentation. To try the [example template](templates/check-region) from a checkout, run the following commands.

```sh
cp -R templates/check-region src/pipelines/check-region
npm run docs
npm run check
node dist/cli.js check-region WEST
```

To remove the example, move `src/pipelines/check-region` outside `src` and rerun `npm run docs` and `npm run check`. Restart the terminal UI to see the updated catalog. The [authoring guide](docs/contributing.md) covers validation, shared operations, tests and retiring a command.

## Install and upgrade

Build a tarball with `npm pack`. To try it without changing the global installation, run the following from the checkout.

```sh
npm install --prefix ./demo-install ./sutura-cli-0.2.0.tgz
./demo-install/node_modules/.bin/sutura --version
./demo-install/node_modules/.bin/sutura
```

Use `sutura.cmd` on Windows. For an internal release, the release owner selects the npm scope and registry. Substitute the approved values in `npm install --global @scope/sutura-cli@0.2.0 --registry=https://registry.example.invalid`. To upgrade, replace the version with the next reviewed version and check `sutura --version`. The local tarball has the unscoped name `sutura-cli`.

See the [automation contract](docs/automation.md), [authoring guide](docs/contributing.md) and [verification record](docs/verification.md).
