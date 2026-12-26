#!/usr/bin/env bash
# Prints code=true or code=false for the CI workflow's `changes` job (task-88).
# code=false only for a pull request whose changed files are all task files and
# docs: backlog/, docs/, .agents/, .claude/ and Markdown, except the root
# README.md, which the quick-start job follows. Anything else, a push, or a
# diff that cannot be read, gives code=true, so a mistake here runs too much
# CI, never too little.
#
# Usage: changes-code.sh <event name> [file list; default: the PR's merge diff]
set -uo pipefail

event="${1:-}"
if [ "$event" != "pull_request" ]; then
  echo "code=true"
  exit 0
fi

if [ "$#" -ge 2 ]; then
  files="$2"
elif ! files=$(git diff --name-only HEAD^1 HEAD); then
  echo "Could not list the PR's files: running every job" >&2
  echo "code=true"
  exit 0
fi

code=false
[ -z "$files" ] && code=true
while IFS= read -r file; do
  [ -z "$file" ] && continue
  case "$file" in
    README.md) code=true ;;
    backlog/* | docs/* | .agents/* | .claude/* | *.md) ;;
    *) code=true ;;
  esac
done <<< "$files"

echo "Changed files:" >&2
echo "$files" >&2
echo "code=$code"
