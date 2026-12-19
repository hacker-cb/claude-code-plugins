# Where an issue's status comes from, and who writes it

Read by whatever takes an issue into work, starts a batch or an order, closes an issue with no
change behind it, or reads where an issue stands. It owns when the plugin writes an issue's native
status, on which authority, and what a status read says. The statuses and their keys are
[`forge-docs.md`](forge-docs.md)'s, the forge's own moves [`forge-behaviour.md`](forge-behaviour.md)'s;
an issue's labels are [`label-lifecycle.md`](label-lifecycle.md)'s. It lives outside any one skill
because the master taking work, a batch starting it and a close settling it write the same field,
and every reader of a backlog reads it.

**Through the work's lifecycle the plugin makes three moves and no other**: Todo when the work goes
out, In progress when it starts, and the close of an issue no change settled. In review and Done are
the forge's own, from a linked change request carrying a closing keyword: the plugin never writes
either, and never moves a status back. A stage-of-work label moved onto its status is another thing
— `hcb-dev:label-taxonomy`'s migration, on the user's word ([`classification.md`](classification.md)).
**A status is no evidence of a landing** — what landed is read off the merge and the ledgers, never
off a status.

## Writing one

Every write goes through one script, which reads the issue first, writes nothing where it stands in
the category asked or further on among the open ones — nor, on an issue already closed, in a closed
category it does not stand in, so a close is never rewritten, nor over an open issue's status of a
category no key orders — and reads it back. A key names a
category, and the script picks the status inside it (`set.chosen`) by the rule
`forge-behaviour.md` gives, or refuses where nothing singles one out:

```bash
node "<plugin root>/scripts/issue-status.mjs" --number <n> --set <planned|started|not_planned>
node "<plugin root>/scripts/issue-status.mjs" --number <n> --set duplicate --duplicate-of <m>
```

| the answer | what follows |
|---|---|
| `set.result` `written`, `already` | done |
| `set.result` `ahead` | nothing written, and no error — save where `issue.state` reads closed, the issue closed meanwhile: named, and its batch or order holds on the master; and save on `planned`, where someone moved it on already: the reading below |
| `supported: false` | the forge has no statuses here: nothing is written — the line below |
| `set.result` `unsupported`, `supported` true | this forge cannot take the ask, `reason` saying which — a duplicate link GitLab's statuses do not carry: a close goes on without the status |
| `set.result` `moved` | nothing sent: the issue, or the status named, is no longer where `--expect` or `--as` said the caller read it — skipped and named, and not written again without a fresh read |
| `set.result` `refused` | not written: named in the report with its `reason`, and the work goes on — at a batch's start and as an issue is taken as much as anywhere. Where the category holds several statuses and none is singled out, `set.others` names them in the report, and none is written in their place — `--set-name` guards neither a move back nor a close |
| `set.result` `uncertain` | a write ran and did not read back: read the issue again (`--number <n>` alone) before anything else; still not what was asked, it is named in the report as unsettled — it may land yet — and not written again |
| `read: false` | nothing was read, so nothing was written: named as unread, never as no status |

**The check and the write are two calls**, and the forge offers no conditional write
(`forge-behaviour.md`): a move the forge makes between them is overwritten.
So whatever writes a status — a move of the work, a close, `hcb-dev:label-taxonomy`'s migration —
writes it before any change request is linked to the issue, and never repeats a write without a
fresh read of the issue. A status named rather than keyed carries what its caller read
(`--expect <name|->`, `--as <key>`), so a move made before the script's own read sends nothing.

A status is written only in the repository the work runs in. An issue the work tracks in another
repository keeps the status it has, and the report says so.

## When, and on what authority

| move | when | rides on |
|---|---|---|
| `planned` — Todo | as the batch or standalone order taking the issue goes out | the word that approved the plan, or the order — the one that takes the issue's parked reason off (`label-lifecycle.md`, *Taken into work*), never a fork's answer alone |
| `started` — In progress | a batch or a standalone order, at its start, for each issue it settles | its order: this write, like the label writes `label-lifecycle.md` names, needs no other answer |
| `not_planned`, `duplicate` | an issue the read shows still open, closed with no change behind it | the go-ahead for that close (`hcb-dev:issue-tracking`). A duplicate names its original — one in another repository closes by the CLI, which takes its URL (`forge-docs.md`), not by the status |

Each write is named in the report that carries its move — under `## Without your word` where that
report has blocks, a batch's in its return — with what undoes it: the status the issue stood in before, which only the user's word sets back, and none
where it had none, since a status cannot be taken off ([`report-format.md`](report-format.md)).

## Reading one

`issue-slice` carries an issue's status on its line as `st` (`<key>:<name>`); `issue-status.mjs
--number <n>` alone reads one. The answers stay apart: no statuses here — `st` among the slice's
`unavailable`, or `supported: false`; unread — the slice or the script not read, or a line a note
names as read without its status; none — no `st` on a line where neither holds, or
`issue.status: null`. **An issue keyed `started`** — In progress or In review on GitHub — is being
worked on: by the batch or order whose live row holds it, or by a set of an open epic whose slice
for it landed on the feature branch; by someone the plugin never sent, where neither holds it.

## Where the forge has none

A forge, tier or repository without statuses: nothing is written or read, and the report says so
in one line — `statuses: none here (<why>)`, the `why` the script's own.

## A set on a feature branch

A change request into a branch other than the default closes nothing, so the forge moves a set's
issues no further than its own moves reach — In progress, In review — until the request into the
base; they stand there, and the plugin writes nothing to bridge it. A child closed explicitly as its
slice lands (`hcb-dev:issue-tracking`) is a close, not a status write.
