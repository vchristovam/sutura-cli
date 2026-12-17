import errno
import json
import os
import pty
import re
import select
import signal
import subprocess
import sys
import termios
import time


def run(args, interactions, expected, code):
    pid, fd = pty.fork()
    if pid == 0:
        termios.tcsetwinsize(0, (24, 80))
        if not args:
            # Ink buffers dynamic frames until exit in CI. This child has a real PTY.
            os.environ.pop("CI", None)
            os.environ.pop("CONTINUOUS_INTEGRATION", None)
            os.environ["TERM"] = "xterm-256color"
        os.execvp(sys.argv[1], [*sys.argv[1:], *args])
    output = b""
    frame = b""
    start = 0
    deadline = time.monotonic() + 15
    pending = list(interactions)
    try:
        while True:
            timeout = max(0, deadline - time.monotonic())
            if not select.select([fd], [], [], timeout)[0]:
                raise TimeoutError((args, pending[:1], frame.decode(errors='replace')[-1400:]))
            try:
                chunk = os.read(fd, 16384)
            except OSError as exc:
                if exc.errno == errno.EIO:
                    break
                raise
            if not chunk:
                break
            output += chunk
            frame = re.sub(rb"\x1b\[[0-9;?]*[a-zA-Z]", b"", output[start:])
            if not args and output.rfind(b"\x1b[?2026h") > output.rfind(b"\x1b[?2026l"):
                continue
            if pending and pending[0][0].encode() in frame:
                start = len(output)
                os.write(fd, pending.pop(0)[1])
    except Exception:
        os.kill(pid, signal.SIGKILL)
        raise
    finally:
        os.close(fd)
        status = os.waitpid(pid, 0)[1]
    assert os.waitstatus_to_exitcode(status) == code, (args, status, output[-900:])
    assert not pending, pending
    for token in expected:
        assert token.encode() in output, (token, output[-900:])
    assert b"00DEMO00A00100" not in output and b"AC-42" not in output
    if args:
        assert output.count(b"Confirm all changes?") == 1
        assert b"\x1b[?1049" not in output
    else:
        enter = b"\x1b[?1049h"
        leave = b"\x1b[?1049l"
        assert output.count(enter) == output.count(leave) == 1
        assert output.index(enter) < output.index(b"Catalog") < output.index(leave)
        assert b"\x1b[3J" not in output
        assert b"\x1b[?25h" in output[output.rfind(b"\x1b[?25l"):]
    print("PASS", args[0] if args else "TUI", code, *expected)


entries = json.loads(subprocess.check_output([*sys.argv[1:], "catalog", "--json"]))["data"]["entries"]
run([], [("Enter Open", b"\x03")], ["Catalog"], 0)
workflows = [entry for entry in entries if entry["kind"] == "workflow"]
domains = dict.fromkeys(entry["domain"] for entry in workflows)
ordered = [entry for domain in domains for entry in workflows if entry["domain"] == domain]


def choose_workflow(name):
    steps = []
    for entry in ordered:
        selected = "› " + entry["title"]
        if entry["name"] == name:
            return [*steps, (selected, b"\r")]
        steps.append((selected, b"\x1b[B"))
    return []


status = choose_workflow("order-status")
if status:
    run([], [
        *status,
        ("Run checks", b"\x1b[B"),
        ("› status", b"\r"),
        ("Enter Select", b"\x1b[B"),
        ("› ○ Cancelled", b"\r"),
        ("Run checks", b"\r"),
        ("› ● Cancelled", b"\x1b[B"),
        ("› ○ Rejected", b"\x1b"),
        ("Run checks", b"\r"),
        ("› ● Cancelled", b"\r"),
        ("Run checks", b"\x1b[B"),
        ("› urgent", b"\r"),
        ("Enter Select", b"\x1b[A"),
        ("› ○ Yes", b"\r"),
        ("Run checks", b"\x1b[B"),
        ("› evidence", b"\r"),
        ("Space Toggle", b" "),
        ("[x] Desk instruction", b"\x1b[B"),
        ("› [ ] Venue report", b" "),
        ("2 selected", b"\r"),
        ("Run checks", b"r"),
        ("STATUS_REQUEST_DRAFTED", b"q"),
    ], ["STATUS_REQUEST_DRAFTED", "Urgent review", "Cancelled", "Venue report"], 0)

choose = choose_workflow("missing-account")
if not choose:
    run([], [("Enter Open", b"q")], ["Operations"], 0)
    sys.exit(0)

for fixture, answer, status, code in [
    ("both-missing", b"y\r", "applied", 0),
    ("both-missing", b"\r", "cancelled", 7),
    ("arrived-during-review", b"y\r", "no_change", 0),
    ("second-write-timeout", b"y\r", "partial", 5),
    ("first-write-timeout", b"y\r", "unknown", 6),
]:
    run(["settlement", "missing-account", "--fixture", fixture, "--apply"],
        [("Confirm all changes?", answer)], [status], code)

for answer, status, code in [(b"y\r", "CHANGES_VERIFIED", 0), (b"\r", "cancelled", 7)]:
    run(["missing-account", "AC-42", "00DEMO00A00100", "--apply"],
        [("Confirm all changes?", answer)], [status], code)

for command, fixture in [("counterparty create", "both-missing"), ("account register", "account-missing")]:
    run([*command.split(), "--fixture", fixture, "--apply"],
        [("Confirm all changes?", b"yes\r")], ["applied", "DEMO-OP-01"], 0)

steps = list(choose)
for name in ["ready", "wrong-owner", "inactive", "not-selectable", "pending-delivery", "account-missing"]:
    steps.append(("‹ " + name + " ›", b"\x1b[C"))
steps.extend([("‹ both-missing ›", b"r"), ("Y Confirm all", b"y"), ("CHANGES_VERIFIED", b"n"),
              *choose, ("Run checks", b"r"), ("ACCOUNT_AVAILABLE", b"q")])
run([], steps, ["BOTH_RECORDS_ABSENT", "DEMO-OP-02", "CHANGES_VERIFIED", "ACCOUNT_AVAILABLE"], 0)
