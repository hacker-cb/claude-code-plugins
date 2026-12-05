# A master's project — its record, every epic it runs, its orders

What `hcb-dev:status` reads where this session masters a project and the invocation named no epic:
the project as the master's record holds it — the record first, then every epic its `epics`
section lists with that epic's open waves, then the standalone orders in its `orders` section. The
record's shape and how it is found are
[`../../../references/master-record.md`](../../../references/master-record.md)'s; each epic is read
by the skill's own epic read, once per epic.

## The record

Found as `master-record.md` gives under "Finding it" — its listing block run as it stands, or,
where the project has no tracker, `ledger.mjs --local` from this checkout, the file it names as
`file.record` read with the `Read` tool. What the finding answered decides what prints:

| the finding answered | what prints |
|---|---|
| a listing or a ledger `read: false`, or the listing's `complete` not `true` | the record **unread**, in `## The picture`, and with it the project's epics and orders: the repository's open epics (the listing without `--label`) are read below it as what the repository has open — never as the record's list, nor its orders as none |
| one open record | the project's record, read below |
| no record among the rows | none yet. An epic whose ledger header names this session's title is a master that has not taken its record — that epic read as below, and the record printed as owed ([`../../../references/epic-migration.md`](../../../references/epic-migration.md), "A master without a record"); with no such epic, the role is not yet taken |
| more than one open record, a ledger `ambiguous`, one of `kind: "master"` not `mine`, or a damaged record | **no** coordinate: nothing is read as the project's state, the issues stand in `## The picture`, and the case leads the ask block as the user's |
| a closed record and no open one | the user closed it: printed so, and nothing in it read as standing |

The record's comment is read the way the skill reads an epic's ledger — `ledger.mjs --issue` on the
record's issue first, then that comment out of `issue-slice.mjs --deep`'s, picked by the author and
moment `ledger.mjs` gave — whole, as prose:

- **header** — the master's title, against the one this session wears: another title is printed
  first as the contradiction it is, and a record naming another master is that master's
  (`master-record.md`, "Discipline"). Then a landings line per base, each base's pin carried into
  the report's first line; the project's authorities, each with whose word set it; the launch
  defaults; the plugin version reconciled. A value written `not set` prints as not set, never as a
  default.
- **epics** and **orders** — what the next two sections read. A section the record lacks is the
  record damaged, never an empty one; `- none` under it is none.
- **expectations** — what the user owes the project, for `## Needs your word`.
- **decisions** and **constraints** — printed only beside a unit that stands on one or breaks one.

## Each epic

The repository's open epics (`master-record.md`'s listing without `--label`) are checked against the
`epics` lines first:

- **a line whose epic closed** — with its ledger's closing line, ended and waiting on the record's
  write; without it, read on as running, and the mismatch goes to the ask block;
- **an open epic no line lists** — printed beneath the epics as not the record's, never read as
  this master's, and the ask block names it.

Then, for every line in the record's order, the skill's epic read with `EPIC` set to the line's
issue — its waves, the open waves' ledgers and their batch rows, each change request the queue
names. What the line itself says prints at the head of the epic's group: its base and completion
mode, the wave running, and any authority it narrows. A line marked as given to its epic before the
record stands for that epic as written, and a launch it carries is the epic's. An epic whose ledger
did not answer heads its group as unread and holds no rows — never "no batches".

## The orders

Each row of the `orders` section is a batch row in shape, the order's tag in the id's place
(`master-record.md`, item 3), and is read as the skill reads a batch's: its state, its ask and
deliverable in its own words, its session; its change request as the skill reads one; and its
return at the coordinate the row names. A return written there and a return accepted are two
states, and a row that ended has left the section — the record's journal says how.

## The sessions

This session's children where its host lists them
([`../../../references/host.md`](../../../references/host.md)), the live registry for the rest —
presence, never absence. Each is placed by its title: `<epic>/<id>` under that epic's group, the
session an `orders` row names under the orders, any other beneath everything as a child no row
accounts for. A row still engaged that neither shows, or shows stopped or with its folder gone,
stands in `## The picture`
([`../../../references/batch-launch.md`](../../../references/batch-launch.md)).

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
