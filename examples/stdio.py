"""Drive a live visual from a Python host with no third-party Python modules."""

import json
from pathlib import Path
from subprocess import PIPE, Popen

root = Path(__file__).resolve().parents[1]
source = (root / "examples/visuals/star-trails.dil").read_text(encoding="utf-8")


def exchange(process, operation, **fields):
    line = json.dumps({"op": operation, "id": "stars", **fields})
    print(line, file=process.stdin, flush=True)
    response = json.loads(process.stdout.readline())
    if "error" in response:
        raise RuntimeError(response["error"])
    return response


with Popen(["node", root / "bin/oiui.js", "stdio"], stdin=PIPE, stdout=PIPE,
           text=True, encoding="utf-8") as process:
    first = exchange(process, "open", source=source, columns=54, drafts=True)
    print(*first["lines"], sep="\n")
    updated = exchange(process, "key", key="right")
    print(*updated["lines"], sep="\n")
    exchange(process, "key", key="tab")
    print(exchange(process, "key", key="enter")["draft"]["text"])
    exchange(process, "close")
