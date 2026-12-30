# A source's row — how covered, and by which model

Read by whatever lays out the coverage a review round reports. It owns how one row of the result's
`coverage` reads: the mark its state takes, the model that did the review, and what became of every
one before it. What a gap holds back is [`review-pipeline.md`](review-pipeline.md)'s; the columns
are [`report-blocks.md`](report-blocks.md)'s.

## The state

| state | the row reads |
|---|---|
| `covered` | 🟢 |
| `covered`, the row holding `unanswered` or `switched` | 🟡 `covered by another model`, and why |
| `partial` | 🔴 `partial`, and what it missed |
| `depth` | 🔴 `partial — depth`: the tasks ran with no agents, and nothing was checked |
| `unavailable` | 🔴 `UNAVAILABLE`, with the notice |
| `nothing` | 🔴 `nothing to review` |
| `n/a` | ⚪ `n/a`, with the caller's reason |

**Covered by another model is covered.** The source reviewed the change, on the model the row
names: a Codex pass its second or third model answered is a review by Codex, done by that model. It
is no gap: nothing is held back or run again for it. What this column's circles say to a reader is
[`report-format.md`](report-format.md)'s.

## Who reviewed

Every row names it beside its effort: `model`, the one that answered, and for Codex the level it
ran at, `effort` — on a pass no model answered, the last it ran on. The fields below say how the
review came to that model, whatever the state. Report them as the script answers them, never filled
in from what a task was launched on or from what a model says of itself.

- **`unanswered`** — Codex's runs that gave no answer, in order. The result names each model by its
  `ending`: `refused` by the provider, `no answer`, or `timed out`. Below the table stands a line
  for each: its `model`, `effort`, `ending` and `how`, and `said`, the CLI's or the provider's
  words from their beginning, cut only where they run long.
- **`switched`** — a finder more than one model answered, its `models` in order: Claude Code moved
  it, or the conductor launched it again. The result names the task and the models, and says that
  why is not recorded.
- **`unrecorded`** — finders whose record named no model: "model not recorded" beside the effort,
  the tasks named where others have a model. It changes neither the state nor the mark.

A `task: model` in `model` is the model the conductor launched that task again on, no record of it
having been read.
