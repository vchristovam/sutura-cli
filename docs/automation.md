# Automation contract v1

Choose one source of input. Pass positional arguments in the order shown by `sutura <command> --help`, select `--fixture ID`, or use `--stdin`. Direct calls use the command's demo default. Mixing sources, omitting a required positional argument or giving too many values returns exit 2. The `--stdin` option consumes one UTF-8 JSON object from a pipe or file. Only `fixture` and optional `input` are accepted. The scenario supplies the destination snapshot and initial fields. Overrides affect the request alone.

```sh
printf '%s\n' '{"fixture":"missing-context","input":{"bookingContext":"DESK-A"}}' | support settlement missing-account --stdin --json
```

Use strings for identifiers, including leading zeroes. Demo values are `AC-42`, `00DEMO00A00100` and optional ticket `DEMO-17`. These are fictional keys. The demo accepts up to 64 ASCII letters, digits or hyphens. An empty required value in a valid stdin request yields `needs_input`. The optional booking desk is `DESK-A` or `DESK-B`. When eligibility needs it, provide the requested field and repeat the diagnosis. Lookups accept their own key and optional ticket only. See `sutura catalog --json` for entry-specific fields.

For example, `sutura missing-account AC-42 00DEMO00A00100 --json` and `support settlement missing-account --fixture both-missing --json` both identify the entry as `settlement missing-account`. For sensitive input, prefer stdin because shell arguments can appear in history and process listings. Never use real credentials.

### Fixed choices

`sutura catalog --json` returns each field's `type`. For selectors, `options` contains the stable `value`, the operator-facing `label` and an optional `description`. Legacy fields keep their `choices` array as well. Use option values exactly as declared.

| Type          | Positional value  | JSON input                                           |
| ------------- | ----------------- | ---------------------------------------------------- |
| `string`      | `ORD-42`          | `"ORD-42"`                                           |
| `enum`        | `CANCELLED`       | `"CANCELLED"`                                        |
| `boolean`     | `true` or `false` | A JSON boolean or the corresponding lowercase string |
| `multiselect` | `desk,venue`      | `["desk","venue"]` or `"desk,venue"`                 |

Duplicate or unknown selections, spaces around commas and wrong JSON types return exit 2. An empty string clears a field. An empty array clears a multiselect. A missing required value in a valid request returns `needs_input`. The following commands produce the same draft, with evidence in declaration order.

```sh
sutura order-status ORD-42 CANCELLED true desk,venue --json
printf '%s\n' '{"fixture":"draft","input":{"orderRef":"ORD-42","status":"CANCELLED","urgent":true,"evidence":["venue","desk"]}}' | sutura order-status --stdin --json
```

### Allocation quantities

`sutura allocation-mismatch <executedQty> <allocatedQty> [ticketRef]` compares two operator-supplied totals for the same trade. The catalog marks these arguments with `format: "whole-units"`. Pass base-10 digit strings of up to 64 characters. Execution must be positive, and the allocated total can be zero. Both quantities are visible in the terminal and summary. Use synthetic data only.

| Reason             | Meaning                                                                      | Exit |
| ------------------ | ---------------------------------------------------------------------------- | ---- |
| `ALLOCATION_MATCH` | Executed and allocated quantities are equal.                                 | 0    |
| `UNDER_ALLOCATED`  | Some executed units remain unallocated.                                      | 3    |
| `OVER_ALLOCATED`   | Active allocations exceed the executed quantity.                             | 3    |
| `INPUT_REQUIRED`   | A required quantity was left blank in the selected fixture or stdin request. | 3    |

The result contains no proposed actions or effects. Supplying `--apply`, negative numbers or fractional units returns `invalid_input` (exit 2).

## One JSON object on stdout

| Field                | Meaning                                                                                                                                                                                                                                                                 |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| schemaVersion        | Integer 1. Removing or reinterpreting a field requires a new version.                                                                                                                                                                                                   |
| entry                | Catalog ID, `catalog`, or null for an unknown command.                                                                                                                                                                                                                  |
| environment, runId   | Constant `demo` and an opaque string unique to the case.                                                                                                                                                                                                                |
| status, reason       | Status below and a stable machine-readable reason code.                                                                                                                                                                                                                 |
| summary, nextAction  | Masked ticket text and a string or null for the next step.                                                                                                                                                                                                              |
| data.requiredInputs  | Array of field names still needed.                                                                                                                                                                                                                                      |
| data.steps           | Ordered observations with string id, outcome, source, ISO observedAt, masked evidence and reason. Expanding a step performs no reads.                                                                                                                                   |
| data.proposedActions | Ordered changes with string id, operation, description and dependsOn, an array of earlier action IDs.                                                                                                                                                                   |
| data.review          | Optional array of review lines for a proposal.                                                                                                                                                                                                                          |
| data.effects         | Array of operation, reference and outcome (confirmed, rejected or unknown). Always empty in a JSON preview.                                                                                                                                                             |
| data.entries         | Catalog only. Array of id, name, kind, domain, title, purpose, ordered inputs (name, description, required and optional choices), checks, effects and examples. Use name for direct calls. The stable id remains the JSON entry, including when using the shorter name. |

Treat the status and reason as the contract. Ignore run IDs and observation timestamps in parity checks. Do not parse human text or assume exit 0 means a change occurred.

| Exit | Status                             | Interpretation                                                                          |
| ---- | ---------------------------------- | --------------------------------------------------------------------------------------- |
| 0    | ok, no_change, proposed, applied   | Read complete, target already verified, review available, or approved changes verified. |
| 1    | failed                             | Technical failure or known rejection without confirmed or uncertain effects.            |
| 2    | invalid_input                      | Check the command, flags and payload.                                                   |
| 3    | needs_input, needs_review, pending | Supply missing information, escalate a conflict or wait and recheck.                    |
| 4    | denied                             | Sign in again or request access.                                                        |
| 5    | partial                            | At least one effect confirmed. The full objective remains unverified.                   |
| 6    | unknown                            | No confirmed effect and an attempted operation has an uncertain outcome.                |
| 7    | cancelled                          | Operator declined before a write.                                                       |

## Approval and recovery

Use interactive review to check the operator, environment, masked target, dependencies and expected result. A changed plan needs new approval. An account that arrived during review needs no duplicate write. A conflict never authorizes reassignment or reactivation. There is no unattended confirmation flag.

For `second-write-timeout`, retain the verified counterparty and copy the operation reference before leaving. An example ticket update follows.

> DEMO-17 · Counterparty creation verified. Account registration is uncertain. Reconcile DEMO-OP-02 before retrying. Booking availability remains unverified.

Rechecking the same case reconciles the reference without resending the request. This demo deliberately leaves timed-out requests unresolved. Esc cancels before execution. No compensating deletion is attempted. The sanitized audit is in memory and disappears when the case is discarded. A new process or ticket gets a fresh scenario, so it cannot reconcile a previous case.
