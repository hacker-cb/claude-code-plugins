# The master of a project — taking the role, opening and closing an epic, recovering

The procedures that frame the master's loop: taking the role up, opening an epic inside it,
closing one, and coming back after a restart. The record they write is
[`../../../references/master-record.md`](../../../references/master-record.md)'s, an epic's shape
[`../../../references/epic-structure.md`](../../../references/epic-structure.md)'s, its ledgers
[`../../../references/wave-ledger.md`](../../../references/wave-ledger.md)'s.

## The role and what it holds

**One master per project**, holding any number of epics at once — none among them — and the
standalone orders it has out beside them, all in the project's one repository (`master-record.md`,
"Where it lives"). Closing an epic ends that epic, never the role. What
holds for the project — its authorities, its launch defaults, the landings taken per base, the
plugin version, the epics and orders it runs — is the record's; what holds for one epic, that
epic's ledgers. **Authorities are the project's**, in the record's header: an epic's line or an
order's row narrows one for its own work and never widens it.

## Taking the role

In this order — the first three write nothing, and nothing is sent to another session before the
last:

1. **The tracker** — whether the project has one is established against the forge
   ([`../../../references/forge-docs.md`](../../../references/forge-docs.md) names the field),
   never inferred from how the work looks. Without one, the record is the file `master-record.md`
   gives, and no epic opens — its ledgers hang on issues: what was established goes to the user in
   those words, and the role holds on standalone work alone.
2. **The record, found** per `master-record.md`, "Finding it" — read, not yet filed; a damaged
   record is still the record, never a reason to file another, and goes to the user as that
   reference says.
3. **No second master** — another session wearing `[master] <PROJECT>`, or an older master's
   `[master] <epic> — <topic>` or `[master] <epic>` over an epic of this project, where the host can list sessions
   ([`../../../references/host.md`](../../../references/host.md): its listing, else the live
   registry), or a record naming another master, goes to the user before anything is written, this
   session's title included; nothing of that master's is taken over. **A title is a candidate, its
   folder the test** — the one the host's listing of every session gives (`host.md`), read from
   here and never inside its tree ([`master-tree.md`](master-tree.md)). Its checkout's root is the
   nearest directory at or above it holding a `.git`. A root that, both paths resolved (`realpath`),
   `git worktree list --porcelain` lists here is this repository's: a second master, as above. A root
   whose `.git/config`, read with the `Read` tool, names remotes, none of them this repository's
   path on the forge in any URL form, and includes no other file, is another repository's: that
   master is none of this project's and is left alone. Every other candidate — no folder given, no
   remote, a remote naming this repository, an include, a `.git` that is no directory, a project
   with no forge — goes to the user.
4. **The title** — `[master] <PROJECT>`, set once, here
   ([`../../../references/session-naming.md`](../../../references/session-naming.md)). A session
   wearing the old shape with epics of its own renames as
   [`../../../references/epic-migration.md`](../../../references/epic-migration.md), "A master
   without a record", has it — its epics' `master` fields rewritten and their batches told.
5. **The record, written** — filed and written where step 2 answered whole with none; a master
   still keeping its state in its epics' headers takes it per `epic-migration.md`. A record filed
   here is followed by the listing taken again: a second open record beside it is the case
   `master-record.md` sends to the user, and the role goes no further until they settle it.
6. **The tree** — on the project's default base, per `master-tree.md`.
7. **The plugin version** — the record's header holds the one this role reconciled against, which
   starts as the one it is running, resolved rather than recalled
   (`hcb-dev:session-plugin-refresh`).

The authorities and launch defaults are not asked for here: a header holding none has them settled
with the user's word on the first plan or order that needs them. The role then takes what the
user hands it — a body of work to run in waves (below), a standalone order, or nothing yet.

## Opening an epic

As often as the user hands the master a body of work to run in waves, beside whatever runs already:

1. **The umbrella**, in the project's own repository, its work landing there — an epic standing
   in another, or one whose work lands in several, goes to the user rather than into this record
   (`master-record.md`). Where none exists it is filed now (`hcb-dev:issue-tracking`) — on the
   assignment's own authorization where the user named the epic, and on the user's word where they
   named only the work, which is the first thing asked rather than decided. A slice of the backlog
   needs one exactly as a named epic does. **Every issue the epic runs on hangs under it** until a
   wave takes it — the ones there now on that same word, the ones filed later as they are filed —
   per [`../../../references/wave-issue.md`](../../../references/wave-issue.md).
2. **Its ledger**, per `wave-ledger.md`, on the umbrella, before anything else about the epic is
   decided; from here on every event of the epic lands in it before the conversation moves on.
3. **Its shape** — its labels, per `epic-structure.md`.
4. **Its base and completion mode** — the project's default branch and `request` unless the user
   names others; a base the record's header has no landings line for gets one (`master-tree.md`).
5. **Its line in the record**, as `master-record.md`'s `epics` gives it — the epic's issue, its
   title, the link to its ledger, its base (`<remote>/<branch>`) and completion mode (`request`, or
   `local` with its parent branch), always written, the wave running, and any authority the user
   narrows for it — and a journal line.

Then the epic's planning, per the role's own steps.

## Closing an epic

Verify the epic against its ledgers — every wave closed, every batch ended, released, withdrawn or
failed alike, with whatever any of them left standing accounted for; every issue at the end state
the ledger records for it; every deferred fork put back to the user; every mandate met — then
report it to the user as the final report, the run being the epic and the batch sessions it is done
with among what that report leaves — every batch's worktree and every branch no merge took. Write
the ledger's closing line, then close the epic per `epic-structure.md`: its closing comment, and
the issue's close put to the user.

Then the record: the epic's line leaves `epics`, a journal line saying how it ended; a base no other
epic's line or open order names drops its landings line, the default branch's line staying. **The role
stays**: what else it runs runs on, and with nothing left it waits on the user's next ask, its tree
on the default base and its title untouched.

## After a restart or compaction

The record first, before the live registry is even listed — it says who is expected to exist, the
registry only who answers right now:

1. **The record**, found as "Taking the role" step 2 says — a damaged one going to the user — and
   its header's title worn before anything is
   sent: the orders already out address that string. Where the host would not give it — it handed
   back a variant, or a new session took over the role — what answers wins: the record's header and
   every open epic's `master` field are corrected to it before anything else is sent, and the
   batches hear it as the change [`../../../references/session-comms.md`](../../../references/session-comms.md)
   has them announce; batches a replaced session's host started under it stay out of this one's
   reach until reparented under it (`host.md`), an ask put first. Where no record stands, or the
   epics' headers still hold the session fields, the record is taken or finished per
   `epic-migration.md`, "A master without a record", before step 2.
2. **Its epics**, the `epics` section checked against the repository's open epics
   (`master-record.md`, "Finding it"): a line naming another repository's epic goes to the user
   (`master-record.md`, "Where it lives"), never read as this one's; a line whose epic closed with
   its ledger's closing line written leaves with a journal line, and one closed without it is read
   on as running and goes to the user; an open epic the record does not list is reported to the
   user, never adopted unasked. Each listed
   epic's ledger is read, then its open waves' (`wave-issue.md`); an epic in an older shape takes
   its labels (`epic-structure.md`), a ledger in format 1 its rebuild at the point
   `epic-migration.md` names.
3. **The tree**, per `master-tree.md`, before any code is read, for each base the header carries a
   landings line for: what it names as landed since that mark is taken as the loop takes a landing.
4. **The sessions** — this session's children where its host knows them, the live registry for the
   rest — then a re-introduction to every batch and order still engaged, carrying what first contact
   carries: the name this session answers to, the standing plan, and a status request.
   Expectations a ledger or the record lists and neither can see are chased by the comms ladder,
   not assumed dead — a `chipped` row with no session goes to the user as `wave-ledger.md` reads
   it, one holding a launch record is read and, where it stopped, woken per
   [`../../../references/batch-launch.md`](../../../references/batch-launch.md). A header holding
   no launch defaults takes them on the word for the next launch, save for an epic whose line
   carries the launch a migration moved there (`epic-migration.md`).

Then the recovery's wave report, as the role's reporting table gives it.
