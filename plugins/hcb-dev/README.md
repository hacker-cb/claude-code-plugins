# hcb-dev

A personal developer baseline for Claude Code: a connected set of skills that
carry work from a task or an issue, through slicing and local review, to
completion — merged locally into its parent branch, or an open change request
driven to merge — plus the git-and-session hygiene around it. Part of the
[`hacker-cb-plugins`](https://github.com/hacker-cb/claude-code-plugins)
marketplace.

## Install

```text
/plugin marketplace add hacker-cb/claude-code-plugins
/plugin install hcb-dev@hacker-cb-plugins
```

## How the skills fit together

Most of these skills call each other, so installing the plugin gives you the
whole pipeline rather than disconnected commands:

```text
tasks / issues ─▶ implementation-workflow ─┐  analysis · slices · one planning gate · report
                                           │
              (or finished work) ──────────┴─▶ shipping-workflow ─▶ multi-review ─▶ one review round:
                                                     │                              Claude's angles · a Codex pass
                                                     │                              · one verifier (Critical/Important)
                                                     └─▶ complete by mode:
                                                           local   ─▶ git merge into parent  (then offer a PR/MR)
                                                           request ─▶ github-pr-workflow ─▶ (merge)

issue-tracking ────────────────────────── the backlog — at intake, in the report, after a merge
label-taxonomy ────────────────────────── the whole label set reworked: read, classified, approved twice, applied
findings-pass ─────────────────────────── a run's end, or a round's: every finding verified, ruled, one table
dependency-versions ─ seeding-gitignore ─ run alongside, whenever the work touches them
sync-base ─────────────────────────────── the base moved: take it, read what it brought — never a push
session-dispatch ─▶ (another session works) ─▶ session-handoff ─▶ (back to you)
backlog-survey ─▶ (tiers · critical path · parallel lanes · what to take next)
               ├─▶ master-session (the layout, once the hygiene it proposed ran)
               └─▶ implementation-workflow (one batch, with nothing holding it)
master-session ─▶ wave-dispatch ─▶ (launched · chipped · pasted → sessions: wave-worker
                                    + implementation-workflow) ─▶ returns ─▶ accepted by the master
               └─▶ wave-refresh ─▶ (occupied ground · delta · free capacity) ─▶ back to wave-dispatch
status ────────────────────────────────── "where do we stand" — any role, read-only, writes nothing
session-plugin-refresh ────────────────── when the plugin moves under a running session
```

`implementation-workflow` is the front door when you start from tasks or issues;
`shipping-workflow` is where you enter with finished work in hand. Each skill is
also useful on its own and triggers from its own `description`.

The prompt text is the whole channel between sessions — what is not written in
it does not arrive. `session-dispatch` and `session-handoff` are its hand-carried
form: you paste every one of them yourself.

## Skills

### Building from tasks

- **`implementation-workflow`** — `/hcb-dev:implementation-workflow`
  The front door when you start from tasks or issues rather than finished code.
  Deep-reads the tasks (free text, or GitHub/GitLab issue numbers) and the
  codebase, rules each issue it took in still true of the refreshed base before
  building on it (`references/issue-currency.md` — a stale or misleading body
  reaches you as a fork at the gate rather than as work), splits the work into
  independently reviewable slices (one is the normal case), settles the
  architectural questions **and** the completion mode
  (local merge vs change request) at one planning gate, then runs each slice
  through development and `shipping-workflow` autonomously — closing with a
  per-slice report. Titles the session by the work it took in, per
  `references/session-naming.md`, so a long run is findable in a list of
  sessions. After a restart it resumes from the plan-doc and the task list, read
  against the tree rather than trusted. Calls `shipping-workflow` per slice; not
  for work that is already finished (that is `shipping-workflow` directly).

### Tracking deferred work

- **`issue-tracking`** — `/hcb-dev:issue-tracking`
  The backlog side of the pipeline, on GitHub and GitLab alike: what earns an
  issue and what does not, searching the tracker, what record a closed issue
  takes, the shape of the issue body, and the three moments worth consulting open
  issues at. Classification against the
  mechanism you adopted, else against what the repository itself defines and
  uses, is `references/classification.md`; when each label is written, `references/label-lifecycle.md`;
  when a status, `references/status-lifecycle.md`.
  Asked whether one issue still holds, it rules it by
  `references/issue-currency.md`'s four verdicts; a whole slice is `backlog-survey`'s. An issue
  that waits on another carries the forge's own dependency link — or, where the forge has none, a
  `Blocked by` line — per `references/issue-links.md`. Called by
  `implementation-workflow` at intake and in its report, and by `github-pr-workflow` after a merge.
- **`label-taxonomy`** — `/hcb-dev:label-taxonomy`
  Sets up or reworks a repository's whole label set in one run: every label and every carrier
  read by
  [`skills/label-taxonomy/scripts/labels.mjs`](skills/label-taxonomy/scripts/labels.mjs), a set
  proposed from `references/label-model.md` and approved as a file, every carrier classified in
  batches with the doubtful ones read twice, the exact plan checked and approved, then renames,
  creates, edits, native statuses, relabels and deletions written in that order — each read back,
  recorded in a journal a later run resumes from, a status write that did not read back never sent
  twice — and verified against a fresh read, judged by the snapshot the plan was approved on. A family of
  labels meaning a stage of work moves to the forge's native statuses where it offers them, each
  issue into the status its label meant through `scripts/issue-status.mjs` — save one a change
  request is linked to, whose status is that request's to move. Labelling one issue or one
  change request as it is filed or closed stays `issue-tracking`'s.
- **`findings-pass`** — `/hcb-dev:findings-pass`
  The pass that rules a run's findings cold and together, once the work is done: every
  candidate collected — this session's own, ones handed over from another session, a master's
  batches' — deduplicated, **verified** by the plugin's one checker, `hcb-dev:findings:verifier`,
  which takes the claim and its coordinate from the round's store and never the finder's
  argument, and only reads — a verdict carried in whole standing while every file it read is
  unchanged — then **grouped by mechanism** — the confirmed and unproven
  findings sharing a cause, or a gate that could hold them all, become one row with its instances
  listed — searched in the tracker, ranked, and ended in one of the outcomes of
  `references/findings.md`: a number of its own only for what outlives the work in hand, the rest
  handed to the work already going there, proposed as units that do not contend for the same
  files.
  Everything is shown in the one table
  [`references/findings-table.md`](references/findings-table.md) fixes, whose every row says
  whether it was verified and at which revision, with a footer totalling the rows by severity and
  by outcome; a refuted finding leaves the table for one line under it rather than standing as
  noise. Runs at a standalone run's end, and at a master's
  round close on the ref the round landed on, once every return is accepted and its change
  requests merged — never inside a batch, whose master rules its candidates. Report-only: it fixes
  nothing, and every tracker write goes through `issue-tracking` on your word.

### Preparing a change

- **`dependency-versions`** — `/hcb-dev:dependency-versions`
  When adding or updating a dependency, resolve the version from the registry via
  the package manager's own `add`/`install` command instead of typing a literal
  from memory — package managers, the Node.js runtime pin and GitHub Actions
  alike. On GitHub repos it also keeps `.github/dependabot.yml` in sync with the
  ecosystems in use.
- **`seeding-gitignore`** — `/hcb-dev:seeding-gitignore`
  Seed or extend a `.gitignore`: a fixed baseline this user carries everywhere
  (OS noise, editor swap files, per-developer Claude Code files, agent- and
  browser-tooling state, worktree dirs) plus language/framework patterns derived
  from what the project actually contains. Runs before every commit to keep local
  artifacts out of git. What the canonical templates leave out is
  [`skills/seeding-gitignore/references/tool-artifacts.md`](skills/seeding-gitignore/references/tool-artifacts.md).
- **`sync-base`** — `/hcb-dev:sync-base`
  Bring a branch up to date with a base that moved: its own published copy
  first, then the base the shared ladder resolves — a fast-forward where the
  branch has nothing of its own, a rebase by default, a merge where its history
  may not be rewritten, `--autostash` over a dirty tree — and never a push. A
  branch that is itself a base only catches up with its own remote copy. Then it
  reads what arrived against the work in flight, per `references/base-delta.md` —
  the code, the environment, the issues the work carries, the plan — without
  running the project's checks, and hands every fork to whoever the work answers to. Not
  for a master session, whose tree moves per `master-session`.

### Reviewing it

- **`codex-review`** — `/hcb-dev:codex-review`
  One review round over a range and at a rung the caller fixes (`medium` or
  `high`), its one source a read-only pass of the Codex CLI, sandboxed to the tree and
  the directories the caller names, with every MCP server — a Codex plugin's included — and
  the apps connector switched off, at the level the rung sets. Where a model gives no answer, a
  refusal under the provider's rules included, the pass goes on, the request unchanged, to the next
  one of Codex's catalog, three at the most inside one watchdog. What a later model answers is a
  review by Codex, done by the model the row names: it counts as any answer does, whole or partial,
  and its row names every model before it with what ended it, yellow where the change was covered. Every Critical and Important candidate is then
  checked by the plugin's verifier —
  a known range in, verified findings and a coverage record back. Review-only. The round's shape is
  [`references/review-pipeline.md`](references/review-pipeline.md).
- **`claude-review`** — `/hcb-dev:claude-review`
  The same round with Claude's own finders as its source: one finder agent per
  angle of the rung, its row naming the models that answered them as Claude Code's own record
  of the session has it. Review-only.
- **`multi-review`** — `/hcb-dev:multi-review`
  One round over one change with every source at once — Claude's angles and the
  Codex pass, the security angle where the caller asks for it — at the rung the change's risk sets, the
  findings a caller noticed on the way checked beside the round's own, then a
  report of the findings, of what each source actually covered (the coverage
  gate most of the skill exists to keep honest) and of how long each source and
  the round ran. Report-only.

### Completing it

- **`shipping-workflow`** — `/hcb-dev:shipping-workflow`
  Take one finished, verified slice to completion: normalize the branch name,
  refresh the base, commit, land the branch on the refreshed parent — before the
  review, so a conflict resolution falls inside the coverage gate rather than
  after it — hand off to `multi-review` for its one round, apply the fixes (a fix
  reaching past its finding read once more by Codex, at most once a slice), check
  coverage, then complete
  **by mode** — merged locally into its parent branch, or an open change request
  (handed to a PR/MR driver below). Steps 0–6 are identical
  in both modes; the mode is read only at the last step. Entered on its own, it
  titles the session per `references/session-naming.md`; driven per slice, it
  leaves the caller's title standing.
- **`github-pr-workflow`** — `/hcb-dev:github-pr-workflow`
  Drive a GitHub pull request from a finished branch to a merged PR: rename an
  auto-generated branch and retire what it was published under, rebase onto base,
  open the PR ready-for-review, loop on
  CI + Copilot fixes until GitHub reports it mergeable *and* your own bar is
  clean — a fix reaching past its finding is read by Codex before it is pushed,
  within the slice's one such reading, and Copilot is asked for a review only when the PR itself turned —
  then merge on the authority it was handed — `ask` by default, so it
  stops at ready and asks — monitor, watch the base's own checks on the merge
  commit unless it carries the tree of a head whose own checks are green, and report.
  Discovers the merge gates the base branch actually enforces — two bases of one
  repo answer differently — instead of assuming them, and parks the
  run on a platform outage — checking the status feed every half hour — instead of
  fixing a red check the diff never caused. See
  [`skills/github-pr-workflow/SKILL.md`](skills/github-pr-workflow/SKILL.md),
  [`skills/github-pr-workflow/references/merge-gates.md`](skills/github-pr-workflow/references/merge-gates.md),
  [`skills/github-pr-workflow/references/copilot.md`](skills/github-pr-workflow/references/copilot.md),
  [`skills/github-pr-workflow/references/copilot-request.md`](skills/github-pr-workflow/references/copilot-request.md)
  and [`skills/github-pr-workflow/references/platform-status.md`](skills/github-pr-workflow/references/platform-status.md).

### Handing work across sessions

Two directions of one channel. The discriminator between them is whether the
work is **done** — not how the ask is worded.

- **`session-dispatch`** — `/hcb-dev:session-dispatch`
  Work this session will **not** do, turned into an order for another session to
  **execute** — a build run through `implementation-workflow`, or an
  investigation whose deliverable is recorded tracker state or a verdict. This
  session's numbers, coordinates and settled decisions are the payload, and what
  it did *not* check is named beside them. Settles every slot of
  [`references/order-anatomy.md`](references/order-anatomy.md) and ends in a
  closing act that is never empty. A question is not dispatched at all: that is a
  subagent or a workflow in the session that has it. A master session's own
  orders go out through `wave-dispatch` instead.
- **`session-handoff`** — `/hcb-dev:session-handoff`
  What this session **finished**, in whatever form the result took — code on a
  branch or in a change request, an investigation that changed no files, issues
  rewritten or reclassified, a documentation change. Carries the result, the
  complete list of change requests and issues it touched (each with the state it
  stopped at or what became of it), how to reach the work from the reader's own
  checkout, and a re-read of every number on the forge in full. Two postures:
  answering an order, or unbidden.

### Surveying the backlog

- **`backlog-survey`** — `/hcb-dev:backlog-survey`
  A whole slice of the backlog — a milestone, a label, everything open —
  read in two tiers, wide for the picture and deep for the verdicts
  (`references/issue-currency.md` gives the one form), and verified against the
  code, not against the tracker: each issue ruled current, stale, needing a
  rewrite or unverifiable, with the coordinate that shows it. Reports
  tiers of importance beside the priority the tracker declares — an issue someone already works on,
  by its native status, kept out of the ready ones — the dependency
  graph and critical path, parallel lanes per
  `references/wave-planning.md`, and one recommendation for what to take next.
  A verdict past current on an issue its lanes hold is written beside that
  lane, as what holds the batch until the tracker edit releasing it is made.
  Every such edit — those and the closing hygiene plan alike — it asks you about
  and makes only on your word, item by item through `issue-tracking`. Where the
  slice turns up issues classified outside the mechanism the repository actually
  uses, that plan reaches past the slice: the rest of the repository's carrying
  the same value, closed ones included.
  Once the hygiene you approved has run, it reads back what actually changed and
  hands the layout on: to the session holding the wave ledger where one stands
  over the slice, else to the project's master as an epic it opens over the cut
  you take — the themes it leaves named as further epics that master may run
  beside it, never as masters of their own. A layout of one batch nothing
  holds goes to `implementation-workflow` instead, and carries no epic.
  Titles the session by the slice it surveys, per
  `references/session-naming.md`. Scales by fanning readers out as subagents,
  by the bytes a read costs rather than by the count of issues; its lanes are
  the wave plan's input.

### Fanning work out in waves

A coordinating (master) session that split an epic into batches launches and
collects them with a dedicated pair. A batch is one session's worth of work; a
wave is the set of batches its gate releases — together, or one at a time where
the plan stages them.

- **`master-session`** — `/hcb-dev:master-session`
  The master of a project — one repository, holding its record, its epics and its
  orders; work across several repositories is not a master's. One session per
  project, titled `[master] <PROJECT>` once and never renamed by a skill, running
  any number of epics — none, one or several at once — and standalone orders
  beside them. Its project-level state —
  the authorities you give it, the launch defaults, the landings it has taken per
  base, the epics and orders it runs — lives in the master's record per
  `references/master-record.md`; an epic or an order only narrows those
  authorities. Taking the role, opening an epic and closing one are separate
  procedures in
  [`skills/master-session/references/project-role.md`](skills/master-session/references/project-role.md):
  taking it settles the title, the record and the tree and checks that the
  project has no other master — a session titled like one is left alone only where
  its folder shows another repository, and goes to you otherwise; opening an epic files its umbrella where none
  exists, hangs the epic's own issues under it so the forge counts what is done,
  labels it `epic` per `references/epic-structure.md`, opens its ledger and gives
  it a line in the record; closing one returns the role to whatever else it runs,
  never ends it. A master still keeping its state in its epics' headers takes a
  record per `references/epic-migration.md`. Inside an epic it puts every fork the
  plan will stand on to you first,
  write each answer into the issues it changes, then draw the split per
  `references/wave-planning.md` on those bodies and
  get the user's word on the table — the project's merge authority and the way its
  batches go out settled with it where the record holds none yet, and each wave's
  own issue filed on it, labelled `wave`, with a ledger of its own
  and the wave's issues hung under it per `references/wave-issue.md` — launch
  through `wave-dispatch`, then run the
  loop — answering batch questions only after re-verifying them through a pinned revision,
  accepting returns against the ledger's standing constraints, recomputing what
  an executed tracker edit moved in the slice, keeping the epic's own wave table
  level with every redraw, and opening each wave as its gate clears. Never takes
  a merge itself — that is the batch's, and a landing that arrived some other way
  reaches the batch before anything else is sent. Closes an epic with a final
  comment; an epic it finds without its label gets it on the spot. Work belonging
  to no epic — an issue, an ad-hoc task, or an investigation that outgrew a
  subagent and answers with a recommendation — goes out as a standalone order
  through `wave-dispatch`, a row in the record's `orders`, launched, accepted and
  ruled like a batch, its ground counted with every epic's.
  Reports as `references/report-format.md` and `references/report-blocks.md` fix
  them: a wave report when a wave moves, an ask that blocks work appears,
  something departs from what you approved, a batch is withdrawn or fails, the
  session recovers from a restart — and the final report at the end — each ending in the block that carries everything waiting on
  you, where anything does, while an event that changes nothing for you gets a
  line instead of a report.
  Recovers after a restart from the record and the ledgers before the live registry, resuming a
  batch it launched whose session is gone. It does not
  build batches itself, and hands a change you ask of it to a session that does.
  Its own tree stands detached on the project's default base and moves onto the newest tip
  first in every event, every other base the record carries measured beside it, which is how
  it learns of a landing nobody reported; it
  reads through a pinned revision, and runs anything — tests, a build, a probe — in
  an isolated subagent:
  [`skills/master-session/references/master-tree.md`](skills/master-session/references/master-tree.md).
  Whether the tree may move, and the switch itself, is
  [`skills/master-session/scripts/master-tree.mjs`](skills/master-session/scripts/master-tree.mjs):
  the main checkout is never moved, and another session in the tree, an uncommitted change,
  a commit no remote holds or an operation left half done stops the move rather than being
  stashed, reset or stranded. What landed since the mark its record keeps per base is sorted into
  landings by
  [`skills/master-session/scripts/landings.mjs`](skills/master-session/scripts/landings.mjs):
  the forge names the change request each commit belongs to, so a rebase-merge's commits are
  one landing and a push's commits another.
- **`wave-refresh`** — `/hcb-dev:wave-refresh`
  What can start right now, recomputed rather than recalled: pin and refresh the
  base and read every fact through that ref rather than through a working tree,
  measure the ground that is occupied from four sources at once (the rows of
  every epic's waves and of the record's standalone orders, the live registry, the files every open change request touches,
  the issues the forge shows in progress — one whose slice landed on its epic's feature branch held
  by that branch's diff from the base —, each
  list checked against its own count) and read a zone they disagree about the
  safer way, take the delta in both its halves — what landed since the last pin,
  and what the tracker did since the moment that reading read it, links included:
  the slice's edges read again and set against the graph that reading left in
  the ledger, since no filter by update time sees a link move — a refresh's own
  reading, or a survey's where that one read the whole slice later — then rule
  what clears the ground:
  verdicts per
  `references/issue-currency.md`, where each verdict leaves its batch and how
  the survivors pair per `references/wave-planning.md`. Reports the capacity
  that is actually free against the capacity you asked for, and names what holds
  every batch that is missing rather than filling the number. Differential where
  `backlog-survey` is exhaustive: use the survey where nothing records a point
  to diff from. Writes the pass to the ledger, then hands what you approve to
  `wave-dispatch` — the capacity you named is a ceiling, not the word that
  launches. How the delta and the open requests' files are read, and where the
  graph lives between passes, is
  [`skills/wave-refresh/references/delta.md`](skills/wave-refresh/references/delta.md).
- **`wave-dispatch`** — `/hcb-dev:wave-dispatch`
  Sends each batch — and each standalone order of the master, work belonging to no
  epic, tagged by its standalone title — out the way this session can: started by the master itself
  as a session under it where the host can start one — on the master's model and
  effort, under the profile the host picks by the limits it has left, unless you
  name others (`references/batch-launch.md`) — as a chip where the host offers
  one, or as a pasteable fenced order. Title per
  `references/session-naming.md` (the launched
  session is asked to wear it; what later messages match on is what its start
  report says it answers to), the
  wave order as the prompt: the slots of `references/order-anatomy.md` plus this
  batch's boundaries, fork routing, the master's own coordinates — the record
  first, so the project's constraints reach every order — the start
  report that precedes the build, the status milestones and the return
  protocol. Pins one base for the batches sent out together and again at each step
  of a staged wave, reports held
  batches instead of sending them out, withdraws chips the plan obsoleted, and puts each issue a
  batch takes into Todo before it goes out (`references/status-lifecycle.md`).
  A chip's click stays with you, a launch follows your word on the wave; how
  many batches go out at once is the plan's launch order. The launch reaches you as a wave report, led by whatever the preflight
  had to correct in the layout you approved.
- **`wave-worker`** — `/hcb-dev:wave-worker`
  The receiving side of a batch or a standalone order, governing the engagement around the build: wear the title
  the order's first line carries, re-verify the order's premises before anything
  rests on them, report the scope it found — and the model, effort and
  configuration it runs at — to the master before the first write, move its issues to In progress
  once that report is sent, route "agree first" forks there before building, push statuses with their
  coordinates at the named milestones, finish a landing even where
  another session took it, and close with the return —
  staying engaged until the master accepts. The building itself runs through
  whatever workflow the order names, usually `implementation-workflow`.

### Asking where things stand

- **`status`** — `/hcb-dev:status`
  Where the work stands right now, read again rather than recalled, in whichever
  role the session holds: for a master, its project — the master's record first,
  then every epic the record lists with its open waves and batches — each batch's issues with
  their native status — grouped by
  epic, then the standalone orders it has out; one batch of a wave, or one
  standalone order of a master — its row in the record and its return; or a run
  and its slices on its own — and, given an epic number, that epic's state from any
  session at all, since the ledger lives on the epic; given none, the epics open
  across every owner you reach.
  The role is told by the `[master]` marker, or a title the user set that the
  record names, confirmed against the record — never by a number in the title;
  a master's order by the order's first line, or a title its `orders` row names. Reads the record, the ledgers, the live registry,
  the change requests and the tree; writes nothing anywhere, and names a source
  it could not read — the record or an epic among them — as unread instead of
  printing it empty. The other roles route their "where do we stand" here, and
  a run on its own its first report after a restart, so the shape exists once.
  What it reads for a master is
  [`skills/status/references/project.md`](skills/status/references/project.md);
  for a standalone run — its plan-doc, its slices, whether each request merged —
  [`skills/status/references/run.md`](skills/status/references/run.md).

### Staying current with the plugin

- **`session-plugin-refresh`** — `/hcb-dev:session-plugin-refresh`
  A session acts under the text it was handed at launch, so a plugin that moves
  under it leaves it working from the old copy. This re-reads what is current —
  the skills in use and the transitive closure of the references they name, each
  file whole — and reconciles what the session already did with what those files
  now say. Reports four versions: the one this session is running, the one
  installed, the floor it can diff against, and the one the marketplace's own
  repository carries. Divergences are ranked by what they can still reach and
  each ends in one of four — repaired here, standing from here on, owed to
  someone downstream (a coordinating session's batches are running under their
  own copies), or a decision for the addressee. It installs and updates nothing;
  `/reload-plugins` stays yours.

## Agents

Definitions a skill hands work to through the Agent tool — never commands you type. Each
carries the whole of what it knows in its own file under [`agents/`](agents/), declares the
tools it may use, and reports through a script rather than in prose, so what it found is
checked before anything reads it. An output too long for one call, which Claude Code saves to a
file, each of them reads with `Read` and never through the shell, where it can stop the session
to ask. None of them ends a process, and none searches outside the checkout under review.

- [`agents/findings/verifier.md`](agents/findings/verifier.md) — `hcb-dev:findings:verifier`,
  the one checker: handed a round and a group id, it takes the claim from the store, reads the
  code — never runs it — and records `confirmed`, `unproven` or `refuted` with the evidence it
  read. Launched by `findings-pass` and by the review conductor; the rules for handing it work
  and for letting its verdict stand are [`references/verification.md`](references/verification.md).
- [`agents/review/reviewer.md`](agents/review/reviewer.md) — `hcb-dev:review:reviewer`, the
  review conductor: handed a round id, it plans the round's tasks from the angle catalog
  ([`data/review-angles.json`](data/review-angles.json)) — the angles of each source the round
  was opened with: Claude's, the Codex pass, the security one where asked — launches a finder per angle
  and the Codex pass as a process, groups what they hand in, has each group checked, and builds
  the result. Launched by `claude-review`, `codex-review` and `multi-review`.
- [`agents/review/finder.md`](agents/review/finder.md) — `hcb-dev:review:finder`, one angle of
  one round: it reads its brief, then the change — whole where it is small, a file at a time
  where it is not — and hands its candidates in through the store. Launched by the conductor.

## Shared scripts

A question with one right answer, and a set of wrong ones that look alike, belongs in
code rather than in prose a reader re-derives each time. Each script here answers ONE
question, prints JSON, and is held to what a forge actually sends by a suite under
[`../../tests/suites`](../../tests/suites) in the repository root. They never load into a
session's context — a skill invokes one and reads its answer. A skill spells the path to
one with the placeholder Claude Code substitutes as it loads the skill; a reference, read
verbatim, writes `<plugin root>` instead, and the skill that links it says once what that
name stands for.

- [`scripts/default-branch.mjs`](scripts/default-branch.mjs) — which branch this
  repository treats as its default, and the remote that says so. Asks the remote even
  when the local pointer verified, because a pointer at a ref that still exists is the
  case verification cannot catch.
- [`scripts/resolve-base.mjs`](scripts/resolve-base.mjs) — which remote to read a base
  from, which one a push actually goes to, and whether the ref for a base is CURRENT
  rather than whatever the last fetch left. Refuses where several remotes exist and none
  is preferred: for a read that costs a wrong review, for a push it can publish a branch
  in somebody else's repository.
- [`scripts/worktree-owners.mjs`](scripts/worktree-owners.mjs) — whose is each worktree
  of this repository right now, read from Claude Code's live-session registry. Presence
  only: a live session proves a worktree is in use, and its absence proves nothing,
  because the host leases worktrees to sessions rather than to processes.
- [`scripts/pr-state.mjs`](scripts/pr-state.mjs) — what the forge says about one change
  request and what is outstanding on it: its own enums, the review threads no `pr view`
  field carries, and the drift against its base, measured rather than read off
  `mergeStateStatus`. `mayMerge` is permission, never readiness.
- [`scripts/commit-checks.mjs`](scripts/commit-checks.mjs) — what the two check feeds
  say about one commit, and for a merge commit whether a green head's tree covers it. Keeps `check-runs` and the older commit statuses apart, since a
  reader of one is blind to the other, and answers with a single `verdict` so a caller
  never assembles one out of counts.
- [`scripts/copilot-state.mjs`](scripts/copilot-state.mjs) — whether the automated
  reviewer is expected on this request, whether it has answered the head, and what it
  said. Reads the request the repository's own settings describe, never a list of
  reviewers that a completed review has already emptied, and says so when a bot it does
  not take for Copilot reviewed the head instead.
- [`scripts/copilot-findings.mjs`](scripts/copilot-findings.mjs) — what that reviewer
  actually said on one request, in both of the places it says it, and what is still owed.
  A finding that opened no thread is held by no gate, so reading one half is half a review
  and this says which half it got. Every body goes over whole and uninterpreted — where in
  it the findings sit is the agent's to read — while the threads come with their ledger:
  who spoke last in each, and which are still owed.
- [`scripts/retire-check.mjs`](scripts/retire-check.mjs) — is this branch safe to retire,
  and on which side. The local half and the published half fail separately and are
  answered separately; it reads and judges, and deletes nothing.
- [`scripts/branch-publish.mjs`](scripts/branch-publish.mjs) — the name a branch ships
  under, put on the remote, and the names it used to carry taken off it. **One of the five scripts
  here that act**, because the order of its three steps is the hazard: a rename is refused
  where a request pins the name, the publish is unconditional, and a name comes off the
  remote only after the new one is up. What each push did is read off the remote rather
  than its exit status, so a push nobody waited out is reported as unsettled, never as
  refused.
- [`scripts/ledger.mjs`](scripts/ledger.mjs) — where a coordinating session's ledger
  stands on the epic's issue, a wave's or the issue of the master's record, which of the three it is, whether the next write fits under the cap — in bytes, whatever
  unit the forge's own refusal names — and whether the archives beside it and the index
  naming them agree — and, asked, **another that acts**: writes a ledger the session
  composed, moving the journal's oldest entries into its own archive first where the body is over
  its budget, every write read back; what else may leave stays the session's judgement. `--check`
  reads the text against the ledger's shape, and a comment that lost its ledger marker is counted
  as `stray` rather than read as no ledger. Every marker counts outside code alone: a ledger's, an
  archive's or a section's shown inside a code block or in inline code is an example, never the thing it shows.
  A master's record goes only onto an issue carrying the
  `master` label, and where the project has no tracker `--local` keeps it as a file under
  `$HOME/.claude/plans`, its journal moving into the `-journal.md` file beside it.
- [`scripts/label-write.mjs`](scripts/label-write.mjs) — **the third that acts**: puts labels
  on one issue or change request and takes them off, the names arriving in a JSON file and leaving
  in a JSON body — never on a command line, never through a CLI flag that splits them on commas.
  It refuses a name the repository's set does not hold, since a forge would create it, and says
  from the carrier read back whether the write landed.
- [`scripts/issue-status.mjs`](scripts/issue-status.mjs) — an issue's native status on either
  forge: the statuses the repository offers, each under one key of six, and the one the issue
  stands in — unread, unsupported and no status told apart, each status saying whether it is the
  one GitLab gives an item by itself — and, asked, **another that acts**:
  sets one by key or by name and says from the issue read back whether it landed. A key picks the
  status the forge singles out in its category, else the one carrying that key's name in the
  forge's own default set, and refuses where neither holds — never by position; it never moves an
  issue back across the open ones, nor rewrites a close, nor writes over a status of a category no
  key orders, unless `--back` says so; a name is written
  as named, and only where the issue and the status still stand as the caller read them when it
  says so (`--expect`, `--as`).
- [`scripts/epics.mjs`](scripts/epics.mjs) — which epics are open: every issue carrying
  the `epic` label, across every owner the account reaches — its own by default, any
  author's under owners named, or any author's in the one repository `--repo` names, closed
  ones too on `--state all` (with `--label master`, the master's record) — on the host the checkout lives on rather than the
  CLI's default, and whether the list is the whole set; with `--epic`, one epic's waves. Listing
  a repository by one of the plugin's own labels, it names as `relabelled` any label carrying that
  one's description under another name — a GitLab group's only where no label of the plugin's name
  stands — the label renamed, its issues gone with it.
- [`scripts/issue-slice.mjs`](scripts/issue-slice.mjs) — every issue of a slice with its
  links — parent, children, blockers, closing change requests — one call per page on either
  forge, and whether what came back is the whole slice: unread, short and whole are told
  apart, as are link ends the token cannot see and the link kinds or fields a server
  cannot carry. Bodies and comments stay out of the wide read; `--deep` reads the numbers
  named in full; `--since` reads the slice again against an earlier reading of it and says
  what entered, left, was edited or moved a link — each edge once, the forge's own count of
  link events beside it as a cross-check. `--skip-label` leaves an epic's own structure
  out of the slice it reads. Each line carries the issue's native status where the server has one.

- [`scripts/review-round.mjs`](scripts/review-round.mjs) — the one writer of a round's work
  directory, outside the repository: candidates, groups and verdicts go in only through it,
  each checked against [`schemas/`](schemas/) and refused with the errors that say what to fix,
  and `result` builds the answer no model writes. Addressed by a short round id, never by a
  path; the rules it serves are `references/verification.md` and `references/review-pipeline.md`.


They refuse rather than guess, and a refusal says which question could not be answered —
never "nothing matched".

## Shared references

Guidance more than one skill needs is kept in one place rather than copied into
each — copies drift, and a fix then lands in some of them while the rest go on
saying something else. Each file opens by saying what it owns.

Every skill that links one of these says once that it is read with the `Read` tool: they live in Claude
Code's plugin cache, outside the workspace, where slicing one with `sed` is taken for a write and stops
the run to ask the user. The same line sends an output too long for one call, which Claude Code saves to
a file, to `Read` as well.

- [`references/invariants.md`](references/invariants.md) — how a signal is read,
  and what an authority permits. Fifteen rules that hold wherever a tool, a forge,
  a remote or another session answers: an empty result is not a negative one, an
  unread one is not empty, configuration predicts nothing, a write's exit 0 is not
  what it wrote, an authority narrows and never widens. Read once per run, by every skill here.
- [`references/forge-behaviour.md`](references/forge-behaviour.md) — what a
  forge actually does, measured: which signals lie, when, and what to measure
  instead. Read wherever a skill acts on what a forge reports. A new
  measurement is a row here, never a paragraph elsewhere.
- [`references/base-resolution.md`](references/base-resolution.md) — resolving a
  base branch and its remote without guessing either name. Read wherever a base
  or a remote is resolved.
- [`references/base-delta.md`](references/base-delta.md) — what a base that
  moved brought to the work in flight: where the delta starts, the four kinds of
  consequence it is read for, and who a fork goes to. Read wherever a base is
  taken onto work in flight — a sync, a landing, a slice's cut, an order's facts
  re-verified against a newer tip.
- [`references/review-runs.md`](references/review-runs.md) — how a review is
  waited on — a forge's, or a process started in the background — and how what it
  hands back is read. Read wherever one is waited for, and wherever its answer is read.
- [`references/review-pipeline.md`](references/review-pipeline.md) — a review
  round's shape: the store it keeps, its rungs, who runs what, what each agent's
  outcome becomes, and the coverage and the time it reports. Read by whatever
  opens a round.
- [`references/review-coverage.md`](references/review-coverage.md) — how one source's
  row of that coverage reads: its mark, the model that did the review, and every one
  before it with what ended it. Read by whatever lays the coverage out.
- [`references/agent-concurrency.md`](references/agent-concurrency.md) — how
  many subagents a skill runs side by side, and what Claude Code bounds on its
  own. Read wherever work fans out to subagents.
- [`references/verification.md`](references/verification.md) — the one checker:
  how a candidate reaches it, and when a verdict it made stands. Read by whatever
  has findings checked.
- [`references/branch-naming.md`](references/branch-naming.md) — the shape a
  branch name, a commit subject and a change-request title take. Read wherever a
  branch is named, renamed or landed under its name.
- [`references/branch-publish.md`](references/branch-publish.md) — the act rather
  than the name: renaming, publishing, and taking a name this branch used to carry
  off the remote. Read by whatever renames or publishes.
- [`references/branch-retirement.md`](references/branch-retirement.md) — what
  becomes of a branch once its merge is confirmed. Read by whatever lands work.
- [`references/merge-message.md`](references/merge-message.md) — keeping a change
  request's body true to what is landing, and the message a collapsing merge
  leaves on the base. Read by whatever lands work, before the merge.
- [`references/slice-completion.md`](references/slice-completion.md) — the contract
  a slice *ends* under: the inputs a caller threads in, the outputs a report reads
  back, and what outranks a merge authorization. Read by everything that hands a
  slice on, not only by what completes one.
- [`references/completion-backends.md`](references/completion-backends.md) — what
  each completion mode actually does. Read by whatever executes a completion.
- [`references/feature-branch.md`](references/feature-branch.md) — the branch a set
  of slices shares: keeping it current, and the three cases where any branch takes
  its base by merge rather than rebase.
- [`references/architecture-decisions.md`](references/architecture-decisions.md) —
  the decision protocol: what to ask about, what to act on, and the form a stop
  takes. Read at every planning gate and every stop-and-ask.
- [`references/claude-worktrees.md`](references/claude-worktrees.md) — Claude
  Code's own worktrees and sessions. It describes the host rather than this
  plugin, so it changes on the host's schedule. Read wherever a worktree's
  occupancy decides what may be touched; it answers *whose is this right now*,
  never what another session is doing — and what the host does with the worktree
  an isolated subagent is given.
- [`references/session-prompts.md`](references/session-prompts.md) — the envelope
  shared by every prompt that crosses between sessions. Read by whatever produces
  one; what fills the slots stays with the skill.
- [`references/order-anatomy.md`](references/order-anatomy.md) — what an order for
  another session settles. Read by whatever writes one.
- [`references/order-return.md`](references/order-return.md) — the shape of the
  answer an order asks for, and the acceptance on the way back. Read by whatever
  answers an order and whatever receives that answer.
- [`references/session-comms.md`](references/session-comms.md) — how one session
  reaches another, reads what reaches it, and stays reachable itself. Read by
  whatever contacts another session or expects to be contacted.
- [`references/host.md`](references/host.md) — the host: the capabilities the
  process stands on — start, offer, parentage, send, read, wake, title, run at,
  worktree, archive, keep asks, reparent — how Helmhouse, the desktop app and
  Claude Code itself give each — which listing gives a session's folder among it —
  and what stands in where none does. The one file
  that names a host's tools; no host's session id stands in an order, a ledger or
  a return. Read by
  whatever starts, reaches, reads or archives another session, or puts an ask
  before its person.
- [`references/session-naming.md`](references/session-naming.md) — the names
  sessions are found by — a master's `[master] <PROJECT>`, set once, among them. Read by
  whatever titles a session or coins a batch id.
- [`references/wave-planning.md`](references/wave-planning.md) — splitting an epic
  into batches and waves. Read by whatever partitions work into parallel sessions.
- [`references/wave-ledger.md`](references/wave-ledger.md) — the master's durable
  state: how every ledger is kept — the master's record, an epic's and a wave's — and what
  an epic's and a wave's hold. Read on every event they record, and first after any restart.
- [`references/master-record.md`](references/master-record.md) — the master's record:
  a project's coordinating state — a project being one repository — on one issue labelled
  `master`: its authorities, the epics it runs, the standalone orders it has out, and what
  no epic owns — and how it is found, told damaged or hidden by a renamed label, and filed.
  Read by whatever masters a project, or finds or writes its record.
- [`references/batch-launch.md`](references/batch-launch.md) — how a master session
  starts its batches and standalone orders: the way a batch goes out — a session it starts itself, a chip, a
  pasted order — the model, effort and profile it runs at, the launch record (no session
  id), and when a batch's session is read, woken and archived. Read
  wherever a batch goes out, comes back after a restart, or ends.
- [`references/wave-issue.md`](references/wave-issue.md) — a wave's issue: filed on the
  word that approves its plan, the work hung under it, counted, closed. Read whenever a wave
  opens, takes an issue or closes.
- [`references/epic-migration.md`](references/epic-migration.md) — an epic whose ledger is
  still in format 1, rebuilt once a wave closes and none runs; and a master still keeping its
  state in its epics' headers, which takes a record at once. Read by a master holding either.
- [`references/epic-structure.md`](references/epic-structure.md) — an epic's shape:
  the plugin's own `epic`, `wave` and `master` labels, the umbrella's title and body, and how it
  closes. Read by whatever files, labels,
  closes or lists an epic.
- [`references/report-format.md`](references/report-format.md) — how everything
  reported to you looks: a line or a report, the bold first line counting what
  waits on you, one `##` heading per block, five status circles — 🟢 fine,
  🔵 running by itself, 🟡 your move, 🔴 stopped, ⚪ out of play — and the ask
  block last, each ask with its recommendation first — except under a host that
  keeps a session's asks before you itself, whose rules then govern them in place
  of that block. Read wherever work is reported to you.
- [`references/report-blocks.md`](references/report-blocks.md) — the blocks a
  report is built from, in the order they stand, what each holds, and which ones
  each occasion carries: a wave report from a master, the final report once a
  run is done. Read beside `report-format.md`.
- [`references/issue-currency.md`](references/issue-currency.md) — whether an
  issue is still true of the tree, and the four verdicts that say so. Read
  wherever an issue is surveyed or taken in as the spec of work about to start.
- [`references/issue-links.md`](references/issue-links.md) — when a dependency
  between two issues is written, in the forge's own link and nothing beside it, and
  what stands in where the forge carries none. Read wherever an issue is filed, split
  or found waiting on another.
- [`references/classification.md`](references/classification.md) — how an issue
  or a change request gets classified — the roles in three layers (goal, outcome,
  queue) and how many of each a leaf, a parent and a request carry, against the
  mechanism the user adopted, else against what the repository itself defines and
  actually uses, a stage of work giving way to native statuses where the forge offers
  them — and what to do with one classified outside it. Read wherever an
  issue is classified or a backlog is read by what its tracker declares.
- [`references/label-model.md`](references/label-model.md) — the families this
  plugin proposes — none for a stage of work where the forge offers native
  statuses —, their colours and description form, where their values come
  from, and how a label is renamed or deleted. Read wherever a label set is
  proposed or a label leaves one.
- [`references/label-lifecycle.md`](references/label-lifecycle.md) — when each label
  on an issue or a change request is written, from what, and on which authority:
  filing, taking up, opening a request, re-deriving it before the merge, and
  aligning an issue at its close. Read by whatever does any of those.
- [`references/status-lifecycle.md`](references/status-lifecycle.md) — when the plugin writes an
  issue's native status and on which authority: Todo when the master takes the work, In progress
  when a batch or order starts it, a close as not planned or a duplicate through the status — never
  In review or Done, which the forge sets, and never a status moved back — and what a status read
  says. Read by whatever takes, starts, closes or surveys work.
- [`references/findings.md`](references/findings.md) — how a finding is rated,
  whether it is fixed in the work that found it, whether it is work put off and so
  worth a tracker entry at all, and the closed list of outcomes one can end in. Read wherever a
  reviewer, a step or a completion turns something up; the pass that rules them is
  `findings-pass`, and the tracker operations themselves stay with `issue-tracking`.
- [`references/findings-table.md`](references/findings-table.md) — the one form
  findings take wherever they reach you: a header line saying what was verified,
  a table ranked by severity — 🔴 Critical, 🟠 Important, ⚪ Minor — with a
  verification column on every row, a footer
  totalling the rows by severity and by outcome, and refuted findings named under
  that rather than listed as rows. Read wherever findings are
  shown — a review's report, a run's report, a wave report, a batch's return.
- [`references/fix-reading.md`](references/fix-reading.md) — what reads a fix
  made after a review: which fix goes back to a reviewer — Codex, once a slice —
  before it is pushed, and what the session reads itself.
  Read wherever review fixes are made, before a change request opens and after.
- [`references/forge-docs.md`](references/forge-docs.md) — where a flag, an
  endpoint or a concept name gets resolved on either forge. Read before writing an
  invocation or naming a concept in prose.

## Forge neutrality

These skills avoid assuming a single forge. Where the guidance needs a concrete
command — resolving a base, opening a change request — the GitHub (`gh`) and
GitLab (`glab`) forms are given side-by-side.

One deliberate exception, stated where it occurs: `github-pr-workflow` is
GitHub-specific by design, named per the rule's `<forge>-<artifact>-workflow`
convention; a `gitlab-mr-workflow` twin can be added later. Until it exists,
request-mode completion on GitLab uses the mirrored `glab` fallback in
[`references/slice-completion.md`](references/slice-completion.md).

## Configuration

The plugin has no settings. A batch the master starts itself runs on the
master's own model and effort, under the profile the host picks by the limits it
has left; your word in the conversation names others — for the epic, a wave or
one batch. How many batches run at once is not the plugin's to bound: the host's
own limits on the sessions it starts are.

Inside one session Claude Code bounds subagents itself —
`CLAUDE_CODE_MAX_TOOL_USE_CONCURRENCY` (10 by default) for how many run in
parallel, `CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS` (20) for how many may stand at
once ([environment variables](https://code.claude.com/docs/en/env-vars)). The
plugin's own skills run four subagents at once at most
(`references/agent-concurrency.md`).

## Requirements

**`git` and `jq` are the shared tools** — `git` in every skill but
`dependency-versions`, which touches the package manager and never the repository;
`jq` wherever a tool's JSON is parsed by hand — the shared references on their
`glab` paths.

**An authenticated forge CLI is assumed wherever the work touches a forge**, which
is most of this pipeline — `gh` on GitHub, `glab` on GitLab, never one without the
other. What it buys differs per skill: an issue read, a change request opened, a
squash-merge that git alone cannot see. Where a skill can go on without it, it says
what it loses rather than stopping.

**The plugin's agents** — the review round's and the verifier — need Claude Code v2.1.271
or later, whose agents honour `omitClaudeMd`.

**The `claude` CLI itself** is `session-plugin-refresh`'s alone: it
resolves the versions from the plugin's own manifest, `claude plugin list`, and
the marketplace's git checkout — the last read with `git`, so a marketplace on
any host answers the same way.

**Titling a session is the host's**, and most of this pipeline leans on it
([`references/session-naming.md`](references/session-naming.md)):
`master-session` and `wave-worker` wear the address their wave assigns, while
`implementation-workflow`, `shipping-workflow` and `backlog-survey` name the run
they open. Where the host offers none, the run goes untitled, and what carries
the address is a worktree the session cut for itself
([`references/session-comms.md`](references/session-comms.md)).

Per skill, on top of those:

- **`implementation-workflow`**: whatever the reviewers and the completion it
  drives per slice need — `multi-review` / `codex`, and in request mode
  `github-pr-workflow`. Runs in the main conversation.
- **`issue-tracking`**: the forge CLI — every step of it is a tracker read or
  write. Issue hierarchy, dependencies and native types need `gh` 2.94.0 or
  later, whose `issue` commands read and write them — and on GitHub Enterprise
  Server 3.17 for hierarchy and types, 3.19 for dependencies. `glab` reads none
  of them and links issues only while creating one, so the rest goes through
  `glab api` (`references/forge-docs.md`).
- **`findings-pass`**: the host's subagents, which run `hcb-dev:findings:verifier`, `node` for
  `review-round.mjs`, and whatever `issue-tracking` needs for the tracker search; with no
  tracker to reach it still verifies and shows, saying there is nowhere to file.
- **`dependency-versions`**: the relevant package manager on `PATH`. Its
  Dependabot half is
  [`skills/dependency-versions/references/dependabot.md`](skills/dependency-versions/references/dependabot.md).
- **`status`**: the forge CLI for the ledger, the issues and the repository's
  own identity (`gh` / `glab`), plus `node`, `jq` and `git`; the live session
  registry for presence. It
  writes nothing, and where a forge answers no verdict for a change request it
  says so rather than working around it.
- **`sync-base`**: `git` against the resolved base, plus `node` and `jq` for the
  two resolver scripts and their answers. The forge CLI answers the ladder's rungs
  that ask a forge — the open change request's base, and where changes land — and
  lists the requests targeting this branch; without it each is skipped and said to be.
- **`codex-review`**: the `codex` CLI installed and `codex login` live, plus what
  `claude-review` needs below. The change, and whatever Codex reads of the checkout
  to review it, goes to Codex's model provider.
- **`claude-review`**: `node` and `git`, and the Agent tool in the session that runs
  it; without the Agent tool the round's tasks run in that session itself and nothing is
  checked. The finders and the verifier run as subagents, so their reading spends
  their own context rather than the calling session's.
- **`multi-review`**: what `claude-review` and `codex-review` need — a source that
  cannot run records its own loss in the round, a row of the report — a stop only
  where no source covered the change.
- **`shipping-workflow`**: *some* way to open a change request — a PR/MR driver
  skill when one is installed (`github-pr-workflow` here), otherwise the forge CLI
  directly. Nothing in it is GitHub-only.
- **`github-pr-workflow`**: GitHub specifically — a connected GitHub MCP server
  is preferred over `gh` for reading reviews, but `gh` alone suffices.
- **`session-dispatch`** and **`session-handoff`**: neither reads the repository
  or the forge — they produce text from what the writing session recalls, and the
  verification they call for happens on the receiving side. `session-dispatch`
  reads one thing beyond that: whatever names this session, where the order
  leaves an address to answer at, since the name to write down is the one a
  channel actually shows. A dispatched order does name `implementation-workflow`, so the
  session that receives one needs this plugin installed.
- **`backlog-survey`**: the forge CLI (`gh` / `glab`) to list and read the
  slice's issues; nothing else — the hygiene it proposes runs through
  `issue-tracking` on your word.
- **`wave-refresh`**: `git` against the resolved base — every fact it rules on
  is read from that ref, not from a working tree — plus the forge CLI and `jq`
  for the tracker's delta and the open change requests' files, and the live
  registry for who is still running. It sends nothing out itself; `wave-dispatch`
  does that.
- **`master-session`**, **`wave-dispatch`** and **`wave-worker`**: the host's
  cross-session capabilities — starting a session, or offering a chip where the
  desktop app does, for launching, and, for coordination, Claude Code's live
  registry plus whichever message channel the host offers, addressed by
  name; each degrades along its own ladder where a tool is absent
  (fenced orders instead of chips, a line to the user instead of messages) —
  while a decision stands at its coordinate on the forge whichever of them
  carries the pointer to it. A master starts its batches itself where its host
  can start a session under it; which capability each host gives, and by which
  tool, is
  `references/host.md`. The master additionally uses
  whatever edits an issue comment on the repository's forge — the wave ledger
  lives in one; without a tracker no epic opens, and the master holds standalone
  orders alone, its record a local file (`references/master-record.md`).
  All sides need this plugin installed — the orders name `wave-worker` and
  `implementation-workflow` by identifier.
