---
name: status
description: >-
  Say where the work stands right now, re-read rather than recalled, in
  whichever role this session holds — a master's project (its record, epics
  and orders), one batch of a wave, or a standalone run and its slices — and,
  for any session handed an epic number, that epic's state read from its
  ledger; with none named, which epics are open. Use when the user asks where things stand ("где мы", "что
  сейчас происходит", "на чём стоим", "какой статус", "статус эпика #N", "какие
  эпики открыты", "where do we stand", "what's the status"),
  and for what a run prints once it has recovered from a restart, where its
  own role routes that here. Read-only: it writes no ledger, no tracker and no message to
  another session, and a source it could not read it names as unread rather
  than printing it empty. Not the pass that recomputes what can start next
  (`hcb-dev:wave-refresh`); not the coordinating role itself
  (`hcb-dev:master-session`); not re-reading a plugin that moved
  (`hcb-dev:session-plugin-refresh`).
argument-hint: "[epic]"
---

# Status

Where the work stands now, read again rather than recalled. It writes nothing — no ledger, no
tracker, no message to another session — and marks nothing answered, which would be a write. The
report is [`../../references/report-format.md`](../../references/report-format.md)'s grammar, in
the occasion [`../../references/report-blocks.md`](../../references/report-blocks.md) lists for a
status. Read [`../../references/invariants.md`](../../references/invariants.md) first.
**Paths**, substituted at invocation — use verbatim: `<plugin root>` is `${CLAUDE_PLUGIN_ROOT}`.

**References** are read with the `Read` tool — never `sed`, `awk` or another shell command: they sit outside the workspace, where such a read is taken for a write and stops to ask. An output too long for one call, which Claude Code saves to a file and answers with that file's path, is read the same way, in parts by `offset` and `limit`: a shell read of it, by `grep` or `cat` too, can stop the session to ask.

## Which role, and which subject

**An epic number in the invocation fixes the subject** — that epic, read from its ledger — and
settles nothing about the role. Where this session is a batch of another epic, both readings stand,
and the report says which is its own; a master reads the epic named alone, its record found as
`references/project.md` says to tell whether its `epics` lists it — the project is the reading
asked with no number.

**The role** comes from what this session carries, each a candidate and never a verdict:

1. **The order it runs under** ([`../../references/order-anatomy.md`](../../references/order-anatomy.md)):
   a tag `<epic>/<id>` makes it a batch of that epic; a first line naming it `standalone`, dispatched
   from its master session, a master's standalone order, tagged by its title's `<tasks | nickname>`;
   another coined tag, a standalone run under an order.
2. **The title it wears**, as the host answers it — never an identifier read out of a path
   ([`../../references/session-comms.md`](../../references/session-comms.md)) — read against
   [`../../references/session-naming.md`](../../references/session-naming.md)'s shapes: the
   `[master]` marker makes it a master of a project — a number after it is the older shape, naming
   the epic a master without a record ran — and so does a title the user set without the marker,
   where the project's record names it; a batch's shape makes it a batch; the standalone shape, a
   master's standalone order where the record's `orders` row, or its journal once ended, names it.
3. **Neither, and something says this session runs its own work** — a plan-doc, a task list, a
   branch of its own: a standalone run.
4. **Nothing answers** — the role is unread, never standalone by default: say which of the three
   came back empty and what that leaves unopened, and ask for the epic number rather than taking
   one out of a path, the open epics listed (below) so the ask names them — the labelled ones
   the account opened; an epic without its label is not among them.

A master is confirmed against the project's record — its header naming this session's title
([`../../references/master-record.md`](../../references/master-record.md)) — an order against its
`orders` row carrying the tag, and a batch against its epic's ledger, a batch row naming this
session. Where the record or the ledger contradicts the candidate — a variant the host handed back,
a row naming another session — the contradiction is printed first, as what it is, and the report
stands on the reading this session can defend.
Correcting either is the master's write. A finding that answered whole with no record, or with one
filed and not yet written, leaves the candidate standing: `references/project.md` says what prints.

## What is read

### The open epics — where no epic is named and this session is no master

```bash
FORGE="<gh | glab — named with HOST where this directory is no checkout of the forge in question>"
HOST="<that forge's host>"
OWNERS=(<each owner the user named, if any>)
ARGS=(); for o in "${OWNERS[@]}"; do ARGS+=(--owner "$o"); done
node "${CLAUDE_PLUGIN_ROOT}/scripts/epics.mjs" ${FORGE:+--forge "$FORGE"} ${HOST:+--host "$HOST"} "${ARGS[@]}"
```

Read per [`../../references/epic-structure.md`](../../references/epic-structure.md); a list not
`complete` is printed as the part it is.

### The project — for a master, where no epic is named

Its record, then every epic the record lists, grouped by epic, then its standalone orders — as
[`references/project.md`](references/project.md) gives them, each epic by the block below.

### The epic — for any session handed a number, and each epic a master's record lists

```bash
EPIC="<the number the invocation named, the order's epic, or the record's line's issue>"; S="${CLAUDE_PLUGIN_ROOT}/scripts"; D="$(mktemp -d)" || exit
REPO="<owner/name, where the epic lives outside this checkout's>"
FORGE="<gh | glab, and HOST the host it lives on — both, where the epic lives outside this checkout>"
HOST="<that host>"; AT=(${REPO:+--repo "$REPO"} ${FORGE:+--forge "$FORGE"} ${HOST:+--host "$HOST"})
printf 'dump dir: %s\n' "$D"; node "$S/ledger.mjs" --issue "$EPIC" "${AT[@]}" --dump "$D/$EPIC.md"   # rm -rf the dir once read
WAVES="$(node "$S/epics.mjs" --epic "$EPIC" "${AT[@]}")"
printf '%s\n' "$WAVES" | jq -c '{read, complete, hierarchy, reason, rest, waves: [.waves[]? | {number, state, reason}]}'
LISTED=(<the waves the epic's ledger header lists, where WAVES is not complete or has no hierarchy>)
# The open waves' ledgers — every wave's where none is open — and the header's, once
for W in $({ printf '%s' "$WAVES" | jq -r '[.waves[]? | select(.state == "open")] as $o
    | (if ($o | length) > 0 then $o else [.waves[]?] end)[] | .number'; printf '%s\n' "${LISTED[@]}"; } | sort -un); do
  node "$S/ledger.mjs" --issue "$W" "${AT[@]}" --dump "$D/$W.md"
done
DEEP="<the issues of ONE repository: the epic, the waves read above, the issues its batch rows name, a return's issue>"
node "$S/issue-slice.mjs" --deep "$DEEP" "${AT[@]}"
```

One repository a call: a tracking epic's batches often return in another, and a number read against
the wrong one answers with an unrelated issue rather than with nothing. A request and a return each
resolve against the repository they live in, in a call of their own where that is not the epic's.
`ledger.mjs` first — whether a ledger stands, and whether its coordinate resolves to one comment —
then that comment's text from its dump — never a comment picked out of `--deep`'s — read with the
`Read` tool, whole, as prose ([`../../references/wave-ledger.md`](../../references/wave-ledger.md)):
from the epic's, its waves and the expectations the user owes — and a launch line only where an
older header still carries one; the launch defaults are the record's; from each wave's read, its
batch rows, the merge queue and the gates. A master reads the epic's launched batches through its host too, where a
batch row records the launch — its children titled `<epic>/<id>`, and a batch that listing does not hold, found by its worktree
([`../../references/batch-launch.md`](../../references/batch-launch.md)): a batch still engaged
that the tree does not show, or shows stopped or with its folder gone, stands in `## The picture`. Which waves an epic has —
`LISTED` filled from the header and the block run again where the answer is not `complete` or has no
hierarchy — and its progress across them and the work no wave took, are
[`../../references/wave-issue.md`](../../references/wave-issue.md)'s. Each issue a batch row names prints its status beside the row
([`../../references/status-lifecycle.md`](../../references/status-lifecycle.md)). Each change request the queue names
is read as below. The live registry says which batch sessions answer now — presence, never absence.

### This batch, or a master's standalone order

The same reads, the epic and the wave being the order's; from the epic's ledger the standing
constraints and the decisions, from the wave's this batch's row and the expectations naming it. A
standalone order has neither: the record its order names — found per `master-record.md` where the
order is not in hand, `mine` not asked of it — dumped and read whole by `references/project.md`'s
block, its title the master's and not this session's; from it the `orders` row carrying the tag, or
once ended the journal line naming it, the expectations naming it, and the constraints; and with
`issue-slice.mjs --deep`, the answers the master wrote it as comments naming the tag, on the
order's issue, else on the record's — without a tracker, in its messages, and in the record's
`file.journal` once archived. Then its own change request, as below; its branch against the order's
base pin; and the coordinate the order names for its return — for a standalone order the order's
issue, else the record's, else that message and that file — the comment there opening
with its `wave-return` marker, or, from an order written before that marker, the one carrying its
tag, either written by this session's own account, a marker being anyone's to write — read in the
call above; a return written there and a return accepted are two states.

### This run

Its plan-doc, its task list and the tree, as [`references/run.md`](references/run.md) gives them.

### A change request, in any role

```bash
PR="<n>"; REPO="<owner/name, where the request is not this checkout's>"; HOST="<the host it lives on>"
# GitHub — its state and outstanding blockers, then the checks against the gates its base requires
export GH_HOST="$HOST"   # neither script takes --host, and their `gh api` calls go to GH_HOST
node "${CLAUDE_PLUGIN_ROOT}/scripts/pr-state.mjs" --pr "$PR" ${REPO:+--repo "$REPO"}
node "${CLAUDE_PLUGIN_ROOT}/scripts/commit-checks.mjs" --pr "$PR" ${REPO:+--repo "$REPO"} \
  --sha "<head while it is open, merge once it has merged>" --require-from-gates
# GitLab — its state and the pipeline the forge names
glab mr view "$PR" --output json ${REPO:+--repo "${HOST:+https://$HOST/}$REPO"}
```

Where no script takes a verdict for the forge, what the forge said is printed as it said it, the
report says the verdict was not taken here, and the readings no script covers there — the
unresolved threads, the base's required checks — stand in `## The picture` as unread. On a merged
request a gate that runs only on requests never reports over the landing: that is `none` among
the shapes [`../../references/slice-completion.md`](../../references/slice-completion.md) names
for `base_checks`, not a run still going. Nor is a merge commit whose verdict is `covered`: its
rows still running are printed as not waited for.

## What the report prints

- **The first line** — the circle of the worst state read, what it covers (the project, the epic,
  the batch, the order or the run, and the pin or moment it was read at), and what waits on the user.
- **`## The picture`**, where something did not answer or a fault stands — a bullet per source: what it was,
  what it would have settled, and what therefore stands on the record alone.
- **`## Where it stands`** — the catalogue's rows for a status; for a project, grouped by epic and
  then its orders (`references/project.md`).
- **`## Needs your word`** — what the user owes, printed from the record as it stands: the
  master's record's and the ledgers' expectations for a project, the ledger's for an epic or a
  batch, the record's naming its tag for an order, the open gates for a run. This reading answers
  none and opens none; an ask it found that the record does not carry says so.

## When the ledger does not answer as a ledger

| `ledger.mjs` says | what prints |
|---|---|
| `read: false` | no batch row: `## The picture` says the rows are unread, and the rest stands on what else answered — never "no batches" |
| `ledger.ambiguous` | the first row that matches wins, and this one outranks the next: nothing is drawn from the ledger, the ids its `faults[]` carries stand in `## The picture`, and the repair — the master's write, on the user's word — leads the ask block |
| `ledger.found: false`, the read answered, nothing ambiguous | no ledger on that issue, with its number: for an epic the record lists, a line pointing at nothing — the record's to correct; for one a master was asked about that its record does not list, another master's epic or one not yet opened; for the record itself, `references/project.md`'s table; for a batch, the order's epic carrying none |
| `faults[]` | a bullet each in `## The picture`, which stands for them even where every source answered; one that holds the next write rides the ask block. In a batch or an order the ledger is the master's, so a fault saying the comment is not this session's is the normal case and not one |

## Reference files

- [`../../references/invariants.md`](../../references/invariants.md) — once, before the first read.
- [`../../references/report-format.md`](../../references/report-format.md), [`../../references/report-blocks.md`](../../references/report-blocks.md)
- [`references/project.md`](references/project.md) — for a master, where no epic is named.
- [`references/run.md`](references/run.md) — for a standalone run.
- [`../../references/master-record.md`](../../references/master-record.md)
- [`../../references/wave-ledger.md`](../../references/wave-ledger.md)
- [`../../references/session-naming.md`](../../references/session-naming.md), [`../../references/session-comms.md`](../../references/session-comms.md)
- [`../../references/order-anatomy.md`](../../references/order-anatomy.md)
- [`../../references/forge-behaviour.md`](../../references/forge-behaviour.md) — before acting on
  what a listing, a check or a merge setting the forge reports.
