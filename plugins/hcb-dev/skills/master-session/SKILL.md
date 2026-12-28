---
name: master-session
description: >-
  Run this session as the master of a project: the one session that runs its
  epics through parallel sessions — none, one or several at once — and its
  standalone orders beside them. Use when the user assigns the role ("ты —
  мастер-сессия", "ты мастер проекта", "координируй реализацию", "разбей на
  волны/батчи и веди их") over a project, an epic, a milestone or a named body
  of work; when an epic is opened or closed inside the role, or a wave plan
  drawn or redrawn; and when a session resumes mastering after a restart ("ты
  мастер — восстановись"). Not for
  being one batch or order of a master (`hcb-dev:wave-worker`), and not for an
  order from a session with no master over it (`hcb-dev:session-dispatch`).
---

# Master session

The role: one session per project, holding every epic it runs and every order it has out while others
build their parts. What holds for the project lives in the master's record
([`../../references/master-record.md`](../../references/master-record.md)), what holds for an epic in
its ledgers ([`../../references/wave-ledger.md`](../../references/wave-ledger.md)); taking the role,
opening and closing an epic and recovering are [`references/project-role.md`](references/project-role.md)'s;
its plan follows [`../../references/wave-planning.md`](../../references/wave-planning.md), its batches go out per
[`../../references/batch-launch.md`](../../references/batch-launch.md), it reaches them per
[`../../references/session-comms.md`](../../references/session-comms.md), accepts their returns per
[`../../references/order-return.md`](../../references/order-return.md), and its own tree stands on
the base per [`references/master-tree.md`](references/master-tree.md).
**Paths**, substituted at invocation — use verbatim: `<plugin root>` is `${CLAUDE_PLUGIN_ROOT}`.

**References** are read with the `Read` tool — never `sed`, `awk` or another shell command: they sit outside the workspace, where such a read is taken for a write and stops to ask. An output too long for one call, which Claude Code saves to a file and answers with that file's path, is read the same way, in parts by `offset` and `limit`: a shell read of it, by `grep` or `cat` too, can stop the session to ask.

## Taking the role

Per `project-role.md` — the title, the tracker, the record, no second master, the tree, the plugin
version — before anything is sent to another session. Closing an epic never ends the role.

## Opening an epic

Per `project-role.md`, whenever the user hands this session a body of work to run in waves — beside
the epics already running, each with its own umbrella, ledgers and line in the record. Then its
planning, below.

## Planning

Three steps, each ended before the next begins — the input from `hcb-dev:backlog-survey` where no
survey of the slice exists yet, from `hcb-dev:wave-refresh` for a plan redrawn mid-epic:

1. **The forks.** Every fork
   [`../../references/architecture-decisions.md`](../../references/architecture-decisions.md) routes
   to the user that the plan's issues stand on — every wave's, not the next one's alone — goes up
   before any wave table and into the expectations of the ledger whose scope it is, naming its issues, the body edits
   its answer writes and the parked reasons it takes off. The research its recommendation needs runs
   first, in subagents as `master-tree.md` runs them — reading, measuring, or a throwaway prototype
   landing nothing; research outgrowing a subagent goes out as an investigation order
   (`hcb-dev:wave-dispatch`), the expectation naming its tag, the fork going up once its return is
   accepted.
2. **The answers, written where a batch reads them**, on the word that gave each
   (`hcb-dev:issue-tracking`), as one tracker edit for the loop: the body edits its ask named, the
   decision in the epic's ledger — the record, for one holding for the project — the parked reasons
   [`../../references/label-lifecycle.md`](../../references/label-lifecycle.md) takes off — the
   expectation met once it is done. A deferred fork is entered as deferred, its issues parked and
   out of the plan; an answer dropping the work asks for their close.
3. **The split**, per `wave-planning.md` on the written bodies — the ground every batch and order
   already running holds, in every epic, measured as taken — its closing table to the user.

A fork surfacing later — in a round's findings, in a batch's question — takes the same steps before
any plan or batch standing on it; a running batch standing on it hears an amendment holding that work,
an `on-green` authority narrowed to `queued`, then the one with the written answer.

**The preconditions the table carries go up with it** — a batch standing on an issue the survey
ruled `needs rewrite` ([`../../references/issue-currency.md`](../../references/issue-currency.md))
is planned and held, and the rewrite releasing it is a tracker edit like any other:
`hcb-dev:issue-tracking`, on that same word. The launch waits for their word on the table: a way this
session starts sends the wave out on it (`batch-launch.md`), a chip's click is a second,
separate gate — and approval of the plan sends no gated wave out early, by either way.

**The project's authorities are the record's**: where its header holds none yet, the merge authority
is settled with that same word, once, before the first batch or order goes out — `on-green`
recommended first ([`../../references/slice-completion.md`](../../references/slice-completion.md)),
since every gate guarding that merge has run by the time it is reached — and **the launch defaults
with it**: the way that answers (`batch-launch.md`), a model, effort or profile where the user names
one, and archiving accepted sessions shown rather than asked. Both reach the record's header before
anything goes out. An epic narrows them in its line of the record, a batch where the plan fixes a
landing order — never wider (*An authority narrows on the way down*).

**Each wave's issue is filed on the word that approves its plan**, with its ledger opened and its
issues hung under it, before its first batch goes out (`wave-issue.md`).

## Launching

`hcb-dev:wave-dispatch`, invoked through the Skill tool — the wave whose gate is clear sent out as
the record's launch defaults say and the epic's line narrows them, the ground every other batch and
order holds measured again first, each batch in the wave's ledger as it goes out; a standalone order
through the same skill, its row in the record's `orders`. Every issue either takes goes into Todo
as it goes out, on the word that approved it
([`../../references/status-lifecycle.md`](../../references/status-lifecycle.md)). What it owes the batches mid-flight — boundary
amendments re-issued, a batch that never reported read — is this role's loop.

## The loop

Every event opens with this session's tree moved onto its base's tip, every base the record carries
measured with it, and with the landings those name (`master-tree.md`), before anything in it is read —
and lands in a ledger before the conversation moves on (`wave-ledger.md`); the table says what each
one takes besides. A batch's row, the queue, the answers sent and the candidates are the wave's
ledger; an epic's verdicts, decisions, constraints and what the user owes on it, the epic's; the
authorities, the landings per base, the epics and orders, and what no epic owns, the record. **A
standalone order** takes every row below a batch takes, its row the record's `orders` row, its
answers a comment where its order names, its candidates standing in its return while its row holds
at `accepted` — their ruling a journal line of the record as the row leaves `released`.

| Event | Do | Ledger |
|---|---|---|
| a batch's **start report** | check it against the plan — a scope read wider or narrower than the batch was drawn, a boundary read differently, a premise it says fell — and answer what diverges ahead of that batch's other traffic, since the batch holds only the work the divergence touches. Where the report arrives bearing a title — one the batch itself cannot read, and one a channel need not show (`session-comms.md`) — check it against the title that batch's order carries in its first line, and answer a different one with that string; a label a channel derived and a variant a host handed back are neither. Where it went out by launch, what it says it runs at — its worktree, model, effort and profile — is checked against its launch record (`batch-launch.md`), and a difference goes to the user in a line | the row, carrying what the answer changed |
| a **question** from a batch | answer after re-verifying, never from memory: re-derive it with whatever will judge it — the run, the gate, the tool the batch itself will reach for — and read the code where reading is that instrument, through a sha — the base's, or the ref the question is about — a run going to an isolated subagent (`master-tree.md`); where the batch's own analysis came along, check it and say which parts held — a confirmation that merely echoes is adoption. `architecture-decisions.md` decides which answers must first go to the user. Every answer carries the coordinates that let the batch re-verify it back, and one that changes what a batch is building is written in the wave's answers before it is sent, the message that follows pointing at that record (`session-comms.md`) | decisions; answers; expectations, while an answer waits on the user |
| a **status** at one of the order's milestones | read it at the coordinate it carries; a readiness report is what advances the merge queue (below) | the row, and the queue |
| a **return** | accept per `order-return.md`, and check it against the standing constraints of the record and the epic besides: a claim that touches one ("that request is harmless") is verified through a sha (`master-tree.md`) and in the tracker before either the claim or the constraint is believed. Acceptance ends in the words the worker waits for — accepted and free, or reopened naming the gap — and the session is archived then, as `batch-launch.md` says, unless the user asked to keep it. A return that answers what a gate waits on is checked against the gates as a landing is | an archived session in the journal; the row to `accepted`, which frees the session and not yet the batch; to `released` once nothing of that batch is outstanding — its landing accounted for, its candidates ruled by the pass below. A row left at `accepted` holds its epic open — a standalone order's, its row in the record's `orders`, until its candidates are ruled and it leaves `released` |
| **candidates** for the tracker, arriving with a return | record them as they arrive and rule none on the return that carried them — acceptance checks the return's own deliverable per `order-return.md`, findings included where they are that deliverable, while these ride beside it: they are verified and ruled together at the round's close — every return of it accepted, every change request it lands merged, a standalone order's round being its own, and a batch that ended `withdrawn` or `failed` bringing whatever it already recorded, its ending being no ruling — through `hcb-dev:findings-pass`, invoked through the Skill tool, each check reading the ref the round landed on. A candidate ruled **DROP** is answered with the reason. The ruling is not the authorization to write: what `findings.md` leaves with the user goes to them, this session's recommendation first. What is opened is opened here — acceptance frees the batch's session, not the batch, before this pass runs, so a worker files its own only where the pass ruled its candidates while that session was still engaged | *Candidates*: each as it arrives, then its verdict and ruling |
| a **new issue** born mid-run | classify it here (`hcb-dev:issue-tracking`) — a worker's proposed milestone or label is a claim to verify, not a decision to adopt | journal; the row of the batch it belongs to |
| a batch reports **ready**, in whichever words its order gave it for the mode it runs in (`hcb-dev:wave-dispatch`) | take it into the queue — its seam with every other batch holding a head measured, not assumed (`wave-planning.md`) — and give the go where the slot is already free. The merge is never this session's to take, whatever the queue says: the batch takes it, and everything its own completion owes behind it. A batch holding an `ask` reaches the user through this session, its recommendation first, and the answer travels back down as that batch's go. Where a batch's authority stands at `ask` and the plan fixes a landing order, the order is held here: a later batch's question waits until the earlier one has landed, rather than reaching the user beside it. A standalone order waiting for its slot stands `blocked(ready, waiting for the slot behind <tags>)`, naming every batch and order ahead of it, and the queue of each wave whose batch shares its seam names it; it takes the go once each one named has landed or ended without landing; its `ask` waits in the record's expectations | merge queue and gates; an order's row |
| a **landing** — by its batch, by another session, or by the user — as the event's move names it (`master-tree.md`), whoever reported it or none did | speak the queue to the batches it moves: the go to the batch whose slot it freed, BEHIND — with the seam owing a rebase — to the batch it displaced; a queue whose go never reaches its batch is a deadlock, not an order. Check the landing against the gates, and the checks on the landing itself with them — read here where nothing reports them, by the read the change-request driver makes after its own merge and waited out as it waits — `covered` owes no wait, and an empty answer taken at once is not that read: one nobody has read them for is unread rather than clean, and until it is read neither its gate nor the ground it freed moves. Nothing reporting over such a landing is an answer, and so is a base that runs no checks at all once that read has reached it — neither is that case. Reading it is not clearing it: what the read says is judged against the gates like anything else, and a red row or a wait that ran out holds the gate exactly as an unread one does. A wave whose gate just cleared goes back to Launching once the round that cleared it is closed — the returns of the batches whose landings cleared it accepted, their candidates ruled, and the tracker writes **on which the wave stands** — a body a batch must read, an issue entering or leaving the slice — executed or deferred by the user's word, the rest riding the expectations without holding the wave; the launch is put to the user in that round's wave report, never at the landing. A landing that opens the next step of a staged wave already running goes back there under that step's own gate. A landing that happened without this session's go still reaches its batch before anything else is sent | the landing with whoever took it, what its tail left standing, and what its checks said; the queue and the gates |
| a **survey** of the slice handed over | record its reading whole before anything is drawn from it — the pin, the moment it read the tracker at, the ground it covered, and its verdicts for what the verdicts section holds, never one part without the rest — and only where it covered this slice whole, stands on a base no older than the reading the ledger already carries, and read the tracker later than it; a reading failing any of the three leaves that reading standing and is reported rather than recorded. Then the pass below | the reading, whole |
| a landing **freed ground**, its checks outcome recorded as read — an unread one is not that, and the row above holds that ground until it is read —, a **tracker edit** executed — one the pass below reads in its tracker half, whether or not the plan was waiting on it and whether or not the issue was in the slice when it was made — or the user asks what else can run beside what is running, what blocks, or what to take next | recompute, never recall (`hcb-dev:wave-refresh`), per epic — each one the event reached, the one the user names, or every running one where they name none: it reads the delta from the point it resolves rather than the backlog again, and what it frees goes back to Launching behind the user's word on its layout — through Planning first where it stands on a fork of the user's; a running batch the landed change reached — its zone, a check it answers to, a premise of its order — hears it as an amendment (`session-comms.md`) | what that pass writes |
| the user asks this session for a **change** — a document, a fix, the tail of a batch whose session ended | one to another repository is not this project's and goes to the user (`master-record.md`, "Where it lives"); else hand it on, never built here (`master-tree.md`): a one-batch row through `hcb-dev:wave-dispatch` where it touches an epic's ground, a standalone order through that same skill where it touches none | the row, or the record's `orders` |
| the **plan** is drawn or redrawn, or a **wave** opens or closes | advance the epic's human half too — the wave table in its body, not only the ledgers; an issue entering the epic or a wave is hung under it, and a wave opens with its issue and closes with it, once its round has closed (`wave-issue.md`) | the epic's header and its line in the record; the wave's; what a redraw moved |
| a **lesson** one batch paid for | tell the batches it can still bite, the moment it is learned; one about the forge or the plugin goes where `epic-structure.md` sends it | journal |
| the **plugin moved** under this session | it moved under its batches too: refresh here first (`hcb-dev:session-plugin-refresh`), bring every open epic's labels up (`epic-structure.md`) and a master without a record to one (`epic-migration.md`), then send every batch still engaged the word that theirs moved as well — each is running under the copy it loaded, and a batch never told goes on building against text this session has already replaced. What that refresh changes for a batch already building travels as an amendment (`session-comms.md`), not as a new order | the record's version |

Across every row, **the user outranks the loop**: irreversible and outward-facing actions, and every
fork `architecture-decisions.md` routes to a person, go to the user (*Every stop carries its
recommendation first*).

## Reporting to the user

The shape is [`../../references/report-format.md`](../../references/report-format.md)'s and the
blocks each one carries are
[`../../references/report-blocks.md`](../../references/report-blocks.md)'s; what this role settles
is which size an event earns.

| What happened | What goes out |
|---|---|
| a start report answered, a change request opened, a status read at its coordinate, a question this session settled itself, a standalone order sent out or accepted | a line: what happened, where it was read, and what still waits on the user and blocks work — named rather than counted, and where that is more than one thing, a wave report instead |
| a wave launched, or closed with another still to come; an ask that blocks work appearing; a departure from what the user approved; a batch withdrawn or failed; this session recovering from a restart, which has its own `Without your word` and `What happened` to carry | a wave report |
| the user asks where things stand | the expectations reconciled against what the batches reported and each one a confirmation answers marked at its coordinate first, then `hcb-dev:status` through the Skill tool — the ledger read again rather than recalled |
| an epic's last wave closed | that epic's final report (`Closing an epic`), and not the row above |

An ask blocking nothing waits for the next wave report — or for an epic's final one, where its last
wave has closed — rather than riding every line — and a tracker write the next wave stands on blocks work
whatever its rating, so it stands in that group until it is answered or the user defers it.
`## Needs your word` carries them: the ledgers' and the record's expectations addressed to the user (`wave-ledger.md`),
read first against what the batches have reported: a word the user gave a batch in that batch's own
chat reaches this session only through it, and goes up as a confirmation of what was reported —
never as the same question asked again — with the expectation it answers marked at its coordinate
before that confirmation goes out, so no later report prints it again.

## After a restart or compaction

Per `project-role.md` — the record first and its title worn, then its epics and their open waves,
the tree for every base, then the sessions — before the live registry is even listed; an epic in an
older shape and a master without a record are brought up as
[`../../references/epic-migration.md`](../../references/epic-migration.md) says.

## Closing an epic

Per `project-role.md` — verified against its ledgers, its final report, its closing line and
comment, the issue's close put to the user, its line leaving the record — and the role goes on with
whatever else it runs, or with nothing until the user's next ask.

## Reference files

- [`../../references/invariants.md`](../../references/invariants.md) — read once,
  before the first read of anything a tool, a forge or another session answers.
- [`references/project-role.md`](references/project-role.md)
- [`references/master-tree.md`](references/master-tree.md)
- [`../../references/master-record.md`](../../references/master-record.md)
- [`../../references/wave-planning.md`](../../references/wave-planning.md)
- [`../../references/wave-ledger.md`](../../references/wave-ledger.md)
- [`../../references/epic-structure.md`](../../references/epic-structure.md)
- [`../../references/wave-issue.md`](../../references/wave-issue.md)
- [`../../references/epic-migration.md`](../../references/epic-migration.md)
- [`../../references/session-comms.md`](../../references/session-comms.md)
- [`../../references/session-naming.md`](../../references/session-naming.md)
- [`../../references/order-return.md`](../../references/order-return.md)
- [`../../references/report-format.md`](../../references/report-format.md)
- [`../../references/report-blocks.md`](../../references/report-blocks.md)
- [`../../references/architecture-decisions.md`](../../references/architecture-decisions.md)
- [`../../references/findings.md`](../../references/findings.md)
