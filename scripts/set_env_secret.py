#!/usr/bin/env python3
"""Atomically replace one single-quoted secret in an environment file."""

from __future__ import annotations

import os
import re
import stat
import sys
import tempfile
from pathlib import Path


def replace_secret(path: Path, key: str, value: str) -> None:
    if not re.fullmatch(r"[A-Z][A-Z0-9_]*", key):
        raise ValueError("environment key must use uppercase letters, digits and underscores")
    if not value or "\n" in value or "\r" in value or "'" in value:
        raise ValueError("secret must be a non-empty single-line value without single quotes")

    lines = path.read_text(encoding="utf-8").splitlines()
    matches = [index for index, line in enumerate(lines) if line.startswith(f"{key}=")]
    if len(matches) != 1:
        raise ValueError(f"expected exactly one {key} entry in {path.name}")
    lines[matches[0]] = f"{key}='{value}'"

    descriptor, temporary_name = tempfile.mkstemp(prefix=f".{path.name}.", dir=str(path.parent))
    temporary_path = Path(temporary_name)
    try:
        os.fchmod(descriptor, stat.S_IRUSR | stat.S_IWUSR)
        with os.fdopen(descriptor, "w", encoding="utf-8") as handle:
            handle.write("\n".join(lines) + "\n")
            handle.flush()
            os.fsync(handle.fileno())
        os.replace(temporary_path, path)
    finally:
        if temporary_path.exists():
            temporary_path.unlink()


def main() -> int:
    if len(sys.argv) != 3:
        print("usage: set_env_secret.py ENV_FILE KEY < value", file=sys.stderr)
        return 2
    path = Path(sys.argv[1])
    value = sys.stdin.read()
    try:
        replace_secret(path, sys.argv[2], value)
    except (OSError, ValueError) as exc:
        print(f"set_env_secret.py: {exc}", file=sys.stderr)
        return 1
    print(f"Updated {sys.argv[2]} in {path.name} (mode 0600).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
