# A master's project — its record, every epic it runs, its orders

What `hcb-dev:status` reads where this session masters a project and the invocation named no epic:
the project as the master's record holds it — the record first, then every epic its `epics`
section lists with that epic's open waves, then the standalone orders in its `orders` section. The
record's shape and how it is found are
[`../../../references/master-record.md`](../../../references/master-record.md)'s; each epic is read
by the skill's own epic read, once per epic.

## The record

Found as `master-record.md` gives under "Finding it" — its listing block run as it stands, or,
where the project has no tracker, `ledger.mjs --local` from this checkout. That section's table
says what each answer is; here is what each prints:

| the finding answered | what prints |
|---|---|
| unread | the record **unread**, in `## The picture`, and with it the project's epics and orders — never "none" |
| the project's record | the record, read below |
| an issue titled with this master's title, its ledger read and none found | the record **filed and not yet written** — the master's next write, printed as owed, never "no record"; the epics it ran before it read as below |
| no record, and no label renamed from `master` | none yet; the epics this master ran before taking one are read as below, and the record printed as owed ([`../../../references/epic-migration.md`](../../../references/epic-migration.md), "A master without a record") — where none names this session, the role is not yet taken |
| no coordinate, or `master` renamed — the cases that table sends to the user | nothing read as the project's state: the issues stand in `## The picture`, and the case leads the ask block as the user's |
| a closed record and no open one | the user closed it: printed so, and nothing in it read as standing |

**The epics a master without a record ran** are the open epics of the repository whose ledger
header names this session's title as its master — the one an older `[master] <epic> — <topic>` or
`[master] <epic>` title names among them only where its header does too, another master's epic
being that master's. Each open epic's ledger is read for that field, on the forge, host and
repository the listing answered.

The record itself is read through `ledger.mjs` alone, on the forge, host and repository the listing
answered — `--local` in its stead without a tracker — with `--check`, its text dumped into a file of
this run's own and that file read with the `Read` tool, whole, as prose:

```bash
# The record's issue N, and FORGE, HOST, REPO as the listing in master-record.md answered them.
S="<plugin root>/scripts"; N="<the record's issue>"; FORGE="<forge>"; HOST="<host>"; REPO="<path>"
D="$(mktemp -d)" || exit; OUT="$D/record.md"; printf 'dump dir: %s\n' "$D"
A="$(node "$S/ledger.mjs" --issue "$N" --forge "$FORGE" --host "$HOST" --repo "$REPO" --check --dump "$OUT")"
printf 'exit %s\n' "$?"   # non-zero, no JSON below, or a reason, is the record unread
printf '%s\n' "$A" | jq -c '{read, found: .ledger.found, kind: .format.kind, lint, faults, reason}'
```

Once `OUT` is read — or the read failed — the directory goes: `rm -rf "<the dump dir printed>"`.

A `faults[]` entry, or a `lint[]` one on its shape — its first line, its sections — makes it the
record, damaged: the row above that sends it to the user. One on length alone is advisory. Read
whole, it gives:

- **header** — the master's title, against the one this session wears: another title is printed
  first as the contradiction it is, and a record naming another master is that master's
  (`master-record.md`, "Discipline"). Then a landings line per base, each base's pin carried into
  the report's first line; the project's authorities, each with whose word set it; the launch
  defaults; the plugin version reconciled. A value written `not set` prints as not set, never as a
  default.
- **epics** and **orders** — what the next two sections read; `- none` under one is none.
- **expectations** — what the user owes the project, for `## Needs your word`.
- **decisions** and **constraints** — printed only beside a unit that stands on one or breaks one.

## Each epic

**Without a tracker no epic opens** (the role's own procedures,
[`../../master-session/references/project-role.md`](../../master-session/references/project-role.md),
"Taking the role"): nothing is listed, and an `epics` line there names nothing to read and prints so.

Otherwise the `epics` lines are checked against the repository's open epics — `master-record.md`'s
listing without `--label` — as that procedure's "After a restart or compaction", step 2, reads them,
each mismatch printed rather than acted on: a line the listing lacks — its epic closed, or open with
its label gone, which the epic read below says — and an open epic no line lists, the second beneath
every epic's group as not the record's and named in the ask block. A listing that
is not whole leaves the check **unread**, in `## The picture`: no line is taken for a closed epic's
and no epic for an unlisted one off a part.

Then, for every line in the record's order, the skill's epic read with `EPIC` set to the line's
issue — its waves, the open waves' ledgers and their batch rows, each change request the queue
names, its launched batches among this session's children. What the line itself says prints at the
head of the epic's group: its base and completion mode, the wave running, and any authority it
narrows. A line marked as given to its epic before the record stands for that epic as written, and a
launch it carries is the epic's. An epic whose ledger did not answer heads its group as unread and
holds no rows — never "no batches".

## The orders

Each row of the `orders` section is a batch row in shape, the order's tag in the id's place
(`master-record.md`, item 3), and is read from the row itself — no epic or wave ledger stands
behind it, so never through the skill's batch read: its state, its ask and deliverable in its own
words, its session; its change request as the skill reads one; and its return at the coordinate the
row names. A return written there and a return accepted are two
states, and a row that ended has left the section — the record's journal says how.

## The sessions

The epic read placed each epic's batches; what is left of this session's children where its host
lists them ([`../../../references/host.md`](../../../references/host.md)), and of the live registry
for the rest — presence, never absence — is placed here: the session an `orders` row names under
the orders; a `<epic>/<id>` of an open epic no line lists, beside that epic; any other beneath
everything, as a child no row accounts for. A name the registry alone answers is a candidate until
its worktree is this repository's — the same title stands in another one's. An `orders` row still
engaged that neither shows, or shows stopped or with its folder gone, stands in `## The picture`
([`../../../references/batch-launch.md`](../../../references/batch-launch.md)) — save a `chipped` one
with no session, which is a start the user owes, never a session lost.

## What it prints

- **The first line** — the circle of the worst state across every group; the project, by its
  record's issue or file, with each base's landings pin and the moment it was read; what waits on
  the user.
- **`## Where it stands`** — a group per epic, in the order the record lists them, headed by the
  epic's issue and title and by what its line says; inside, its rows by wave as the skill's report
  gives them. Then the orders, a row each. Then what no line accounts for — the open epics the
  record does not list, the children no row names.
- **`## Needs your word`** — the record's expectations first, then each epic's and each open
  wave's under the epic they came from; a case above that is the user's leads it.
