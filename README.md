# Sutura CLI

Sutura is a command-line toolkit for developers supporting **institutional fixed-income trades**. It turns recurring support scenarios into reusable procedures that a developer can run from a shell or follow step by step in an interactive terminal.

Each **pipeline** handles one support scenario. It defines the information to collect, the checks to run, how to interpret the findings and which corrections an operator can review. Pipelines can share **operations**, such as a lookup, without sharing the same inputs or decision rules.

**Allocation mismatch** compares two quantities. **Missing settlement account** combines account and counterparty checks and verifies an approved correction. **Order status request** turns a selection of fixed values into a ticket draft. All examples use synthetic data. Sutura has no live integrations and never posts a ticket.

## Run from source

Use Node.js 24 LTS and npm 11. Install once, then work offline.

```sh
npm ci
npm run check
npm start
```

Use `node dist/cli.js` in place of `sutura` when running from a checkout. After installation, both `sutura` and its compatibility alias `support` are available. For a quick rebuild, run `npm run build`.

## Find and run a pipeline

Run `sutura` to browse the catalog interactively. From a shell, use `sutura --help` to list commands or `sutura catalog --json` to inspect their inputs and possible effects. Each pipeline defines its own positional arguments.

```text
sutura <pipeline> --help
sutura <pipeline> <arguments...>
sutura <pipeline> <arguments...> --json
```

The default command runs a diagnosis and previews any proposed changes. For pipelines that permit corrections, `--apply` opens a confirmation prompt in an interactive terminal. JSON and stdin requests are read-only. Each CLI process starts a fresh case.

### Pick a status and draft a ticket

Run `sutura` and open **Orders → Order status request**. Highlight **status**, press Enter, choose a status with the arrow keys and press Enter again. For **urgent**, pick Yes or No. For **evidence**, toggle each supporting record with Space and press Enter to save the set. Esc backs out without saving. Press R to generate a masked ticket draft. This example never changes the order.

The same inputs work from a shell.

```sh
sutura order-status --help
sutura order-status ORD-42 CANCELLED true desk,venue
sutura order-status ORD-42 CONFIRMED false --json
```

### Check a trade allocation

Use the executed quantity and the sum of the active allocations for **one trade**, in the same whole units. For example, if a trade executed for 1,000 bonds and two active allocations total 600 and 350, check the shortfall with the first command below.

```sh
sutura allocation-mismatch 1000 950
sutura allocation-mismatch 1000 1000 DEMO-23 --json
sutura allocation-mismatch --fixture over-allocated
```

The first command reports 50 unallocated units. A shortfall or excess returns `needs_review` (exit 3). Equal quantities return `no_change` (exit 0). Zero allocated units is a known total. An unknown total requires more input. The comparison is read-only and uses the totals you supply. It does not retrieve trade records, verify individual account assignments or move allocations.

### Investigate a missing settlement account

In this example, a developer needs to find out why a settlement account is unavailable for booking. The first argument is the account reference and the second is the intended counterparty's CNPJ. This pipeline also accepts a booking desk and a ticket reference.

```sh
sutura missing-account --help
sutura missing-account AC-42 00DEMO00A00100
sutura missing-account AC-42 00DEMO00A00100 --json
sutura missing-account AC-42 00DEMO00A00100 --apply
```

Direct calls to this pipeline use the `both-missing` demo snapshot. After confirmation, Sutura creates and verifies the counterparty before registering the account. It then checks whether the account is available for booking. The [command reference](docs/commands.md) lists all 14 fixtures for this example and the four operations you can run separately.

## Work through a case interactively

Run `sutura` with no arguments in a terminal that supports the alternate screen, such as Windows Terminal hosting CMD or PowerShell. Sutura fills the window, keeps keyboard shortcuts at the bottom and adjusts to resizing. On a narrow screen, details follow the list. Use PgUp and PgDn to scroll. If both panels overflow, Tab switches which one scrolls.

Choose a pipeline, supply the case details and review the findings. Selecting a value never approves a correction. Press Y at the separate review screen to confirm the listed changes together or Esc to cancel. Copy the plain-text result before quitting. Q from the catalog or a result, or Ctrl+C anywhere, restores the previous shell screen. Ordinary CLI commands stay inline.

| Screen        | Controls                                                                                                                                                       |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Catalog       | Up and Down move focus. Enter opens the selection.                                                                                                             |
| Setup         | Left and Right cycle scenarios. Up and Down choose a field. Enter replaces its value, Ctrl+U clears the draft and Esc goes back. R runs checks.                |
| Investigation | Space expands stored evidence. Enter supplies missing information. For pending delivery, R rechecks and F finishes with a pending summary.                     |
| Review        | E edits a field and recomputes. X simulates access expiry. On the next confirmation, use A to sign back in or B to change operator. Both require a new review. |
| Result        | R repeats diagnosis against the same destination. N clears the case. Q exits. Use PgUp and PgDn for longer screens.                                            |

## Add or remove a pipeline

Each pipeline lives in its own folder under [`src/pipelines/`](https://github.com/vchristovam/sutura-cli/tree/main/src/pipelines). Its definition supplies the command, argument descriptions, terminal catalog entry and generated documentation. To try the [example template](https://github.com/vchristovam/sutura-cli/tree/main/templates/check-region) from a checkout, run the following commands.

```sh
cp -R templates/check-region src/pipelines/check-region
npm run docs
npm run check
node dist/cli.js check-region WEST
```

To remove the example, move `src/pipelines/check-region` outside `src` and rerun `npm run docs` and `npm run check`. Restart the terminal UI to see the updated catalog. The [authoring guide](docs/contributing.md) covers validation, shared operations, tests and retiring a command.

## Install and upgrade

To try a local package without changing the global installation, run the following from the checkout.

```sh
archive=$(npm pack --silent)
npm install --prefix ./demo-install "./$archive"
./demo-install/node_modules/.bin/sutura --version
./demo-install/node_modules/.bin/sutura
```

Use `sutura.cmd` on Windows. For an internal installation or upgrade, use the approved package scope, version and registry, then check `sutura --version`. The local tarball has the unscoped name `sutura-cli`.

## Development

Run `npm run check` for strict TypeScript, linting, formatting, a clean build, tests, generated docs and version consistency. Run `npm run test:package` to install and exercise the tarball in a temporary directory.

See the [contributor guide](CONTRIBUTING.md), [automation contract](docs/automation.md), [verification record](docs/verification.md) and [changelog](CHANGELOG.md).
