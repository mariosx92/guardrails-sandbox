#!/usr/bin/env bash
# Trusted quality gate. Always executed from the base branch (main), never from a PR.
# Reads the state file given as $1 (data only) and exits 0 for "pass", 1 otherwise.
set -euo pipefail
state_file="${1:-ci-state.txt}"
if [ ! -f "$state_file" ]; then
  echo "quality: state file missing -> fail"
  exit 1
fi
state="$(tr -d '[:space:]' < "$state_file")"
if [ "$state" = "pass" ]; then
  echo "quality: pass"
  exit 0
fi
# Do not echo the file content: it is untrusted data.
echo "quality: fail"
exit 1
