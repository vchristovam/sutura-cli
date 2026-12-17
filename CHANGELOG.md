# Sutura CLI

User-facing changes are grouped by version. Sutura follows [Semantic Versioning](https://semver.org/).

## 0.4.1

### Patch Changes

- 236ff18: Keep keyboard input active when entering or leaving a picker so rapid selections and navigation keys reach the current screen.

## 0.4.0

### Minor Changes

- eed3078: Use the full terminal window and return to your previous shell screen on exit. Pick fixed values, yes/no answers or multiple options from the keyboard. Try all three in the read-only `sutura order-status` ticket draft. Existing `choices` fields now use the same picker.

## 0.3.0

### Minor Changes

- 11196f5: Compare executed and allocated quantities with `sutura allocation-mismatch`. The read-only pipeline reports a shortfall or excess in whole units and suggests what to investigate next.

## 0.2.0

_2026-12-16 · [Changes since 0.1.0](https://github.com/vchristovam/sutura-cli/compare/1984c717049dd014538e43ba395da80eb992f6e7...8c1a496313fb706ba4060f99fdea5ab9a00f83a0)_

### Minor Changes

- Run a support pipeline directly with `sutura <pipeline> <arguments>`. The `support` executable, two-word commands and version 1 JSON identifiers remain available.
- Add or remove a pipeline by changing its folder and rebuilding. The terminal catalog, command help and generated documentation use the same definitions.

### Patch Changes

- Clear obsolete compiled pipelines during builds and keep colocated tests out of the npm package.

## 0.1.0

_2026-12-16 · [Initial implementation](https://github.com/vchristovam/sutura-cli/commit/1984c717049dd014538e43ba395da80eb992f6e7)_

### Minor Changes

- Introduced an interactive support catalog and read-only JSON diagnostics for simulated cases.
- Added a missing settlement account example with four reusable operations, explicit confirmation, destination verification and recovery for uncertain requests.
