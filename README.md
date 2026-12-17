# Sutura CLI

Investigate a missing settlement account, review the evidence, and copy a ticket update from the terminal. Version 0.2 uses synthetic data and in-memory services only. It never connects to a corporate system, reads credentials or posts a ticket.

## Run from source

Use Node.js 24 LTS and npm 11. Install once, then work offline.

```sh
npm ci
npm run build
npm run typecheck
npm test
npm start
```

The executable is `sutura`. The `support` alias and existing two-word commands still work. In a checkout use `node dist/cli.js` in its place. Run `npm run check` for strict TypeScript checks, tests and a generated reference check.

## Run a pipeline inline

```sh
sutura --help
sutura missing-account --help
sutura missing-account AC-42 00DEMO00A00100
sutura missing-account AC-42 00DEMO00A00100 --json
sutura missing-account AC-42 00DEMO00A00100 --apply
```

The first argument identifies the account. The second is the intended counterparty's CNPJ. The optional third and fourth arguments are the booking desk and ticket reference. Direct calls use the **both-missing** demo snapshot. The first two calls with a target only preview changes. The last asks for confirmation in a terminal.

## Add or remove a pipeline

Copy [the example folder](templates/check-region) to `src/pipelines/check-region`, then run `npm run docs` and `npm run check`. Run `node dist/cli.js check-region WEST` to try it. Removing that folder and repeating the same two commands removes its command, tests, terminal entry and generated documentation. The [authoring guide](docs/contributing.md) covers the full example, validation, shared operations and removal.

## Try a ticket

Open `sutura` in a terminal, press Enter on **Missing settlement account**, then press Right six times to select **both-missing**. Press R to investigate. Use Up and Down to select evidence and Space to expand it. Confirm the two listed changes once with Y, or use Esc to cancel. The counterparty must be verified before the account can be registered. Select the plain-text summary to copy it, then press N to start a fresh case. Press Q in the catalog to exit.

| Screen | Controls |
| --- | --- |
| Catalog | Up and Down move focus. Enter opens the selection. |
| Setup | Left and Right cycle scenarios. Up and Down choose a field. Enter replaces its value, Ctrl+U clears the draft and Esc goes back. R runs checks. |
| Investigation | Space expands stored evidence. Enter supplies missing information. For pending delivery, R rechecks and F finishes with a pending summary. |
| Review | E edits a field and recomputes. X simulates access expiry. On the next confirmation, use A to sign back in or B to change operator. Both require a new review. |
| Result | R repeats diagnosis against the same destination. N clears the case. Q exits. Use PgUp and PgDn for longer screens. |

Check the same scenarios from a shell after installation.

```sh
sutura --version
sutura catalog --json
support settlement missing-account --help
support settlement missing-account --fixture both-missing --json
support settlement missing-account --fixture both-missing --apply
support account lookup --fixture wrong-owner --json
support counterparty lookup --fixture ready --json
support account register --fixture account-missing --apply
support counterparty create --fixture both-missing --apply
```

Only an interactive `--apply` can ask for approval on the command line. Enter cancels. Each process starts fresh. JSON and stdin are read-only. The [command reference](docs/commands.md) lists the 14 scenarios and their preview outcomes.

## Install and upgrade

Build a tarball with `npm pack`. To try it without changing the global installation, run the following from the checkout.

```sh
npm install --prefix ./demo-install ./sutura-cli-0.2.0.tgz
./demo-install/node_modules/.bin/sutura --version
./demo-install/node_modules/.bin/sutura
```

Use `sutura.cmd` on Windows. For an internal release, the release owner selects the npm scope and registry. Substitute the approved values in `npm install --global @scope/sutura-cli@0.2.0 --registry=https://registry.example.invalid`. To upgrade, replace the version with the next reviewed version and check `sutura --version`. The local tarball has the unscoped name `sutura-cli`.

See the [automation contract](docs/automation.md), [authoring guide](docs/contributing.md) and [verification record](docs/verification.md).
