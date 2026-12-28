---
name: shipping-workflow
description: >-
  Take one finished slice to completion — local review across every reviewer, the
  fixes it turns up, a coverage check, then completion by mode: merged locally into
  its parent branch, or an open change request. Use it when the user says to ship,
  finish, open a PR or MR, get this merged, or merge it locally without a PR; and
  use it unprompted the moment a piece of work is complete, verified, and
  committable. Request mode hands the final step to a change-request driver
  (`hcb-dev:github-pr-workflow` on GitHub); local mode merges into the parent
  itself. Prefer it over the PR driver when finished work has not been reviewed
  locally yet — entering the driver directly skips the reviewers and the coverage
  gate this skill enforces. For work not yet built — a task or issue to implement
  from scratch — start from `hcb-dev:implementation-workflow`, which calls this
  skill per slice. Not for work still in progress; where a project forbids
  committing or change requests, it still applies and names the step it skips.
---

# Shipping workflow

Read [`../../references/invariants.md`](../../references/invariants.md) first: the
gate below, the fixes and the completion all turn on reading an answer for what
it says.
**Paths**, substituted at invocation — use verbatim: `<plugin root>` is `${CLAUDE_PLUGIN_ROOT}`.

**References** are read with the `Read` tool — never `sed`, `awk` or another shell command: they sit outside the workspace, where such a read is taken for a write and stops to ask. An output too long for one call, which Claude Code saves to a file and answers with that file's path, is read the same way, in parts by `offset` and `limit`: a shell read of it, by `grep` or `cat` too, can stop the session to ask.

Finished work completes automatically. Do not ask for confirmation **about the steps below**;
the coverage gate is the one exception in the shared front half, and local completion (step 7)
adds its own, mode-specific: a stop before merging into the default branch, and the
consent-gated post-merge offer. **Completing is not merging** — `merge-auth` decides the merge,
and in `request` mode its default drives the change request to ready and waits there for the
addressee. Work counts as ready once the change is complete and verified — tests pass, or the
behaviour is confirmed — and the tree is committable.

This skill runs either standalone (a bare "ship this" on finished work) or as the per-slice step
`hcb-dev:implementation-workflow` calls. Either way it is a skill, not the host's workflow tool:
a rule limiting workflows or subagents to what the user or a skill asks for is met by the
invocation and by the skills this one calls. Steps 0–6 are identical in both **completion
modes** — `local` (merge into the parent, no forge) and `request` (a change request) — because
the mode is read only at step 7. Driven by the orchestrator, the caller threads the completion
signals as invocation prose: `mode`, `parent`, `diff-base`, `issues`, `merge-strategy` and
`merge-auth`, and beside them the findings its work left unfixed, for step 4. Standalone the
signals default, by the ladders in
[`../../references/slice-completion.md`](../../references/slice-completion.md) — mode ending at
`request`, and `merge-auth` off the same ladder addressed to the user: a phrase asking to ship,
finish or complete the work settles the mode and authorizes no merge, where one about the merge
itself does. Entered on its own, this session also titles itself — the session, not the branch
of step 0 — per
[`../../references/session-naming.md`](../../references/session-naming.md).

0. **Normalize the branch name** — rename an auto-generated or placeholder name
   (a host session's `claude/…`, a `wip`) to the shape in
   [`../../references/branch-naming.md`](../../references/branch-naming.md),
   **first and in both modes**. Without `--publish` the call below writes to no
   network and asks no forge, which is what lets it run here:

   ```bash
   NEW="<the name from branch-naming.md>"
   node "${CLAUDE_PLUGIN_ROOT}/scripts/branch-publish.mjs" --new "$NEW"
   ```

   Read `branch.ships`, not `$NEW`: a second worktree standing on this branch refuses the
   rename, and so does a worktree listing that could not be read. Carry the name renamed away to
   step 7 as `old-name` — what stands published under it is read there, by whoever can reach the
   remote.
1. **Refresh the base** — what this work is ranged against and lands on: the threaded
   `diff-base` and `parent` where a caller handed them down, otherwise what the ladder in
   [`../../references/base-resolution.md`](../../references/base-resolution.md) resolves. Fetch
   whichever of them a remote actually carries — an orchestrated slice's `parent` is often a
   feature branch that exists nowhere else. Fetch **here**, since the sweep below is already a
   consumer of it and every later step is too. **Both modes**: what local completion promises is
   that it writes to no network, and a read leaves that promise intact.
2. **Commit the change first**, new files included — the review reads tracked
   files only, so a new file never added is outside it, and step 7 lands commits,
   not the working tree. Where the project forbids committing yet, say so: its new
   files reach the review only as the review offers them, through a `git add -N`
   that is the user's to run.

   **Sweep what the change orphaned.** Take the old name — field 2 of each `D` or `R` row — of every
   path the whole range deletes or renames, from step 1's `diff-base`: `git diff --name-status
   <diff-base>...HEAD` first and alone, the call that fails where no merge base exists; `git log
   --name-status --diff-filter=DR --format= <diff-base>..HEAD` for a path the range created and then
   renamed or deleted; `git diff --name-status --cached` and `git diff --name-status` for what is not
   committed, apart, as one against `HEAD` collapses a rename staged and renamed again. Pipe the
   names, deduplicated, into one `git grep -F --untracked -f -`, skipped when there are none; every
   file type, config comments and docs included, vendored roots excluded with `:(exclude)` pathspecs.

   Rule on each hit before touching it: a migration path, a compatibility alias, a
   test asserting the old name and a changelog entry are all still true. A tracked
   generated file is fixed by re-running its generator. Run this again whenever a
   later step deletes or renames something of its own.

   Where the change alters a process the repository *documents*, there is no name
   to search for: re-read the files describing how the repository works rather
   than what its code does, and correct what the change made false — under
   [`../../references/architecture-decisions.md`](../../references/architecture-decisions.md)
   §4, which governs any sentence reporting how something is configured.
3. **Land the branch on `parent`, before anyone reads it** — on the **ref** step 1
   refreshed, `<remote>/<parent>`, or the local branch where no remote carries one.
   The bare name is a destination, not a tip (`slice-completion.md`): land on it and
   the slice sits on whatever that branch is behind by. **Both modes** — the write
   is local, and publishing a rewritten history is step 7's driver's.

   Rebase by default; merge where
   [`../../references/feature-branch.md`](../../references/feature-branch.md) puts this branch
   in one of its merge-never-rebase cases, and where that cannot be read, ask. Before landing,
   fix the points [`../../references/base-delta.md`](../../references/base-delta.md) reads
   from, against the parent's ref — not `diff-base`, which step 1's fetch may already have moved.

   Landing re-cuts the slice, so `diff-base` moves to the tip landed on
   (`slice-completion.md`); step 4 gets the moved value.

   **Then read what landing brought, per `base-delta.md`, and run what the project runs**
   on the integrated tree, committing what that takes — what the base moved past leaves no diff
   for a reviewer to find, and a rename it made is step 2's sweep over again, this time over
   `parent`'s range. A conflict needing a real decision is an architectural fork
   (`architecture-decisions.md`): stop and ask.
4. **Local review** — once a slice: one handed back by step 7 for a conflict keeps its round,
   and the resolution goes to step 5's reading. Hand off to the `hcb-dev:multi-review` skill. When a
   `diff-base` was threaded in (an orchestrated slice), pass it — as step 3 left
   it — as the explicit base so the review covers *this* slice's range, not the cumulative feature
   diff. Standalone, `multi-review` resolves its own base. Hand it as well the
   findings this work noticed and left unfixed — a caller's threaded in, and the
   ones this session turned up — each with its verdict where one was made: the
   round checks them beside its own, and what it rules on them takes the exits
   step 5 gives any finding. Every source `multi-review` opens runs, the round's
   agents included; a source left out on account of a rule about subagents is a
   row in the gate below, never a judgement call made here.
5. **Apply the fixes, then commit them** — that skill reports, it does not fix.
   A finding on the code this change wrote is not weighed against scope: it is
   in-scope work. Scope is the question only for one about anything else the
   reviewers read, and the test in
   [`../../references/findings.md`](../../references/findings.md)
   settles that one, carries the exits a finding of either kind can take, and owns
   the commit a fix outside this change's own scope takes. One exit is this skill's
   own: where the fix is a product or design call, stop and ask rather than
   deciding it here. A reported stale reference is step 2's sweep over again, not
   a list of lines to edit — the finding is what one reviewer happened to see.
   Do not complete with findings left unresolved — and do not leave the
   fixes sitting uncommitted: step 7 lands *commits* (a local merge takes what is
   committed; in request mode the driver's rebase with `--autostash` carries an
   uncommitted fix straight past the change request it was meant to be in).

   **A fix answers its finding and stops.** Hardening that no finding asked for, a
   guard against a case no reviewer raised, a second check over what the fix
   already closed — none of it rides in on the fix. Each is a change of its own
   and takes the route anything incidental takes (`findings.md`): the conditions
   there, then its own commit or the report.

   **Then put the fixes through
   [`../../references/fix-reading.md`](../../references/fix-reading.md)**: it says
   which fix a reviewer reads again and how often a slice's may — never a second
   full round. Step 7's driver reads the fixes its own loop makes by the same file.
6. **Check the coverage** — the gate below, over the round and any reading after it.
7. **Complete the slice by mode** — the contract is `slice-completion.md`'s and the mechanics
   are
   [`../../references/completion-backends.md`](../../references/completion-backends.md)'s. `local`
   merges the slice into its `parent` with git alone, no forge and no network
   write;
   `request` hands to the forge's change-request driver
   (`hcb-dev:github-pr-workflow` on GitHub), passing `parent` as the base plus
   `merge-strategy`, `merge-auth` — the authorization with the addressee it
   names, never the value alone — `issues`, and `old-name` where step 0 renamed.
   Nothing in steps 0–6 changes with the mode. Standalone, the run closes once this
   step is done with `hcb-dev:findings-pass` — invoked through the Skill tool — over
   whatever it surfaced and left unfixed; driven per slice, that rides `incidental`
   to the caller instead, and in a wave's batch the return carries it unruled
   (`hcb-dev:wave-worker`).

## The coverage gate

The review reports what each source actually covered, the status already classified. A gap is
**actionable** only where [`../../references/review-pipeline.md`](../../references/review-pipeline.md)
says it holds the work back (*What a gap stops*). Every other gap, `n/a` among them, is said out
loud every time and carried as `uncovered`; it does not stop the ship.

With no actionable gap, go straight to completion, no confirmation needed. **With an actionable gap, stop
before completing**: a report ([`../../references/report-format.md`](../../references/report-format.md),
[`../../references/report-blocks.md`](../../references/report-blocks.md)) whose
`## Review coverage` names the gap and whose blocking ask passes on whatever the review says
would close it; complete only once the user says to. This holds in **both modes** — a *local* merge with a reviewer
silently missing is as unreviewed as a change request would be, the gate being mode-blind because
the danger is. Under `implementation-workflow`'s autonomous run this stop is one of its
legitimate interrupts, not something the autonomy waives.

Every stop this skill takes — this gate, a `Critical` or `Important` finding still open after its
fix, step 7's default-branch merge, several remotes with none preferred — carries your recommended option
**first**
([`../../references/architecture-decisions.md`](../../references/architecture-decisions.md)).

A project's own rules outrank this one: where the repository says to commit straight to a branch,
or not to commit until asked, or not to open change requests at all, follow that and say which
step you are skipping and why. Where such a rule fights what the work needs, flag it and go on
following it (§3 there) — except where it blocks correct work outright: a rule forbidding the
commit a required fix needs leaves nothing to complete.
