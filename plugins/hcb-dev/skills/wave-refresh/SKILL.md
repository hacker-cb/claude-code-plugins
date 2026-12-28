---
name: wave-refresh
description: >-
  Recompute what parallel work can safely start right now: pin the base and the
  moment the tracker was read, measure the ground the running batches hold, take
  the delta since the last reading, rule what clears it, and say how many
  batches are actually free — then hand what the user approves to the launcher.
  Use when a coordinating session is asked "что ещё можно взять параллельно",
  "что блокирует", "что делать дальше", "какая следующая волна", "освежи и
  спланируй заново", or is handed a capacity ("до N батчей"); and after a
  landing frees ground. Differential by construction — it reads a delta and the
  occupied ground, where `hcb-dev:backlog-survey` reads every issue of a slice
  from scratch; use that one where nothing records a point to diff from. Not
  the launcher (`hcb-dev:wave-dispatch`, which this hands to), and not
  re-reading a moved plugin (`hcb-dev:session-plugin-refresh`).
---

# Wave refresh

What can start right now, recomputed against the tree rather than against the plan drawn when
the wave opened. The layout it produces is [`../../references/wave-planning.md`](../../references/wave-planning.md)'s, each issue's verdict
[`../../references/issue-currency.md`](../../references/issue-currency.md)'s, what the user
approves goes out through `hcb-dev:wave-dispatch`, and the role around it is `hcb-dev:master-session`.
**Paths**, substituted at invocation — use verbatim: `<plugin root>` is `${CLAUDE_PLUGIN_ROOT}`.

**References** are read with the `Read` tool — never `sed`, `awk` or another shell command: they sit outside the workspace, where such a read is taken for a write and stops to ask. An output too long for one call, which Claude Code saves to a file and answers with that file's path, is read the same way, in parts by `offset` and `limit`: a shell read of it, by `grep` or `cat` too, can stop the session to ask.

**Differential by construction.** This pass reads a delta and the ground the running batches hold.
What it needs to exist is a recorded point to diff from — the ladder below says which. A slice with
none is surveyed rather than refreshed (`hcb-dev:backlog-survey`); say so instead of reading the
backlog whole under this skill's name.

## What the ask carries

The **capacity** — how many batches the user can start — and the **slice**:
an epic, the milestone, everything open. Where the ask names neither, the slice
is every epic the master's record lists, read together so their candidates meet
on the axes, and the capacity is what the report concludes rather than a number handed in.

## The base

Resolve and refresh it per [`../../references/base-resolution.md`](../../references/base-resolution.md)
— where the epic completes in `local` mode, the local parent holding its remote copy — and pin it
as `<remote>/<branch>@<sha>` — `<branch>@<sha>` for a local parent — beside the moment the tracker is read at:
together they are what this pass verified on, and what the next one diffs from.

**Every read of this pass goes through that ref, never through a working tree** —
the ground below, the delta, and every coordinate a verdict rests on alike.

The pin travels with the facts, not as the orders' own: `wave-dispatch` pins
again when it hangs, and where its pin is newer, the facts handed to it name
this one so the delta between them is re-verified rather than assumed.

## The ground that is occupied

Four sources, read together — each is partial, and where they disagree the disagreement is itself
a finding. Whatever the slice, the ground is every epic's and order's:

- **the batch rows of each open wave's ledger, in every epic the record lists, and the record's
  `orders` rows** ([`../../references/wave-ledger.md`](../../references/wave-ledger.md),
  [`../../references/master-record.md`](../../references/master-record.md)) — the file zone of each
  from `chipped` or `launched` until its landing is cleared against its checks, as the queue or its
  row records, or until its end where it lands nothing;
- **the live registry, and this session's children where its host knows them**
  ([`../../references/session-comms.md`](../../references/session-comms.md)) — who is running now,
  since a row outlives the session it describes; a session whose batch or order any row records is
  read through that row, a closed wave's included, and an archived one adds nothing;
- **the files every open change request touches**, read per
  [`references/delta.md`](references/delta.md) — what is actually being written, which may reach
  past the zone an order drew, and which a request no batch row claims holds just as much;
- **the issues the forge shows worked on** — status keyed `started` on any open issue of the
  repository, not the slice's alone: `issue-slice`'s wide read with no filter — one not whole leaves
  the capacity unmeasured, not free — none where the forge has no statuses ([`../../references/status-lifecycle.md`](../../references/status-lifecycle.md)).
  One no live row holds is a **landed slice's** where an open epic's ledgers record its own slice landed on the
  epic's feature branch — the landing its wave's queue records for the batch whose row names it — and none of that branch into the
  base: till then the epic holds `git diff --name-only --no-renames <base ref>...<feature ref>`, the feature ref
  refreshed and pinned as the base is — and nothing holds it where that diff does not read.

Every disagreement goes to the user — a request reaching past its zone, a row past `chipped` or
`launched` and short of `accepted` with no session, `blocked` after it included, a session with no
row, an issue worked on that neither a live row nor a landed slice holds. A `chipped` row with no
session goes to the user as `wave-ledger.md` reads it, with the chip's age; a `launched` one is
`hcb-dev:wave-dispatch`'s to check. Until one is settled the ground is read the **safer** way rather
than the wider or the narrower: a zone read two ways is occupied to the union of both, and a session
or an issue worked on whose zone no source gives holds **everything a candidate would touch**, since
an unknown zone is unbounded and not empty.

## The delta since the last reading

Two halves, because an issue closes without a commit:

- **the base**, from the pin the point below names to the pin taken now, per
  `references/delta.md`: what landed, which verdicts and which ground-holding batches'
  orders it reached, and which premises it moved;
- **the tracker**, from the moment that point read it: every change a verdict
  reads (`issue-currency.md`), what entered or left the slice, and every link
  that moved — which no filter by update time reports, so this half is taken
  per `references/delta.md`.

Both together are the re-verification list — not the slice, which is what makes this pass cheap.

**The point to diff from, first that answers**: the newest whole reading of the slice the ledger
records — a refresh's own pin, tracker moment and graph, or a survey's pin and moment, whichever
read the slice later; else the pin the ledger's header carries for the wave's live step; else the
newest pin among the orders the ledger records, ended batches included. Where none of the three
answers, this is a survey rather than a refresh — say so and stop. A rung carrying no tracker moment
fixes the base half alone, and one whose graph the ledger does not link fixes it without the links:
what no delta covers is read over the slice whole instead, and the report says which half was a
delta and how much of it.

A premise a landing knocked out — an issue whose blocker is now closed, whose coordinate moved,
whose defect is gone — takes its verdict into the layout by `wave-planning.md`, and the tracker edit
that releases a held batch is `hcb-dev:issue-tracking`'s, on the user's word.

## Ruling the candidates

1. **Verdict.** `issue-currency.md` — it is what establishes the coordinates
   the work actually stands on, and a body naming a path the tree moved past is
   exactly what it catches. It is re-derived where the delta reaches: a candidate
   the tracker half changed, and one whose coordinates or checks the base half moved.
   Every other candidate carries the verdict the ledger's verdicts section
   records for it, with the coordinate it stood on; one the section does not
   carry is read now, and what is re-read is written back there. The report says
   which verdicts this pass read and which it carried. What each verdict past
   `current` does to the batch is `wave-planning.md`'s.
2. **Ground.** From those coordinates, never from the paths a body happens to
   name — one cited as an example is not ground. A candidate colliding with
   occupied ground is not free this round: `wave-planning.md` places it behind
   whatever holds that ground, and the report names the batch it waits on.
3. **The three axes.** `wave-planning.md`, each survivor against every batch and order
   holding ground, `chipped` and `launched` ones included — the seams, edges and blind form its
   order and issues name, read from its ledger row, not its file zone alone —,
   against every open request no row claims, every landed slice's zone and issue worked on that
   nothing else holds, and against every other survivor.
4. **The placed candidates, on this pass's own reading.** Nothing is launched on
   a verdict older than this pin: every candidate the layout holds whose verdict
   was carried rather than read here is read now, and one whose coordinate moves
   goes back through 2 and 3 — where it may displace another, which is read the
   same way. Repeat until every placed candidate carries a verdict read on this
   pass; each round reads at least one, so it ends.

A slice small enough to read here is read here; one that is not fans out to reader subagents, paced
as [`../../references/agent-concurrency.md`](../../references/agent-concurrency.md) says, each
handed a sub-slice and this pin, with every conclusion ruled back in this session.

## Capacity is reported, never reached

The capacity in the ask is a ceiling, never a target. Where fewer batches are
free than were asked for, say so plainly and name what holds each one that is
missing; nothing is added to the layout that the axes did not clear. Where the
slice is what ran out rather than the work, name the capacity that exists
outside it as its own choice for the user, not as part of this slice's layout.

## The report

The grammar is [`../../references/report-format.md`](../../references/report-format.md)'s and the
blocks [`../../references/report-blocks.md`](../../references/report-blocks.md)'s, a block with nothing
in it saying so in a bullet rather than going unprinted. The capacity — how many batches are
free, against how many were asked for — is what the first line says happened.

- **`## Without your word`** — what this pass settled inside its authority.
- **`## What moved`** — what landed since the last reading, premises knocked out — each batch
  holding ground whose order it reached named, for the master to tell —, blockers lifted, tracker changes
  in the slice, and every disagreement the four ground sources showed.
- **`## Where it stands`** — the batches and orders running, as the catalogue's rows have them,
  each with the ground it holds.
- **`## The plan`** — the candidates in the columns of `wave-planning.md`'s closing table, plus what
  clears each one against the occupied ground, and what holds the ones held; one on a fork of the
  user's still open is named with it, laid out once `hcb-dev:master-session` has the answer written.
- **`## Needs your word`** — first those forks, then the tracker edits the candidates stand on, each
  named as the condition that releases its batch; the word the layout launches on, asked only once no
  fork is open; and, where the slice ran out rather than the work, the capacity outside it, as a choice of its own.

## After the report

- **The ledger takes the pass before anything else moves**: the pin, tracker
  moment and graph this refresh ran on (`references/delta.md`) and the ground it
  covered — the three taking the header's slot only where that ground was the
  ledger's whole slice, a narrower pass leaving the reading that stands there;
  a pass whose reading names no moment writes the graph beside the moment the
  header already carried and says that one was not read here, rather than
  leaving the slot to be read as this pass's — every verdict this pass read into
  its verdicts section, the layout it produced, and what it ruled about the
  sources that disagreed.
- **Tracker edits execute on the user's word**, item by item through
  `hcb-dev:issue-tracking`; a refresh does not edit bodies on its own.
- **The layout is launched on the user's word, and only then** — the capacity in
  the ask is not that word. What they approve goes to `hcb-dev:wave-dispatch`,
  each batch going out the way the master's record sets the launch, as the epic's line narrows it — a chip's click
  stays the user's second gate — and a batch held by a tracker edit is reported, never sent out.

## Reference files

- [`references/delta.md`](references/delta.md)
- [`../../references/wave-planning.md`](../../references/wave-planning.md)
- [`../../references/wave-ledger.md`](../../references/wave-ledger.md)
- [`../../references/report-format.md`](../../references/report-format.md)
- [`../../references/report-blocks.md`](../../references/report-blocks.md)
- [`../../references/issue-currency.md`](../../references/issue-currency.md)
- [`../../references/base-resolution.md`](../../references/base-resolution.md)
- [`../../references/session-comms.md`](../../references/session-comms.md)
- [`../../references/forge-docs.md`](../../references/forge-docs.md)
