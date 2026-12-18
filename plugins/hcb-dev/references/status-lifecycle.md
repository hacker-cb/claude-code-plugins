# Where an issue's status comes from, and who writes it

Read by whatever takes an issue into work, starts a batch or an order, closes an issue with no
change behind it, or reads where an issue stands. It owns when the plugin writes an issue's native
status, on which authority, and what a status read says. The statuses and their keys are
[`forge-docs.md`](forge-docs.md)'s, the forge's own moves [`forge-behaviour.md`](forge-behaviour.md)'s;
an issue's labels are [`label-lifecycle.md`](label-lifecycle.md)'s. It lives outside any one skill
because the master taking work, a batch starting it and a close settling it write the same field,
and every reader of a backlog reads it.

**The plugin makes three moves and no other**: Todo when the work is taken, In progress when it
starts, and the close of an issue no change settled. In review and Done are the forge's own, from a
linked change request carrying a closing keyword: the plugin never writes either, and never moves a
status back. **A status is no evidence of a landing** — what landed is read off the merge and the
ledgers, never off a status.

## Writing one

Every write goes through one script, which reads the issue first, writes nothing where it stands in
the category asked or further on, and reads it back:

```bash
node "<plugin root>/scripts/issue-status.mjs" --number <n> --set <planned|started|not_planned>
node "<plugin root>/scripts/issue-status.mjs" --number <n> --set duplicate --duplicate-of <m>
```

| the answer | what follows |
|---|---|
| `set.result` `written`, `already`, `ahead` | done — the last two wrote nothing, and neither is an error |
| `supported: false` | the forge has no statuses here: nothing is written — the line below |
| `set.result` `unsupported` | this forge cannot take the ask — a duplicate on GitLab: the close goes on without it |
| `set.result` `refused` | not written: named in the report with its `reason`, and the work goes on |
| `set.result` `uncertain` | a write ran and did not read back: read the issue again (`--number <n>` alone) before anything else |
| `read: false` | nothing was read, so nothing was written: named as unread, never as no status |

**The check and the write are two calls**, and the forge offers no conditional write: a move the
forge makes between them is overwritten. So a status is written before any change request is linked
to the issue, and a write is never repeated without a fresh read of the issue.

A status is written only in the repository the work runs in. An issue the work tracks in another
repository keeps the status it has, and the report says so.

## When, and on what authority

| move | when | rides on |
|---|---|---|
| `planned` — Todo | the master takes an issue into a wave or a standalone order | the word that takes its parked reason off ([`label-lifecycle.md`](label-lifecycle.md), *Taken into work*) — the one that approved the plan, or the order |
| `started` — In progress | a batch or a standalone order, at its start, for each issue it settles | its order |
| `not_planned`, `duplicate` | an issue closed with no change behind it | the go-ahead for that close (`hcb-dev:issue-tracking`) — a duplicate naming its original |

Each write stands in the report's `## Without your word` with what undoes it — the status the
issue stood in before, which only the user's word sets back
([`report-format.md`](report-format.md)).

## Reading one

`issue-slice` carries an issue's status on its line as `st` (`<key>:<name>`); `issue-status.mjs
--number <n>` alone reads one. Three answers stay apart: unread — `st` among the slice's
`unavailable`, or `read: false`; no statuses here — `supported: false`; none — no `st` where it is
not unavailable, or `issue.status: null`. **An issue whose key is `started`** — In progress or In
review on GitHub — is being worked on by someone: where no ledger holds it, that is ground the
plugin did not hand out.

## Where the forge has none

A forge, tier or repository without statuses: nothing is written or read, and the report says so
in one line — `statuses: none here (<why>)`, the `why` the script's own.

## A set on a feature branch

A change request into a branch other than the default closes nothing, so the forge moves a set's
issues no further than its own moves reach — In progress, In review — until the request into the
base; they stand there, and the plugin writes nothing to bridge it. A child closed explicitly as its
slice lands (`hcb-dev:issue-tracking`) is a close, not a status write.
