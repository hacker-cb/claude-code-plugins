---
name: label-taxonomy
description: >-
  Set up or rework a repository's whole label set and relabel what carries it:
  read every label and every issue, change request and discussion that holds
  one, propose the families, classify every carrier in batches, then rename,
  create, edit, relabel and delete on the user's word and verify the result.
  Use when the user asks to introduce labels, restructure or clean up the label
  set, migrate labels to new families, or relabel the backlog as a whole —
  "заведи метки", "перекрои метки", "переразметь issues", "наведи порядок в
  метках", "рефакторинг labels", "relabel the backlog", "set up a label
  taxonomy". Every write waits for two approvals: the set, then the exact plan.
  Not for labelling one issue or one change request as it is filed, split or
  closed (`hcb-dev:issue-tracking`), and not for surveying the backlog for what
  to work on (`hcb-dev:backlog-survey`).
---

# Label taxonomy

A whole label set, reworked in one run: read, proposed, classified, approved, applied, verified.
What each role means and how a set is read is [`../../references/classification.md`](../../references/classification.md)'s;
the families this plugin proposes and how a label leaves a set, [`../../references/label-model.md`](../../references/label-model.md)'s;
when each label is written afterwards, [`../../references/label-lifecycle.md`](../../references/label-lifecycle.md)'s.
Nothing is written to the forge before approval 2, and nothing the approvals did not name.
**Paths**, substituted at invocation — use verbatim: `<plugin root>` is `${CLAUDE_PLUGIN_ROOT}`.

**References** are read with the `Read` tool — never `sed`, `awk` or another shell command: they sit outside the workspace, where such a read is taken for a write and stops to ask. An output too long for one call, which Claude Code saves to a file and answers with that file's path, is read the same way, in parts by `offset` and `limit`: a shell read of it, by `grep` or `cat` too, can stop the session to ask.

## The run's files

One directory per run, under `$HOME/.claude/plans` written out literally, named
`<repository>-labels-<date the run began>` — a new run never reuses an earlier one's — the first line
of its `README` naming the checkout ([`../../references/session-naming.md`](../../references/session-naming.md)). It holds
`snapshot.json`, `set.md` (approval 1), `roles.json`, `rows/<batch>.jsonl`, `plan.json` and
`journal.jsonl`; nothing of it goes into the repository.

## 1. Scope

Always: open issues, and open change requests into the default branch. By default: closed issues.
Merged change requests into the default branch only on the user's word, asked with the count of
them that settled an issue and of those that settled none. Discussions are read, never relabelled.

## 2. Read

```bash
D="$HOME/.claude/plans/<repository>-labels-<date>"; mkdir -p "$D/rows"
L="${CLAUDE_PLUGIN_ROOT}/skills/label-taxonomy/scripts/labels.mjs"
node "$L" snapshot --out "$D/snapshot.json"
```

`read` false is a stop; `complete` false is named in every report after it, and no deletion stands
on it. `unavailable` names what this forge or server does not carry — a parent without hierarchy, a
kind of work without native types, an issue without native statuses. `statuses` says whether the
repository's native statuses were read and whether it offers any: unread is named in the report, and
no move to them stands on it. Then, on the default branch's tree, find every file that names a
label or a family's prefix — workflow conditions, labeler and release configuration, triage
policies, permission wildcards (`git grep -F -f <file of names and prefixes> <remote>/<default>`)
— and the project's own section on labels, if it has one, with its history.

## 3. Approval 1 — the set

Write `set.md`: per family its prefix, role and colour; per label its name, colour, description,
and a line each for **when to apply** and **when not**; the renames, the deletions, and every
label kept as is. The families and values come from `label-model.md`, the values from this
project's issues and tree. Name the files that key on a name the set changes.

**A family meaning a stage of work** — read by what its labels mean, not by their prefix
(`classification.md`) — moves to the native statuses where the snapshot reads them offered: `set.md`
gives each of its labels the one status it means, named exactly as the snapshot's `statuses` list it,
and puts the family in the deletions — save a label that something outside the run's scope holds, a
discussion or a carrier with a `skip` label among them, or that its GitLab group passes down: that one
stays, and so does a label meaning no status offered here, `set.md` saying which and why. This run sets the statuses of issues only: a change request holding one of the labels loses it
with nothing in its place, and `set.md` counts them. Check the set's part
of the plan before showing it — `create` and `edit` alone, the deletions waiting for the rows that
take each label off (step 6):

```bash
D="$HOME/.claude/plans/<repository>-labels-<date>"
L="${CLAUDE_PLUGIN_ROOT}/skills/label-taxonomy/scripts/labels.mjs"
node "$L" check-set --snapshot "$D/snapshot.json" --plan "$D/plan.json"
```

`ok` false is fixed before the ask. The ask shows `set.md` whole — a page or a file, never a
summary — and the approval covers that file as it stands.

## 4. Classify

Write `roles.json` from the approved set — per family the count a leaf, a parent and a change
request take (`classification.md`), `skip` the labels whose carriers stand outside the roles
altogether (`wave` and `master`, each where the set gives the name no role), `nativeKind` and
`nativeTypes` where the repository runs the kind of work as a native type, `parentLabel` where
the server carries no hierarchy — the format is in the script's header. A stage family moving to
statuses is no family there, and no batch's to judge: step 6 moves it.

A carrier holding a `skip` label is left out of the batches and gets no row. Split the rest of the
carriers in scope into batches small enough that each is read whole, and give each to a subagent,
paced as
[`../../references/agent-concurrency.md`](../../references/agent-concurrency.md) says, with:
`set.md`, `roles.json`, its own list of numbers, and the one file it writes, `rows/<batch>.jsonl`
— never another. Each carrier in a batch gets one row, `{"kind", "number", "add", "remove", "why", "sure"}`,
`add` and `remove` its change from what it carries now, empty where it stays. What it reads:

- an issue — its body and every comment;
- a closed issue — the change that settled it, read as a change request's labels are read;
- a change request — its title, body and the files it changes, `scope:` from the files;
- a merged change request that settled issues — the union of their labels, checked against its
  files.

Once every batch is back, the rows are checked for coverage of the scope step 1 settled — each
carrier in it exactly once, `--population` a list of `open-issues`, `closed-issues`,
`open-requests`, `merged-requests`:

```bash
D="$HOME/.claude/plans/<repository>-labels-<date>"
L="${CLAUDE_PLUGIN_ROOT}/skills/label-taxonomy/scripts/labels.mjs"
node "$L" check-roles --snapshot "$D/snapshot.json" --roles "$D/roles.json" --rows "$D/rows" --population "<scope>"
```

`missing` goes back to a batch; `extra` — a row for a carrier outside that scope or carrying a
`skip` label — is taken out; `twice` and `unreadable` are fixed in the file that holds them.

## 5. Doubts

Every row with `sure` false goes to a second subagent that has not seen the first verdict, with
the same material. Where the two agree, that row stands; where they do not, the carrier goes to
the user with both readings.

## 6. Approval 2 — the exact plan

Fold the rows into `plan.json` beside the set's part — one `relabel` row a carrier that changes —
and, for a stage family moving to statuses, `stages` — the status `set.md` gave each of its labels —
and a `status` row for each issue holding one, naming the label, with the label in that issue's
`remove`. An issue holding two of them goes to the user; one whose status the snapshot left unread
keeps its label, and the label stays in the set. Check both:

```bash
D="$HOME/.claude/plans/<repository>-labels-<date>"
L="${CLAUDE_PLUGIN_ROOT}/skills/label-taxonomy/scripts/labels.mjs"
node "$L" check-set --snapshot "$D/snapshot.json" --plan "$D/plan.json"
node "$L" check-roles --snapshot "$D/snapshot.json" --roles "$D/roles.json" --plan "$D/plan.json"
```

Each `violations` entry is fixed, or named in the ask as the reason it stands; `bothWays` is read
for a native type and a label that disagree. A `status` problem on an issue closed, or standing
further on than its label, drops that row and keeps the label's removal; on one a change request is
linked to, or whose linked requests are unread, drops the row and the removal both, and the label
stays in the set; on one standing in the same category under another status, or in one no category
orders, the issue goes to the user. `closes` lists the open issues a status of a closed category
will close, each named in the ask, as is each of `notes`. The ask, per
[`../../references/report-format.md`](../../references/report-format.md): the counts per operation,
the order they run in (renames, creates, edits, statuses, relabels, deletions), the files that key on a
changed name and the change to each, the carriers the user settled — and the whole table as a page
or a file. An automation run on a label put on or taken off — a workflow, a webhook, a triage
policy — fires on each relabel: say which, and how many times.

## 7. The project's files

Every file step 2 found keying on a changed name or prefix changes to the new ones, and a section on
labels in the project's documents shrinks to the concept (`label-model.md`) — one change, handed to
`hcb-dev:shipping-workflow` through the Skill tool. It lands before step 8 writes anything: an
automation still keyed on an old name misses what the run does. Where it waits on a merge, so does
the run.

## 8. Apply, then verify

```bash
D="$HOME/.claude/plans/<repository>-labels-<date>"
L="${CLAUDE_PLUGIN_ROOT}/skills/label-taxonomy/scripts/labels.mjs"
node "$L" apply --snapshot "$D/snapshot.json" --plan "$D/plan.json" --journal "$D/journal.jsonl" \
  | tee "$D/applied.json" | jq -e '.applied' >/dev/null || exit 0   # stopped: read applied.json
rm -f "$D/after.json"   # a verify never reads an earlier snapshot
node "$L" snapshot --out "$D/after.json" | jq -e '.read and .complete' >/dev/null \
  && node "$L" verify --snapshot "$D/after.json" --approved "$D/snapshot.json" --plan "$D/plan.json"
```

`stopped` names the step and why: fix the cause on the forge, then run `apply` again over the same
journal — it skips what is done. A step `uncertain` sent a status that did not read back: the run
over the journal reads it again and never resends it, stopping there until it lands or is set by hand. A plan changed is a new plan: approved again, over a new journal. A step `skipped` — a carrier whose labels moved since the snapshot, an issue
whose labels or status did, or whose status moved back after its row, which keeps its stage label, a
label something still holds — is named in the report with what it would take; it is not retried on its
own. `verify` answering `ok` true over a `complete` snapshot is the end of the write; its `kept` names each
stage label apply left on an issue short of its stage, and a deletion only those hold back — reported beside the skipped steps.

## 9. Tell the epic

Where an epic of this repository is running ([`../../references/epic-structure.md`](../../references/epic-structure.md)),
its master session is told the set changed and which names moved.

## After a restart

The run's directory is the state: `set.md` approved or not, the rows present, `plan.json`, the
journal. The approvals the conversation lost are asked again — a file on disk is not a word.

## Reference files

| file | read it |
|---|---|
| [`../../references/invariants.md`](../../references/invariants.md) | once, before the first answer a script or the forge gives |
| [`../../references/forge-docs.md`](../../references/forge-docs.md) | before writing an invocation this skill does not spell out |
| [`../../references/issue-links.md`](../../references/issue-links.md) | before a parked reason is turned into a link |
