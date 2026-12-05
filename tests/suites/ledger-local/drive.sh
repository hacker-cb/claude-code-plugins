#!/usr/bin/env bash
# One ledger.mjs run over a record kept as a file; see suite.conf.
set -u
root=$(cd "$(dirname "$0")/../../.." && pwd)
work=$(mktemp -d) || exit 1
trap 'rm -rf "$work"' EXIT
# --local finds the record under $HOME: never the real one.
export HOME="$work/home"; mkdir -p "$HOME"
dir="$work/files"; mkdir -p "$dir"
[ -n "${SEED:-}" ] && cp -R "$root/tests/suites/ledger-local/seeds/$SEED/." "$dir/"
# A bare repository standing beside the files, for --repo-dir @/x.git.
[ -n "${BARE:-}" ] && git init -q --bare "$dir/x.git"
# A link to nothing, for a record path whose target does not answer.
[ -n "${DANGLING:-}" ] && ln -s missing.md "$dir/record.md"
args=()
for a in "$@"; do case "$a" in @/*) args+=("$dir/${a#@/}") ;; *) args+=("$a") ;; esac; done
out=$(node "$root/plugins/hcb-dev/scripts/ledger.mjs" ${args[@]+"${args[@]}"}); rc=$?
printf '%s\n' "$out"
# The path git itself gives for the repository the run stood in: its main checkout, the directory
# holding the common `.git`.
case " $* " in *" --local "*)
  common="$(git rev-parse --path-format=absolute --git-common-dir)"
  main="$(dirname "$common")"
  want="$HOME/.claude/plans/master-$(basename "$main")-$(printf '%s' "$main" | git hash-object --stdin | cut -c1-12).md"
  got=$(printf '%s' "$out" | jq -r '.file.record // empty')
  [ "$got" = "$want" ] && echo "== the main checkout's path" || echo "== not the main checkout's path: $want"
  dir="$HOME/.claude/plans" ;;
esac
echo "== files"
for f in "$dir"/*; do
  [ -f "$f" ] || continue
  echo "-- ${f##*/} mode $(node -e 'process.stdout.write((require("fs").statSync(process.argv[1]).mode & 0o777).toString(8))' "$f")"
  cat "$f"; echo
done
exit "$rc"
