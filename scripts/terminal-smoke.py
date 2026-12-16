import errno
import os
import pty
import re
import select
import signal
import sys
import termios
import time


def run(args, interactions, expected, code):
    pid, fd = pty.fork()
    if pid == 0:
        termios.tcsetwinsize(0, (24, 80))
        os.execvp(sys.argv[1], [*sys.argv[1:], *args])
    output = b""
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
    print("PASS", " ".join(args) or "two TUI cases", code, *expected)


for fixture, answer, status, code in [
    ("both-missing", b"y\r", "applied", 0),
    ("both-missing", b"\r", "cancelled", 7),
    ("arrived-during-review", b"y\r", "no_change", 0),
    ("second-write-timeout", b"y\r", "partial", 5),
    ("first-write-timeout", b"y\r", "unknown", 6),
]:
    run(["settlement", "missing-account", "--fixture", fixture, "--apply"],
        [("Confirm all changes?", answer)], [status], code)

for command, fixture in [("counterparty create", "both-missing"), ("account register", "account-missing")]:
    run([*command.split(), "--fixture", fixture, "--apply"],
        [("Confirm all changes?", b"yes\r")], ["applied", "DEMO-OP-01"], 0)

steps = [("Enter Open", b"\r")]
for name in ["ready", "wrong-owner", "inactive", "not-selectable", "pending-delivery", "account-missing"]:
    steps.append(("‹ " + name + " ›", b"\x1b[C"))
steps.extend([("‹ both-missing ›", b"r"), ("Y Confirm all", b"y"), ("CHANGES_VERIFIED", b"n"),
              ("Enter Open", b"\r"), ("Run checks", b"r"), ("ACCOUNT_AVAILABLE", b"q")])
run([], steps, ["BOTH_RECORDS_ABSENT", "DEMO-OP-02", "CHANGES_VERIFIED", "ACCOUNT_AVAILABLE"], 0)
