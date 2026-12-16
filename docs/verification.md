# Release 0.1 verification

Run `npm ci` and `npm run check` from a clean checkout with Node 24. The suite has 11 case tests, 18 CLI tests and 29 keyboard tests. The [scenario table](commands.md#settlement-previews) lists every preview. JSON comparisons ignore unique run IDs and observation times.

| Check | Linux result | Evidence |
| --- | --- | --- |
| A1 | Pass | All 14 scenarios run in CLI subprocesses and Ink. Fixed-clock case tests compare proposals, call effects and initial snapshots. |
| A2 | Pass | Both interfaces complete both-missing with one approval. Case and Ink assertions check write, prerequisite read, second write and final destination checks in order. |
| A3 | Pass | Cancellation, target edits, plan tampering, a changed action list and arrival during review prevent stale execution. |
| A4 | Pass | Four operations run independently. Service checks reject denied writes and missing prerequisites. |
| A5 | Pass | Keyboard tests reopen evidence, enter a desk, count reads, recheck delivery and start a clean case. |
| A6 | Pass | Expiry pauses execution. Signing in as demo-backup requires another review. |
| A7 | Pass | Both timeout scenarios preserve references and effect counts when the case is rechecked. |
| A8 | Pass | Subprocesses cover exits 0 through 4 and invalid input. The POSIX terminal check covers interactive exits 0, 5, 6 and 7. |
| A9 | Pass | Injected read and routine exceptions, malformed input and an invalid desk stay out of the recorded results and rendered output. |
| A10 | Linux only | Installed tarball checked outside the source tree. Native Windows and WSL still need the smoke run below. |
| A11 | Pass | Test-only entries exercise composition, catalog listing, generated help and UI discovery. Five public entries ship. |

## Packaged smoke run

From the checkout, pack and install into a new empty directory outside the source tree. On Linux or WSL use the following commands. Python 3.11+ is needed only for the optional POSIX terminal driver.

```sh
npm pack
demo=$(mktemp -d)
npm install --prefix "$demo" ./sutura-cli-0.1.0.tgz
bin="$demo/node_modules/.bin/support"
"$bin" --version
"$bin" --help
"$bin" catalog --json
"$bin" settlement missing-account --fixture both-missing --json
python3 scripts/terminal-smoke.py "$bin"
```

On native Windows run these commands in PowerShell.

```powershell
npm pack
$demo = Join-Path $env:TEMP ([guid]::NewGuid().ToString())
npm install --prefix $demo .\sutura-cli-0.1.0.tgz
$bin = Join-Path $demo 'node_modules\.bin\support.cmd'
& $bin --version
& $bin --help
& $bin catalog --json
& $bin settlement missing-account --fixture both-missing --json
& $bin settlement missing-account --fixture both-missing --apply
& $bin
```

Expect version 0.1.0, five entries, then two proposed actions and no effects. In the interactive command, confirm once and check for two verified registrations. In the TUI open the workflow, press Right six times, R, Y and N. Open the default case, run it and check for ACCOUNT_AVAILABLE. Quit with Q and check that the shell echoes input normally. Repeat from a WSL terminal independently of the Windows run.
