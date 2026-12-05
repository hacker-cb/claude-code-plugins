#!/usr/bin/env bash
# One ledger.mjs run over a record kept as a file; see suite.conf.
set -u
root=$(cd "$(dirname "$0")/../../.." && pwd)
work=$(mktemp -d); trap 'rm -rf "$work"' EXIT
# --local finds the record under $HOME: never the real one.
export HOME="$work/home"; mkdir -p "$HOME"
dir="$work/files"; mkdir -p "$dir"
[ -n "${SEED:-}" ] && cp -R "$root/tests/suites/ledger-local/seeds/$SEED/." "$dir/"
args=()
for a in "$@"; do case "$a" in @/*) args+=("$dir/${a#@/}") ;; *) args+=("$a") ;; esac; done
out=$(node "$root/plugins/hcb-dev/scripts/ledger.mjs" ${args[@]+"${args[@]}"}); rc=$?
printf '%s\n' "$out"
# The path master-record.md's own shell block gives, from where the run stood.
case " $* " in *" --local "*)
  main="$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")"
  want="$HOME/.claude/plans/master-$(basename "$main")-$(printf '%s' "$main" | git hash-object --stdin | cut -c1-12).md"
  got=$(printf '%s' "$out" | jq -r '.file.record // empty')
  [ "$got" = "$want" ] && echo "== the documented path" || echo "== not the documented path: $want"
  dir="$HOME/.claude/plans" ;;
esac
echo "== files"
for f in "$dir"/*; do [ -f "$f" ] && { echo "-- ${f##*/}"; cat "$f"; echo; }; done
exit "$rc"
