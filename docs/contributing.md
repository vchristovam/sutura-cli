# Author a support pipeline

A pipeline is a trusted TypeScript folder under `src/pipelines/`. One default export describes the command, its arguments, the checks it needs and its decision. A clean build discovers these folders relative to the application. There is no registration list to edit and no external plugin loading.

## Add a working example

From the repository root after `npm ci`, copy [the template](https://github.com/vchristovam/sutura-cli/blob/main/templates/check-region/index.ts) into a new folder. Use a fresh name if the destination exists.

```sh
cp -R templates/check-region src/pipelines/check-region
npm run docs
npm run check
node dist/cli.js --help
node dist/cli.js check-region --help
node dist/cli.js check-region WEST --json
node dist/cli.js check-region EAST
```

On Windows use `Copy-Item -Recurse templates/check-region src/pipelines/check-region` for the copy. WEST returns `ok` and exit 0. EAST routes to another desk with `needs_review` and exit 3. An invalid value such as NORTH returns `invalid_input` and exit 2. Open `npm start` to see **Check region** under **Routing**. The new entry also appears in [the generated reference](commands.md).

## Turn a ticket into a pipeline

Choose a synthetic ticket, the correct outcome and the conditions where support should stop. Rename the folder and the exported `name` together, for example `check-region` to `route-ticket`. Update the title, descriptions, examples, fixtures and tests in the same folder.

| Part                             | What to supply                                                                                                                                                                                                                                                                                                                                                     |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `index.ts`                       | Default export from `definePipeline` in `../../core/pipeline.js`. Use a unique lowercase name with hyphens. An optional `id` preserves a previous topic and its JSON identifier. Commands cannot shadow one another or the reserved catalog, help and version names.                                                                                               |
| `domain`, `title`, `description` | Terminal group, selection label and operator-facing purpose. Write the symptom in terms the support team uses.                                                                                                                                                                                                                                                     |
| `arguments`                      | One object per positional argument in order. Give each a camelCase `name` and a `description` explaining its meaning. Required arguments come first. Set `required: false` for optional fields. Use `choices` for an enumeration or a pure `validate(value)` predicate for a narrower rule. The demo accepts strings of up to 64 ASCII letters, digits or hyphens. |
| `fixtures`                       | Map public scenario names to `{input, scenario}`. The optional `scenario` selects simulated adapter state and defaults to ready. The optional `input` supplies only declared fields. See [the settlement presets](https://github.com/vchristovam/sutura-cli/blob/main/src/operations/index.ts).                                                                    |
| `defaultFixture`                 | Snapshot used for inline arguments. Defaults to the first fixture. The TUI initially shows the first fixture and lets the operator change it.                                                                                                                                                                                                                      |
| `checks`, `effects`              | Ordered named reads and the permitted operations. Both default to empty. Keep a read-only investigation free of effects.                                                                                                                                                                                                                                           |
| `run({input, facts})`            | Return a decision from validated inputs and recorded observations. Use `outcome` for a status, stable reason, masked summary and optional next action. Never echo a raw identifier or perform I/O in a decision.                                                                                                                                                   |
| `examples`                       | Complete shell invocations with synthetic values. These appear in help, the setup screen and Markdown.                                                                                                                                                                                                                                                             |
| `*.test.ts` or `*.test.tsx`      | Tests live beside the definition. The test runner finds them and the production build excludes them.                                                                                                                                                                                                                                                               |

### Offer a fixed list of values

Use an `enum` for exactly one option, `boolean` for Yes or No, or `multiselect` for a set. The terminal shows each label and optional description. The CLI accepts the stable, case-sensitive `value`. A field without a type is plain text. Existing `choices: ['DESK-A', 'DESK-B']` declarations still work as single-select lists.

```ts
arguments: [
  {
    name: 'status',
    type: 'enum',
    description: 'Requested order status',
    options: [
      {value: 'CONFIRMED', label: 'Confirmed', description: 'Request confirmation'},
      {value: 'CANCELLED', label: 'Cancelled', description: 'Request cancellation'},
    ],
  },
  {name: 'urgent', type: 'boolean', description: 'Flag for urgent review'},
  {
    name: 'evidence',
    type: 'multiselect',
    description: 'Available records',
    required: false,
    options: [
      {value: 'desk', label: 'Desk instruction'},
      {value: 'venue', label: 'Venue report'},
    ],
  },
]
```

Supply nonempty, unique labels and IDs. IDs start with an ASCII letter or digit and contain up to 64 letters, digits or hyphens. Declare boolean fields without `options`. Use either legacy `choices` or typed `options` on a field. Keep identifiers such as `cnpj`, `accountRef` and `ticketRef` out of option lists because labels and values are public metadata.

Use strings in fixtures, for example `{status: 'CANCELLED', urgent: 'true', evidence: 'desk,venue'}`. A decision always receives strings. Compare booleans with `input.urgent === 'true'` because the string `'false'` is truthy. A multiselect becomes a comma-separated string in declaration order. Empty selections count as missing input. Selecting any option supplies context only. The shared review step is still required for corrections.

See the [order status example](https://github.com/vchristovam/sutura-cli/blob/main/src/pipelines/order-status/index.ts) for a complete read-only procedure and the [automation contract](automation.md) for native JSON inputs. Rebuild with `npm run docs` after editing options.

### Compare quantities without a service call

Use `format: 'whole-units'` only for non-sensitive counts that operators should see in full. The shared validator accepts digit strings and the pipeline can impose a narrower range. Other fields keep the default masking behavior. See [allocation mismatch](https://github.com/vchristovam/sutura-cli/blob/main/src/pipelines/allocation-mismatch/index.ts) for a read-only decision that uses exact integer arithmetic and requires no settlement operations.

### Reuse an operation

For an account procedure, import `registerAccount` from `../../operations/decisions.js`, `settlementInputs` and `scenarios` from `../../operations/index.js`, and `checks` from `../../core/pipeline.js`. These properties reuse the standalone operation's preconditions.

```ts
arguments: settlementInputs,
fixtures: scenarios,
defaultFixture: 'account-missing',
checks: [...checks],
effects: ['account register'],
run: ({facts}) => registerAccount(facts),
```

The [missing-account procedure](https://github.com/vchristovam/sutura-cli/blob/main/src/pipelines/missing-account/index.ts) can propose both registrations. The shared engine verifies eligibility, requires explicit review, rechecks facts and permissions, executes in order and reconciles uncertain effects. A new pipeline can combine existing checks and operations. A genuinely new integration or mutation requires its own reviewed adapter, authorization and verification logic. Keep imports pointed at shared operations or the core so that removing a sibling cannot break another pipeline.

### Test and release

Exercise every branch with fictional data. Cover denied or stale reads, invalid arguments, missing prerequisites, cancellation and any uncertain results. Assert which effects occur and which must never occur. Run `npm run docs` to regenerate the command reference. Add a [changeset](releases.md) describing the operator-visible behavior, then run `npm run check` and `npm run test:package`. Follow the [packaged checks](verification.md) and submit the changes for review.

## Remove or retire a pipeline

1. Inspect `sutura catalog --json` and identify consumers of the command and any older topic. Removing a public command can break scripts. Coordinate the release or keep its ID while renaming it.
2. Delete the single corresponding directory, such as `src/pipelines/check-region/`, including its tests and local fixtures. To try this reversibly, move it outside `src` instead. Leave reusable operations in place.
3. Run `npm run docs` and `npm run check`. Every build clears the generated `dist` tree. Restart the TUI. The entry should disappear from the catalog, help and generated reference. `node dist/cli.js check-region WEST --json` should now exit 2. Check any hand-written guides for references to the retired command.
4. Repack and upgrade installed copies. Editing a checkout does not modify packages already installed elsewhere.

Before enabling live integrations, obtain the identity team's sign-in, renewal and attribution model, API owners' lookup, write, idempotency and reconciliation rules, database owners' parameterized read queries and least-privilege connection policy, support and security approval for audit retention and ticket fields, and the release team's platform and registry decisions. No live driver, policy or endpoint is included here.
