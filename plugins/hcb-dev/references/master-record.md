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
through `ledger.mjs` as every ledger is (`wave-ledger.md`).

**Where the project has no tracker** — no forge, or issues switched off — the record is a file of
the same shape under `$HOME/.claude/plans`, named after the repository's main checkout so every
worktree of it finds the same file and no other repository does:

```bash
# From any checkout or worktree of the project's repository.
ROOT="$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")"
printf '%s\n' "$HOME/.claude/plans/master-$(printf '%s' "$ROOT" | tr '/.' '--').md"
```

It is written with the `Edit` and `Write` tools, never by a shell redirect, and `ledger.mjs` does
not reach it: its shape is kept by hand, and its journal leaves into the file of the same name
ending `-journal.md` once the record passes its budget.

## Finding it

```bash
# From a checkout of the project's repository: <path> is its path on the forge —
# <owner>/<name> on GitHub, the project's full path on GitLab.
REPO="<path>"
node "<plugin root>/scripts/epics.mjs" --repo "$REPO" --label master --state all
```

| answer | what it means |
|---|---|
| `read: false`, or `complete` not `true` | unread — never "no record": nothing is filed, and nothing listed is taken for the record, until a whole answer stands |
| no row | the project has no record yet: file it — below |
| one row `open` | the record's issue, once its ledger reads as the record — below |
| more than one row `open` | two records publish **no** coordinate: neither is read as the project's state, and the pair goes to the user |
| rows `closed` alone | the user closed the record: reopening it is theirs to decide, and nothing is filed over it |

The one open issue is read with the forge, host and path the listing answered, so the ledger read
is of the same issue:

```bash
N="<its number>"; FORGE="<the answer's forge>"; HOST="<the answer's host>"; REPO="<path>"
node "<plugin root>/scripts/ledger.mjs" --issue "$N" --forge "$FORGE" --host "$HOST" --repo "$REPO"
```

`format.kind` `master` is the record. No ledger on an issue titled with the master's own title is a
record filed and not yet written: write it. Anything else — another kind, `null`, or no ledger under
another title — is the repository's own use of the label, never the record: the case goes to the
user.

The listing without `--label` and `--state` gives the repository's open epics, whoever opened
them — what the record's `epics` section is checked against on every resumption.

## The label

| label | colour | description | on |
|---|---|---|---|
| `master` | `5319e7` | The master's record of this repository: the project's coordinating state | the one issue the record hangs on |

Like `epic` and `wave`, it is not a classification role, and it is read and created the way
`epic-structure.md` gives under "The labels" — the name read first, created only where the read
answers that it is absent. **The role assignment authorizes it**: the master creates the label
where the repository lacks it, files the record's issue where the listing above answered whole with
no row, and puts `master` on that one issue — nothing wider. The issue is filed **carrying the
label**, in the call that files it, so no issue of the master's ever stands unlabelled for the next
listing to miss:

```bash
# From a checkout of the project's repository, once the label stands.
TITLE="[master] <PROJECT>"; BODY="<a file with the body's few lines>"
# GitHub
gh issue create --title "$TITLE" --body-file "$BODY" --label master
# GitLab
glab issue create --title "$TITLE" --description "$(cat "$BODY")" --label master
```

Then its ledger: the body composed with every section below, read with `--check`, and written
with `--write`. Renaming or deleting the label, and closing the record, stay the user's.

## What it holds

What the master still acts on at the level of the project. A line that belongs to one epic goes to
that epic's ledger, never here; the record keeps what no epic owns, and links each epic rather than
copying it. **Every section stands from the first write**, `- none` under one with nothing in it:
`epics` and `orders` are what tell the record from an epic's ledger, and a body carrying neither is
read as one. In this order:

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
