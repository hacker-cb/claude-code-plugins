# A review round — how one runs, and what it hands back

Read by whatever opens a review round. It owns the round's shape — the store, the rungs, who
runs what, what each agent's outcome becomes — and the coverage the round reports. The checker,
and when a verdict it made stands, are [`verification.md`](verification.md)'s; the table the
findings reach a reader in is [`findings-table.md`](findings-table.md)'s.

## The round

A round reviews one change: base → working tree, every tracked file, as it stood when `init` opened
it. Commits and uncommitted edits are both in it; an untracked file is not, and is named in a
`coverage-warning`. Everything the round holds lives in a store outside the repository that only
`review-round.mjs` writes, addressed by the id `init` prints — never by a path.

**While a round runs, the tree does not change.** A verdict reads the working tree, and one that
read a file edited since `init` is flagged in the result as read on a tree the finders did not see.

**The agents only read because they are told to.** No sandbox holds them: what a finder or the
checker may run is what the session's permission mode lets through. Codex's CLI holds its pass to
the tree and `--read-dir`, and sends the change and what it reads there to its model provider. A
round over code nobody here wrote, or sending a checkout to Codex, is the user's call.

## Running one

1. **Scope.** The base is the one a caller hands down, refreshed, or what
   [`base-resolution.md`](base-resolution.md) resolves, taken as that reference says; where none
   resolves the round does not open. The working tree alone takes `HEAD`. The rung is the
   caller's, `medium` where none is named. The language is the one the report is written in.
2. **Open it**, with the entry's own sources — `claude`, Claude's finders, one agent per angle of
   the rung; `security`, one agent, opened only where the caller asked for it; `codex`, one pass of
   the Codex CLI at the rung's level for it — a narrowing, `--narrow "<a path, or a focus>"`, where
   the caller gave one; a Codex model or level it named, as `--codex-model` and `--codex-effort`;
   each directory outside the tree it named, an SDK, as `--read-dir "<path>"`. First, since `init`
   fixes the snapshot: an untracked file `git ls-files --others --exclude-standard` names that
   belongs to the change is offered `git add -N -- '<path>'`, the path single-quoted and a quote in
   it written `'\''` — offered, never run; one left out is a gap every row reports, and untracked
   files that are no part of the change are none, whatever `init`'s `coverage-warning` counts. A
   round with nothing to review ends there.

   ```bash
   node "<plugin root>/scripts/review-round.mjs" init --mode round --base "<base>" --rung "<rung>" --sources "<sources>" --language "<tag>"
   node "<plugin root>/scripts/review-round.mjs" add --round "<round>" --source noticed < "<candidates JSON>"
   ```

   The second line is for candidates the caller already holds — noticed while working, carried
   from an earlier pass — each with its verdict where one was made.
3. **Launch the conductor**, `hcb-dev:review:reviewer`, prompted `round <id>` alone —
   `run_in_background: false` where offered — and wait for it, or for its completion notice where
   the call comes back at once; the result is never read while it runs. One stopped by a model's
   limit is launched once more on another model, and resumes the round. Asking for it is the
   entry's to do: a rule admitting subagents only on a skill's ask is met by it.
4. **Read the result** and report from it — *Reading the result* below. A refusal from a
   conductor that stopped the entry finishes. Tasks it names as running: `wait --for tasks
   --expect` them, each call at the Bash tool's maximum timeout, until they answer or
   `since_start_s` passes an hour, then `status --state unavailable` for each still pending, the
   stop in the note. Then `merge`, each candidate no group holds, save an `unreachable` one,
   grouped alone (`units`, or `units --append` where a grouping exists), and `result` again. The
   findings go in as far as checked, their source's row `partial` with why, whatever `coverage` says.

The conductor launches Codex and one `hcb-dev:review:finder` per angle, groups what they hand in,
has the severe groups the budget reaches checked by `hcb-dev:findings:verifier`, and builds the
result. **A round already under way is resumed**, starting only what the store still lacks.

**Without agents.** Whoever should launch agents and has no Agent tool does the round's tasks itself,
each command below a call of its own, on a plan made with `--depth`: the Codex pass first, where the
plan has one; each finder task's brief, the change, and the code under the brief's `checkout`,
searched there and not in a saved diff, its candidates handed in through `add`, an empty list where
there are none; the `wait` for the Codex task, as step 4 has it; `merge`, `units`, `queue`, which
checks nothing here and lets a carried verdict stand; and `result`.

```bash
node "<plugin root>/scripts/review-round.mjs" plan --round "<round>" --depth
node "<plugin root>/scripts/review-round.mjs" codex --round "<round>"   # with run_in_background: true
node "<plugin root>/scripts/review-round.mjs" brief --round "<round>" --task "<task>"
node "<plugin root>/scripts/review-round.mjs" diff --round "<round>" --number "<n>"   # a large change; a small one whole, without --number
node "<plugin root>/scripts/review-round.mjs" show --round "<round>" --number "<n>"   # where the angle needs it: the file before the change, unless it was added
node "<plugin root>/scripts/review-round.mjs" log --round "<round>" --number "<n>"   # where the angle needs it: its history
node "<plugin root>/scripts/review-round.mjs" wait --round "<round>" --for tasks
```

## The rung

`high` buys breadth — more angles, more candidates per angle, and Codex a level higher. An entry
weighing risk takes `high` where the change reaches past itself (public interface, shared helper,
config, schema, wire format), cannot be walked back (it writes, migrates, publishes, or persists a
format someone else reads), meets input whose shape you do not control, has nothing else checking
it, removes a guard, an error path or a test, or touches paths the project marks sensitive; anything
else, mechanics with no behaviour change among it, stays at `medium`. Size is a signal, never a
threshold: ask what the change could conceal, not how big it is. The rung's angles and numbers are
data in the plugin's angle catalog, read by `plan`, never chosen by the one running the round;
Codex's model and its ladder come from Codex's own catalog. For more than `high` buys, or where a
round reads thin for the ground the change covers, offer the user the built-in `/code-review` at
`xhigh`, `max` or `ultra`, typed by them, with the range spelled out as `<base>...HEAD` and the
narrowing where there is one; never launch it.

## What an agent's outcome becomes

| outcome | the task's status |
|---|---|
| it handed in, and said so | what the store holds — `covered`, or `partial` where every anchor it gave missed the change or it recorded a read it was refused |
| it stopped on its turn limit after handing in | what it handed in stands; `partial` |
| it returned without handing in | one reminder; still nothing — `partial` |
| a model's limit | launched again on another model, named in the status; failing again — `unavailable` |
| the account's limit | `unavailable`, the notice in the status |
| Codex answered nothing, for a limit or a failure the script knows | where its watchdog has time left, the pass runs once more on the next model the catalog lists, both named in the status whatever ends it — the second's sandbox refused among them; still nothing, or not in time — `unavailable`, what the CLI said last or the watchdog in the status |
| the provider refused the Codex pass under its own rules, on either run, or it ended in a way the script does not know, which may be a refusal | `unavailable`, the CLI's words quoted in the status; never sent to another model, by the script or by hand — whether to ask for the access a refusal names is the user's |
| Codex did not confirm its sandbox holds the pass to the tree | never run — `unavailable`, what the CLI showed in the status |
| a verifier stopped by a model's limit | launched again on another model; failing again, its group reads `not measured — failed` |
| it was never launched, or never returned | `partial` for its source, the task named — `unavailable` where no task of that source answered |
| no agents at all | `depth` for the finders' source |

A source's candidate anchored where the change has nothing — a file the round does not carry,
a line past a file's end, an untracked file — is dropped and named, and its task carries a
`run-warning`; a task every anchor of which missed the change reviewed something else, and reads
`partial`. A `noticed` one is kept, marked `unreachable`, and reaches the result unchecked.

## The coverage it reports

One row per source, as covered as its least covered task:

| state | the row reads |
|---|---|
| `covered` | 🟢 |
| `partial` | 🔴 `partial`, and what it missed |
| `depth` | 🔴 `partial — depth`: the tasks ran with no agents, and nothing was checked |
| `unavailable` | 🔴 `UNAVAILABLE`, with the notice |
| `nothing` | 🔴 `nothing to review` |
| `n/a` | ⚪ `n/a`, with the caller's reason |

**What a gap stops.** A round holds the work back only where no source it ran covered the change
whole, or one the caller asked for by name did not. Any other gap — a finder out of turns while
another source covered the whole change — still reads red and travels on as `uncovered`.

Any other `coverage-warning:`, and a `run-warning:`, in the result's `warnings` is read as
[`review-runs.md`](review-runs.md)'s *Reading it back* reads it.

## Reading the result

```bash
node "<plugin root>/scripts/review-round.mjs" result --round "<round>"
```

What `result` holds besides the coverage above — the findings, the refuted, the warnings — is
read as `verification.md`'s *Reading the result* reads it; a finding's `found_by` names every
source that reported it, and Codex's row names the model and level it ran at. Report it as
`## Review coverage` from `coverage` — a row per source the round was opened with, with the
round's base, its file count, its rung and its `time_s`, then a last row, `round`, from `timing`:
`wall_s` its time, `checks <check_s>` its result — and `## Findings` laid out
by `findings-table.md`, `verified by verifier` where any check ran. A finding's text is its
finder's, in the round's language: pass it on as written.
