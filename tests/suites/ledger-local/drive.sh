#!/usr/bin/env bash
# One ledger.mjs run over a record kept as a file; see suite.conf.
set -u
root=$(cd "$(dirname "$0")/../../.." && pwd)
work=$(mktemp -d) || exit 1
trap 'rm -rf "$work"' EXIT
# --local finds the record under $HOME: never the real one.
mkdir -p "$work/home"; HOME=$(cd "$work/home" && pwd -P); export HOME
dir="$work/files"; mkdir -p "$dir"
[ -n "${SEED:-}" ] && cp -R "$root/tests/suites/ledger-local/seeds/$SEED/." "$dir/"
# A bare repository standing beside the files, for --repo-dir @/x.git.
[ -n "${BARE:-}" ] && git init -q --bare "$dir/x.git"
# A link to nothing, for a record path whose target does not answer.
[ -n "${DANGLING:-}" ] && ln -s missing.md "$dir/record.md"
# The path git itself gives for the repository the run stood in: its main checkout, the directory
# holding the common `.git`. ROOTED=1 writes @/rooted.md, the master's record naming that checkout in
# its header; LOCAL_SEED=<seed> puts that seed's record.md where --local finds it.
main="$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")"
want="$HOME/.claude/plans/master-$(basename "$main")-$(printf '%s' "$main" | git hash-object --stdin | cut -c1-12).md"
[ -n "${ROOTED:-}" ] && sed "s|^- master: \[master\] App$|- master: [master] App — checkout $main|" \
  "$root/tests/suites/ledger/bodies/master-small.txt" > "$dir/rooted.md"
[ -n "${LOCAL_SEED:-}" ] && mkdir -p "$(dirname "$want")" && cp "$root/tests/suites/ledger-local/seeds/$LOCAL_SEED/record.md" "$want"
# LOCAL_EXAMPLE=closed puts there a record whose header names another checkout and shows this one's
# path inside a code block, a section marker beside it; LOCAL_EXAMPLE=open leaves that fence unclosed.
# LOCAL_SUFFIX=1 puts there a record whose header names a checkout ending in this one's path.
[ -n "${LOCAL_SUFFIX:-}" ] && mkdir -p "$(dirname "$want")" && sed "s|^- master: \[master\] App$|- master: [master] App — checkout /backup$main|" \
  "$root/tests/suites/ledger/bodies/master-small.txt" > "$want"
[ -n "${LOCAL_EXAMPLE:-}" ] && mkdir -p "$(dirname "$want")" && awk -v main="$main" -v closed="${LOCAL_EXAMPLE#open}" '
  $0 == "- master: [master] App" { print "- master: [master] App — checkout /elsewhere/app"; print "- the header reads:"; print ""
    print "  ```"; print "  <!-- wave-section: header -->"; print "  - master: [master] App — checkout " main; if (closed != "") print "  ```"; next }
  { print }' "$root/tests/suites/ledger/bodies/master-small.txt" > "$want"
args=()
for a in "$@"; do case "$a" in @/*) args+=("$dir/${a#@/}") ;; *) args+=("$a") ;; esac; done
out=$(node "$root/plugins/hcb-dev/scripts/ledger.mjs" ${args[@]+"${args[@]}"}); rc=$?
printf '%s\n' "$out"
case " $* " in *" --local "*)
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
