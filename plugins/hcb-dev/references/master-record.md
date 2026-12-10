# The master's record — a project's coordinating state

Read by the session mastering a project, and by whatever finds, files or writes its record. It owns
the third kind of ledger: what the master holds for the **project** rather than for one epic — its
standing authorities, the epics it runs, the orders it has out beside them, and what no epic owns —
and where that record lives, how it is found and who writes it. How a ledger is shaped, written,
archived and kept is [`wave-ledger.md`](wave-ledger.md)'s, for this kind as for the other two; an
epic's own shape and its labels are [`epic-structure.md`](epic-structure.md)'s.

## Where it lives

**A project is one repository**: its record, its epics and its orders all belong to it, one record
per repository — on its tracker, or in the file below where it has none. An epic or an order of
another repository is that repository's master's; work coordinated across several repositories is a
role above their masters, which this plugin does not define — the case goes to the user. The record
is an issue carrying the `master` label, titled with the master's own title, `[master] <PROJECT>`;
its body is a few lines for people saying what it is, the record itself one comment on it carrying
`<!-- wave-ledger -->`, kind `master`, read and written only through `ledger.mjs` (`wave-ledger.md`).

**Where the project has no tracker** — no forge, or issues switched off — the record is a file of
the same shape under `$HOME/.claude/plans`, named after the repository's main checkout, so every
worktree of it finds that file and no other repository does. `ledger.mjs --local` finds it from any
of them, answers its path as `file.record`, and reads, checks and writes it as it does the comment —
the shape, the budget, `--was` — moving the journal into the `-journal.md` file beside it,
`file.journal`, once the record passes its budget. It is never written any other way. A file there
without the ledger marker is a fault the script will not write over, as is a journal file not
opening with `<!-- wave-journal-1 -->` and `<!-- wave-journal-kind: journal -->` — which those two
lines and `- archives: <!-- wave-journal-1 -->` first in the record's journal repair. Its header
names that main checkout's path, the `file.root` `--local` answers: a body naming none is refused,
and a file naming another is another project's — a fault, never written over, the user's:

```bash
# From any checkout or worktree of the project's repository.
S="<plugin root>/scripts"
node "$S/ledger.mjs" --local --check | jq -c '{read, found: .ledger.found, kind: .format.kind, digest: .ledger.digest, file, faults: (.faults | length), lint: [.lint[]?.rule]}'
```

## Finding it

One block lists every issue carrying the label, open and closed — and, as `relabelled`, any label
carrying its description under another name, a GitLab group's only with no `master` left — and
reads each one's ledger on the forge and host the listing answered:

```bash
# From a checkout of the project's repository: <path> is its path on the forge —
# <owner>/<name> on GitHub, the project's full path on GitLab.
REPO="<path>"; S="<plugin root>/scripts"
A="$(node "$S/epics.mjs" --repo "$REPO" --label master --state all)"
printf '%s\n' "$A" | jq -c '{read, complete, reason, forge, host, relabelled, rows: [.epics[] | {number, state, title}]}'
FORGE="$(printf '%s' "$A" | jq -r .forge)"; HOST="$(printf '%s' "$A" | jq -r .host)"
for N in $(printf '%s' "$A" | jq -r '.epics[].number'); do
  node "$S/ledger.mjs" --issue "$N" --forge "$FORGE" --host "$HOST" --repo "$REPO" --check | jq -c --arg n "$N" \
    '{issue: $n, read, found: .ledger.found, ambiguous: .ledger.ambiguous, mine: .ledger.mine, kind: .format.kind, faults: (.faults | length), lint: [.lint[]?.rule], stray: .stray.count}'
done
```

**An issue is the record** where its ledger reads `read: true`, `kind: "master"`, `mine: true`, no
fault, and none of the `lint` rules on its shape — `marker`, `format`, `kind`, `section-missing`,
`section-unknown`, `section-twice`. **A ledger found there of `kind: "master"` with a fault or such a
rule, of no kind, or of another kind with such a rule except `format`** — the markers that tell a kind
being what broke — is **the record, damaged**: still the record, never a reason to file another, and
so is one with no ledger found and a `stray` comment, its ledger marker lost. Read whole with no
ledger, none ambiguous and none stray, an open issue titled with the master's own title is a record
filed and not yet written: write it. Any other issue the label carries — an epic's or a wave's whole ledger among
them — is the repository's own use of it.

| answer | what it means |
|---|---|
| the listing or a ledger `read: false`, or the listing's `complete` not `true` — or, with no record among the rows, `relabelled`'s `read` or `complete` not `true` | unread — never "no record": nothing is filed, and nothing listed is taken for the record, until a whole answer stands |
| one open record, and no case of the rows below standing | the project's record |
| no record among the rows, and `relabelled` naming a label | `master` renamed, the record gone out of the listing with it: nothing is filed, and the case goes to the user, naming that label and proposing `master` back |
| no record among the rows, and none renamed | the project has none yet: file it — below. A label renamed whose description is not the plugin's — re-described, or the repository's own from the start — goes unseen here |
| more than one open record, a ledger `ambiguous`, one of `kind: "master"` that is not `mine`, or a damaged record | **no** coordinate: nothing there is read as the project's state, nothing is filed beside it, and the case goes to the user |
| a closed record and no open one | the user closed it: reopening it is theirs to decide, and nothing is filed over it |

**Where the project has no tracker**, the `--local` read above is the finding: `found`,
`kind: "master"`, no fault and no shape rule is the record; `read: true` with nothing found, a record
not opened yet, written like a filed one's below; a fault, or a shape rule on one found, the user's. Without `--label` and `--state`
the listing gives the repository's open epics, whoever opened them: what `epics` is checked against.

## The label

| label | colour | description | on |
|---|---|---|---|
| `master` | `4b5563` | The master's record of this repository: the project's coordinating state | the one issue the record hangs on |

Like `epic` and `wave`, it is not a classification role — **unless the repository's own set already
gives the name a role**: then it is read as the set reads it, and applying it is a classification
edit like any other, which goes to the user. It is read and created the way `epic-structure.md`
gives under "The labels" — the name read first, created only where the read answers it absent.
**The role assignment authorizes it** where the set gives the name no role: the master creates the
label where the repository lacks it, files the record's issue where the finding above answered that
the project has none, and puts `master` on that one issue — nothing wider. The issue is filed
**carrying the label**, in the call that files it, so none of the master's stands unlabelled:

```bash
# Into the repository and host the listing above read, never the CLI's default one.
REPO="<path>"; HOST="<the listing's host>"; TITLE="[master] <PROJECT>"; BODY="<a file with the body's few lines>"
# GitHub
gh issue create --repo "$HOST/$REPO" --title "$TITLE" --body-file "$BODY" --label master
# GitLab
glab issue create --repo "https://$HOST/$REPO" --title "$TITLE" --description "$(cat "$BODY")" --label master
```

Then its ledger: the body composed with every section below, read with `--check`, written with
`--write`, which refuses an issue without the label (`labelled: false`, as `--check` says too);
without a tracker, both take `--local`. Renaming or deleting the label, and closing the record, stay
the user's.

## What it holds

What the master still acts on at the level of the project. A line that belongs to one epic goes to
that epic's ledger; the record keeps what no epic owns, and links each epic rather than copying it.
**Every section stands from the first write**, `- none` under one with nothing in it: `epics` and
`orders` tell the record from an epic's ledger, and a body carrying neither is read as one. In order:

1. **header** — the master's title, rewritten whenever it changes, with the host's id of its session
   beside it as a hint only — nothing is ever addressed by it; the plugin version this role last
   reconciled against; **one line per base the project's work lands on**, giving the commit the
   master has taken landings up to (`<remote>/<branch>@<sha>`); the project's standing authorities —
   merging, launching, filing issues, shadow approval — each with whose word set it and when; the
   launch defaults as settled — how sessions go out, any model, effort or profile the user named,
   whether accepted sessions are archived; and when last updated.
2. **epics** — one line per open epic the master runs: the epic's issue, its title, the link to its
   ledger, its base (`<remote>/<branch>`) and its completion mode — `request`, or `local` with its
   parent branch — the wave running, and any authority the epic narrows. A line leaves when its epic
   closes, a journal line saying so.
3. **orders** — one row per standalone order the master has out, beside every epic: a row of
   exactly the shape of a wave's batch row (`wave-ledger.md`, "What they hold"), the order's tag
   ([`order-anatomy.md`](order-anatomy.md)) in the id's place, so a return is matched and accepted
   per [`order-return.md`](order-return.md) as a batch's is. It runs through the same states and
   ends in the same three; a row that ended leaves, a journal line naming how.
4. **decisions** — every project-level fork settled or deferred, in the epic's form: the question,
   the answer or `deferred`, who and when, and the link to where the case is written.
5. **constraints** — what no epic, batch or order may violate, in the epic's form: the rule, what
   lifts it, the link to how it came to be known.
6. **expectations** — what the user owes the project, in the epic's form.
7. **journal**, as every ledger keeps it.

**Authorities are the project's.** The header holds them; an epic's line or an order's row may
narrow one for its own work, saying so there — neither ever widens one.

## Discipline

- **Write on every project-level event** — an epic taken up or closed, an order sent out, accepted
  or ended, an authority given or narrowed, a landing taken up to — before the conversation moves on.
- **Read it first after any restart or compaction**, then each epic its `epics` section lists, then
  their open waves (`wave-ledger.md`) — before the live registry is even listed.
- **One master per project.** A record whose header names another master's title is that master's,
  never taken over: the case goes to the user.
