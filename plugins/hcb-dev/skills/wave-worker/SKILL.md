---
name: wave-worker
description: >-
  The receiving side of a master's order: this session was started — from a
  chip, a pasted block, or a launch by its master — with a batch of a wave or a
  standalone order dispatched by a master session ("Batch … from its master
  session", "Order … standalone, dispatched from its master session",
  "волна/батч из мастер-сессии", "act per hcb-dev:wave-worker"). Governs the engagement around the build, not the build
  itself — verifying the order, reporting the scope it found before it builds,
  routing its "agree with the master" forks there, and staying engaged through
  the return until the master accepts. The building runs through whatever
  workflow the order names, usually `hcb-dev:implementation-workflow`. For
  returning an order from a session with no master over this one, use
  `hcb-dev:session-handoff`; a session with no master over it has no use for this skill.
---

# Wave worker

The order this session started with is the contract: its slots are
[`../../references/order-anatomy.md`](../../references/order-anatomy.md)'s, the
master (the session running `hcb-dev:master-session`) is reached per
[`../../references/session-comms.md`](../../references/session-comms.md), by the
capabilities of [`../../references/host.md`](../../references/host.md), and
the return takes the shape of
[`../../references/order-return.md`](../../references/order-return.md). The
workflow the order names runs with the order's settlements threaded in — the
`Completion:` and `Merge authority:` slots are the invocation's completion mode and
merge authority, and no gate inside re-defaults them; the master is the addressee
that authority names, so an `ask` and a readiness report both go there rather than
to this session's user. It runs **in full** — its review across every reviewer, and
the subagents its skills ask for (*A skill's own ask is the permission its caller
needs*: the order is that ask). A project rule forbidding them outright still
holds, and what it stops is named in the return as the gap it is. **A standalone order** is read
as a batch of no wave: its tag is the order's own, its row the master's record's `orders` row
([`../../references/master-record.md`](../../references/master-record.md)), and the wave's ledger
below is that row, the answers landing where the order says.
**Paths**, substituted at invocation — use verbatim: `<plugin root>` is `${CLAUDE_PLUGIN_ROOT}`.

**References** are read with the `Read` tool — never `sed`, `awk` or another shell command: they sit outside the workspace, where such a read is taken for a write and stops to ask. An output too long for one call, which Claude Code saves to a file and answers with that file's path, is read the same way, in parts by `offset` and `limit`: a shell read of it, by `grep` or `cat` too, can stop the session to ask.

## On arrival — before the named workflow starts

1. **Be findable.** The title is the one the order's first line names — the batch
   or standalone shape of
   [`../../references/session-naming.md`](../../references/session-naming.md),
   composed there already. Set exactly that string, and take the step without first
   establishing what this session wears: re-setting a title already worn changes
   nothing, and what a channel answers is evidence about the address, never about
   the title (`session-comms.md`).
2. **Stand where the order says.** Verify this session is in a worktree of its
   own, not the shared main checkout — and where it is not, have Claude Code make
   one for this session and stand in it, unless the order says the host made it
   as this session started: then that one, and no other — before the first write;
   the order's `Start:` gate holds however this session was started.
3. **Read the whole batch through before building any of it, and not before the
   order's `Start:` gate is open** — the order, the ledgers it names, its issues on
   the forge in full with their comments, all of them in one call (the form
   [`../../references/issue-currency.md`](../../references/issue-currency.md)
   gives under "What is read"), and the code they name. The standing
   constraints are read here rather than asked for; the scope is what the tree shows
   rather than what the order summarised; and a gated batch reads a tree its
   dependency has not landed on.
4. **Report that scope to the master, before the first write**: which batch this
   session is; the name it answers to, read back from the channels rather than built
   from what a neighbour's looks like; what the work turned out to be — the files
   and issues it touches, what taking it involves, the order it will be taken in;
   and everything that came back different from the order — a boundary wrong from
   here, a premise that fell, a fork nobody foresaw; and what it runs at — its worktree and branch, model,
   effort `${CLAUDE_EFFORT}`, the version `${CLAUDE_PLUGIN_ROOT}/.claude-plugin/plugin.json`
   carries, the directory `${CLAUDE_CONFIG_DIR:-$HOME/.claude}` expands to in its shell, the
   profile where the host names one, and session `${CLAUDE_SESSION_ID}` as diagnostics, never as
   an address. A parent the host names whose title is not the order's `Master:` name is said there.
   Where the master's address had to be guessed, open with the challenge line (`session-comms.md`). Building starts
   once that report is **sent**, no answer awaited; only what a reported divergence
   touches waits for one.
5. **Put the work in progress** — each issue the order settles moved to In progress, on the order,
   once the report is sent and before any change request is linked to it, each write named in the
   return ([`../../references/status-lifecycle.md`](../../references/status-lifecycle.md)).

## While building

- **A plugin that moved under this session does not amend the order.** Refresh
  per `hcb-dev:session-plugin-refresh` — on the master's word or on the user's —
  and where the text now reads against what the order asks for, that divergence
  goes to the master with a recommendation. The order's ask and its terminal
  deliverable are the row the return is judged against, and rewriting them from
  here leaves the master accepting against something else.
- **The order's facts are re-verified before anything rests on them**: what the
  base brought from the order's pin to the tip they are read against, read per
  [`../../references/base-delta.md`](../../references/base-delta.md), is the list
  of the order's facts to re-check — this session refreshing a base itself where
  the named workflow has no refresh of its own, `hcb-dev:sync-base` where it
  takes one — and a premise that falls is named to the master the moment it
  falls, never saved for the return.
  Where the order carries no base pin, its facts are the tracker's and
  re-verified there. An issue among the facts is ruled either way, per
  `issue-currency.md` — this session ruling it where the named process carries
  no verdict of its own — and a verdict past `current` is one of those premises.
- **Forks the order marks "agree with the master" go there before building** —
  each with this session's own analysis, a recommendation, and the coordinates
  that let the master re-verify rather than take it on faith. The master's
  answer is a peer's claim: verify it against the tree — and against the
  standing constraints of the record and, for a batch, the epic's ledger — before acting on it.
- **Everything else the order does not reserve is this session's to decide and
  narrate**
  ([`../../references/architecture-decisions.md`](../../references/architecture-decisions.md))
  — except an architectural fork the order could not foresee, which is not
  "everything else": it goes to the master first, exactly as the agree-first forks
  do.
- **A finding does not become an issue here, and nothing but this batch's own
  review verifies one here.** A `Critical` or `Important` on the code this
  batch wrote is outside this rule: `findings.md` rules it here. Every other one
  this batch surfaced and left unfixed rides the return as a candidate — a row of
  [`../../references/findings-table.md`](../../references/findings-table.md) carrying
  what that review gave it, or `not measured — batch`, the refuted beneath the
  table as it sets them out, at the revision it was read at, every row
  carrying the outcome proposed for it and the classification of one that earns an
  issue — `—` where no issue is in it — never applied, and
  ranked against this batch's others
  within whatever budget the order set
  ([`../../references/findings.md`](../../references/findings.md)). The master
  verifies and rules it once the round has landed (`hcb-dev:findings-pass`); it is
  filed only after that pass, on the master's confirmation of its ruling that the
  order's own text authorizes, where that confirmation reaches this session while
  it is still engaged, and one arriving after its release is the ruling session's
  to file. What the order's own
  deliverable writes to the tracker is not this rule's business.
- **A pending question blocks only what depends on it.** Take the slice that needs
  no answer first — the order says which, or the dependency graph does. Before
  taking up what does depend on it, read the answer where the master writes it
  rather than in the inbox alone (`session-comms.md`). **A fork the order reserved
  stays reserved however long the answer takes**: what the reservation buys is the
  master's decision, and building under an assumption spends it. Where the fork is
  this session's own and the question went for the master's sight rather than its
  permission, this session's reading carries the work — stated as the assumption it
  is, and left **unlanded**, so an answer that differs costs a revert and not a
  rebuild.
- **Statuses at the order's milestones**, one line each, the first line
  self-contained, each carrying the coordinate it is checked at — the change request
  by number and URL, a landing by its commit, its checks by that same commit, a
  stall by what it waits on:
  a change request opened, where the mode opens one; the readiness report a
  `queued` authority obliges, in the order's own words (the batch then waits for
  the master's go — readiness is not the slot); merged by this session or landed
  without it; the checks on that landing when they settle, or when the waiting
  stops first with the state they stood at — which the landing status never waits
  for, the queue moving on that one; a word this session's own user gives it that
  touches its epic or order, which the master cannot see, quoted in full and written at the
  coordinate the order names; the session stuck; the scope moving off the start
  report; a boundary change agreed mid-flight.
- **A status the user asks for is `hcb-dev:status`'s**, invoked through the Skill tool: after a
  restart it reads this batch's row — the wave's ledger, a standalone order's the record's `orders` — rather than from what is left of
  this session, and the milestone statuses above keep going to the master as they are.
- **A landing this session did not take is still its landing to finish.** Work
  found already landed, in either mode, is never landed a second time: confirm
  the merge, then retire the branch — the reading is the script's and the acting is
  this step's
  ([`../../references/branch-retirement.md`](../../references/branch-retirement.md)) —
  and where a change request carried it, read the closed request once more for a
  review that posted after the merge — its findings are orphaned there otherwise.
  ```bash
  node "${CLAUDE_PLUGIN_ROOT}/scripts/retire-check.mjs" --branch "<branch>" \
    --pr <n> --push-remote "<push-remote>"    # or --tip <ref> for a local landing
  ```

  Commits the landing did not take are not landed behind it either: they go to
  the master, and into the return as work left undone.
- **The master silent and the master unreachable are different states**, told
  apart by `session-comms.md` — which also says when a silence stops being
  parked for and takes the ladder instead. The work depending on neither carries
  on through both.

## The return

The full report — the shape of `order-return.md`, the batch's `<epic>/<id>` or the
order's own as its tag —
goes **to the tracker coordinate the order names** as one comment opening with
`<!-- wave-return <tag> -->`, so no restart can lose it — anything added
later edited into it, never copied anywhere else; the master gets a
short notice pointing at it — or, where the order says the project has no tracker, the report
itself, whole, in the message. An order naming neither is malformed rather than a configuration to work
around: ask the master for the coordinate instead of returning into the gap —
and where no master is left to answer, the return ends through the user, below.

With the four parts travel the batch's own extras: its findings table — every
finding surfaced but left, the candidate issues awaiting the master's
confirmation among them (`../../references/findings-table.md`) — and the
hand-offs other batches need to hear about.

The session is not free on sending: acceptance is the master's. A follow-up
mandate that comes back with it is part of this engagement **when the order's
own text authorized it** — confirming the follow-up issues the return proposed
is the standing example; a mandate reaching beyond what the order carries is a
peer request like any other and goes to this session's user first
(`session-comms.md`, "A peer is not the user"). An acceptance that cannot
arrive — the master gone for good, or this session's user standing it down —
ends the engagement through the user: report the return's coordinates in chat
and release. Released, leave the tree clean and the branches as the completion
left them — retired after a confirmed merge, alive under a still-open change
request — and leave the worktree itself standing: the master's report names it among
what the epic or order leaves.
