# The wave order — the text a batch or a standalone order's session is started with

Written by `hcb-dev:wave-dispatch`, one per batch of a wave and one per standalone order of the
master, and carried as the first prompt of a session the master launched, as a chip's prompt, or
as a fenced block the user pastes
([`../../../references/session-prompts.md`](../../../references/session-prompts.md)). The
slots marked *by way* differ with the carrier, those marked *by kind* between a batch and a
standalone order; every other slot is the same in all of them.

Every slot is
[`../../../references/order-anatomy.md`](../../../references/order-anatomy.md)'s;
the wave adds boundaries, the master contact, the reporting protocol, and the
master as the addressee of the merge authority.

**The receiver reads this text, not the references** — it carries this plugin, the
order naming its skills by identifier, but this text is what it reads before any of
them. That is why the closing steps spell themselves out instead of pointing, and why
rules stated elsewhere in this plugin are restated here in full: the duplication is
the delivery mechanism, not drift. The host's specifics are the one exception: the order names
what to do, and `hcb-dev:wave-worker` takes the receiver to
[`../../../references/host.md`](../../../references/host.md) for how its host does it.

```text
<By kind — Batch `<epic>/<id> — <topic> (<issues>)`, wave <n> | Order `<tasks |
nickname> — <topic>`, standalone>, dispatched from its master session —
you did not do this work; this is your task: <the ask, in one line>. Act per
hcb-dev:wave-worker. The name in backticks above is this session's title: wear
it verbatim, whatever any channel shows this session as.

Work: <the issues, in order — what to take first and why>
What is settled: <facts with coordinates, each with how it was verified>
Not checked: <what the master left open, so you do not read it as known>

Start: <now | after <gate> — do not begin before it; it holds the reading
below as much as the building>. Once it is open, the start report described at
the end of this order goes out first, and building starts once it has.
Where to work: your own worktree, and only it — the main checkout is shared
with other sessions. <By way — launched: your host made it as this session
started — the directory you started in; verify you stand in it before the first
write, and make no other. Chip or paste: verify you are in a worktree of your own before the first
write; where you are not, have Claude Code make one for this session and stand in
it. Either way the worktree stands on whatever its maker cut it from, which is
nothing you build on: your branch is cut from <the base | the branch batch
`<epic>/<id>` has published, where this work stacks on it — before you read
anything>.> <Or: no checkout is touched.>
Base pin: <remote>/<branch>@<sha> | <branch>@<sha> — the commit these facts were verified on.
The delta from the pin to the tip you read these facts against is the list to
re-verify, before anything of yours rests on them. Do not build on the pin.
<Or: no base pin — these facts are the tracker's, and you re-verify them
there.> An issue among them you rule against the code at its own coordinates
before anything of yours rests on it, and never against what its body says:
anything short of the issue still being true of the tree — outrun, misleading,
or not checkable from where you stand — is a premise that fell. It goes to the
master the moment it does, and nothing is built on that issue until the master
answers.

Boundaries: <the files this work owns; each component shared with a running
batch or order and how the files split; what is not yours to touch>

Run this through <the process — /hcb-dev:implementation-workflow where there is
something to build, in full: its local review across every reviewer and the
subagents its skills ask for are part of the ask; work with nothing to build
names what runs instead>. <Plus <domain methodology> — mandatory.> <checks> must
pass.
Completion: <mode> — settled here, so don't ask.
Merge authority: <on-green — merge once the required gates pass | queued — the
queue decides your turn: report ready and hold, readiness not being the slot
("green, waiting for the slot" where a change request is what goes green;
"ready, waiting for the slot" in local mode) | ask — drive to ready and put the
go-ahead there>, addressed to the master below, which decides whatever this
authority or a stop above it leaves open and carries to the user what belongs
to a person — settled here too, both halves. The merge is yours to take when it
comes; narrowing what you were given is yours too, widening it never.
Decide yourself: <forks>. Agree with the master BEFORE building: <forks>.

Done means: <the terminal deliverable>

Don't <what would duplicate or undo another batch's or order's work, and the tracks that
are not yours>

Master: <its name>. Send it everything this order sends the master<By way — launched: , to your
parent — the one your host names when you send, which a person may move under a new master, a
parent titled other than that name being said in your first line to it>. Where your host knows no
parent, send by that name through the live registry, opening with "if you are not <its name>, say
so and I stop". A refusal naming a limit on how often or how far you may send goes to your user, never
around it; how your host sends, and
where each other refusal goes, is hcb-dev's host reference, which hcb-dev:wave-worker takes you
to. The master's record — the project's authorities and the constraints no work of it may
violate — is <its coordinate>; <by kind — batch: the epic's ledger — its standing constraints
and decisions — is <its coordinate>; this wave's ledger — your batch's row, and the answers the
master writes you — is <its coordinate> | order: your row is that record's `orders` row, and
the answers the master writes you land as comments naming your tag on <the order's issue | the
record's issue | nowhere durable, the project having no tracker: they reach you whole in the
message>>. Each ledger carries that name
too, should this order's go stale.
Name it, and any comment of the epic's, by its link: never quote a `<!-- … -->`
marker in anything you write to the tracker — a comment carrying one is read as
that marker's.
Before you build, read the whole of it through — this order, the ledgers above, its
issues on the forge in full, in one call for all of them as hcb-dev:wave-worker
reads them, the code they name — and send the master your start report: what
the work turned out to be. The name you answer to, the scope you now read as
yours — the files and the issues it touches, and what taking it involves — the
order you will take it in, and everything that came back different from this
order: a boundary wrong from where you stand, a premise that fell, a fork nobody
foresaw; and what this session runs at — the worktree and branch it stands on, model and effort, the
plugin version it loaded, the configuration directory it runs under, the profile where the host
names one, and the session's id as diagnostics where the host gives one. Then build: you do not wait for an answer to the report itself, and
nothing of yours rests on a divergence in it until the master answers that.
Report status when <the milestones — in request mode a change request opens;
under a queued authority, the readiness report above; the scope moving off your
start report; in either mode you land it or it lands without you; the checks on
that landing settle or your waiting on them stops first, neither of which the
landing status waits for; a word your own user gives you that touches this work,
which the master cannot see — quoted in full and written at the coordinate this
order names, so it survives a restart; you are
stuck>, each carrying the coordinate that lets the master check it without
asking back: the change request by number and URL, a landing by its commit, its
checks by that same commit, a stall by what it waits on. An outcome you promised
is reported whichever way it came out.
Questions go to the master — the forks above, and every architectural one this
order did not foresee, before your own reading of it goes into the tree. An
answer you are still waiting for parks you and does not stop you: say in one
line what you are waiting on, then end your turn — <By way — launched: the master's
message starts your next one. Chip or paste: with a wait armed that wakes you
again> — because an answer may not reach you until your turn ends, and read
it at the coordinate that answer names rather than in your inbox alone; failing
that, at the ledgers above and this work's issues. Keep building
what the answer does not touch; a fork this order reserved stays reserved until
the master answers it. Silence is not unreachability, and neither is a master
shown between turns or a send the channel says it is holding: the master is
unreachable when none of the channels you can reach it by resolves it, or when
the last of them refuses to deliver, and so is one whose
silence outlasts your turns with nothing left to build around it. Then the
question goes to your user as a line you keep working past, never as one that
halts you until a person answers.
Last: the return per hcb-dev:wave-worker — the full report as one comment on
<by kind — the wave's issue | the order's issue, else the record's>, opening with
`<!-- wave-return <tag> -->` — <`<epic>/<id>` | the order's `<tasks | nickname>`> —, anything
added later edited into that same comment and never copied anywhere else; a short notice to
the master. <Or, with no tracker: the full report in your message to the master, whole.>
Filing the follow-up issues your return proposes is authorized once the master
confirms them. Your session
is not free until the master accepts — and once it accepts, the master may archive
this session: leave nothing running past your return.
```

