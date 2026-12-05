# The master's record — a project's coordinating state

Read by the session mastering a project, and by whatever finds, files or writes the record that
session keeps. It owns the third kind of ledger: what the master holds for the **project** rather
than for one epic — its standing authorities, the epics it runs, the orders it has out beside them,
and what no epic owns — and where that record lives, how it is found and who writes it. How a
ledger is shaped, written, archived and kept is [`wave-ledger.md`](wave-ledger.md)'s, for this kind
as for the other two; an epic's own shape and its labels are
[`epic-structure.md`](epic-structure.md)'s.

## Where it lives

**One per repository**: an issue carrying the `master` label, titled with the master's own title —
`[master] <PROJECT>` — its body a few lines for people saying what the record is. The record itself
is one comment on that issue carrying `<!-- wave-ledger -->`, kind `master`, read and written only
through `ledger.mjs` as every ledger is (`wave-ledger.md`). A project whose work spans several
repositories keeps the record in the one its master stands in.

**Where the project has no tracker** — no forge, or issues switched off — the record is a file of
the same shape, `$HOME/.claude/plans/<repository>-master.md`, `<repository>` the checkout's
directory name. It is written with the `Edit` and `Write` tools, never by a shell redirect, and
`ledger.mjs` does not reach it: its shape is kept by hand, and its journal leaves into
`$HOME/.claude/plans/<repository>-master-journal.md` once the file passes the record's budget.

## Finding it

```bash
# From a checkout of the project's repository: <path> is its path on the forge —
# <owner>/<name> on GitHub, the project's full path on GitLab.
REPO="<path>"
node "<plugin root>/scripts/epics.mjs" --repo "$REPO" --label master
```

| answer | what it means |
|---|---|
| `read: true`, `count: 1` | `epics[0]` is the record's issue: read the record with `ledger.mjs --issue <its number>` |
| `read: true`, `count: 0`, `complete: true` | the project has no record yet: file it — below |
| `count` above `1` | two records publish **no** coordinate: neither is read as the project's state, and the pair goes to the user |
| `read: false`, or `complete` not `true` | unread — never "no record": nothing is filed until a whole answer says there is none |

The same call without `--label` lists the repository's open epics, whoever opened them — what the
record's `epics` section is checked against on every resumption.

## The label

| label | colour | description | on |
|---|---|---|---|
| `master` | `5319e7` | The master's record of this repository: the project's coordinating state | the one issue the record hangs on |

Like `epic` and `wave`, it is not a classification role, and it is created and applied the way
`epic-structure.md` gives under "The labels" — the name read first, created only where the read
answers that it is absent, then applied. **The role assignment authorizes it**: the master creates
the label where the repository lacks it, files the record's issue where the listing above answered
whole with none, and applies `master` to that one issue — nothing wider. Renaming or deleting the
label, and closing the record, stay the user's.

## What it holds

What the master still acts on at the level of the project. A line that belongs to one epic goes to
that epic's ledger, never here; the record keeps what no epic owns, and links each epic rather than
copying it. In this order:

1. **header** — the master's title, rewritten whenever it changes, with the host's id of its session
   beside it as a hint only — nothing is ever addressed by it; the plugin version this role last
   reconciled against; **one line per base the project's work lands on**, giving the commit the
   master has taken landings up to (`<remote>/<branch>@<sha>`); the project's standing
   authorities — merging, launching, filing issues, shadow approval — each with whose word set it
   and when; the launch defaults as they were settled — the way sessions go out, any model, effort
   or profile the user named, and whether accepted sessions are archived; and when last updated.
2. **epics** — one line per open epic the master runs: the epic's issue, its title, the link to its
   ledger, the wave running, and any authority the epic narrows. A line leaves when its epic
   closes, a journal line saying so.
3. **orders** — one row per standalone order the master has out, beside every epic: a row of
   exactly the shape of a wave's batch row (`wave-ledger.md`, "What they hold"), the order's coined
   tag ([`order-anatomy.md`](order-anatomy.md)) in the id's place, so a return is matched and
   accepted per [`order-return.md`](order-return.md) as a batch's is. It runs through the same
   states and ends in the same three; a row that ended leaves, a journal line naming how.
4. **decisions** — every project-level fork settled or deferred, in the epic's form: the question,
   the answer or `deferred`, who and when, and the link to where the case is written.
5. **constraints** — what no epic, batch or order may violate, in the epic's form: the rule, what
   lifts it, the link to how it came to be known.
6. **expectations** — what the user owes the project, in the epic's form.
7. **journal**, as every ledger keeps it.

**Authorities are the project's.** The header holds them; an epic's line or an order's row may
narrow one for its own work, and says so there — neither ever widens one.

## Discipline

- **Write on every project-level event** — an epic taken up or closed, an order sent out, accepted
  or ended, an authority given or narrowed, a landing taken up to — before the conversation moves on.
- **Read it first after any restart or compaction**, then each epic its `epics` section lists, then
  their open waves (`wave-ledger.md`) — before the live registry is even listed.
- **One master per project.** A record whose header names another master's title is that master's:
  it is not taken over, and the case goes to the user.
