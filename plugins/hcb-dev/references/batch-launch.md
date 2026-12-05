# How a master session starts its batches and standalone orders

Read by the session mastering a project, wherever a batch of a wave or a standalone order goes
out, comes back after a restart, or ends — "a batch" below is either, and "its row" the wave's
ledger row or the master's record's `orders` row ([`master-record.md`](master-record.md)). It
owns the launch: the way a batch goes out, what it runs at and under,
what its launch records, and when it is read, woken and archived. What the order says differs by
the way it went out, and that is
[`../skills/wave-dispatch/references/wave-order.md`](../skills/wave-dispatch/references/wave-order.md)'s.
The calls each host makes for it are [`host.md`](host.md)'s. How many batches run at once is not
this plugin's to bound: the host bounds the sessions it starts, a chip or a pasted order starts
when the user starts it, and a launch the host refuses goes to the user with its reason.

## The way a batch goes out

First that answers, in this order — each a capability of `host.md`'s:

| way | answers when | who starts it |
|---|---|---|
| launched | the host can **start** a session under this one | this session |
| chip | the host can **offer** a start | the user's click |
| paste | always | the user, by hand |

The user's word overrides the way — for the project, an epic, a wave or a batch, the narrowest
standing; each lands in the ledger it belongs to ([`wave-ledger.md`](wave-ledger.md)). A way the
word names that does not answer here is not swapped for another: it goes to the user.

**Model, effort and profile.** A launched batch runs on the model and effort this session runs on,
under the profile the host picks — the one with the most of its limits left among those this
session may hand work to. The user's word names another model, effort or profile, for the project,
an epic, a wave or a batch, and it is named at the start. For a chip, a model or effort the word names is set
on the batch's session once its start report names it, where the host can **run at** one after the
start. The start report says what the batch actually runs at either way, and a difference from the
record goes to the user in a line.

## Before a wave's first launch

Read what the host bounds and where it would start a batch now — the reads `host.md` names, once
before a wave's first launch and again after a refusal. They go into the launch report; nothing
read there holds a launch back.

## Launching

One start per batch, its prompt the wave order whole, its title the string in backticks on the
order's first line, its worktree made on a branch `<epic>-<id>` — a standalone order's tag in ref
form ([`session-naming.md`](session-naming.md)) — and cut from a base of its own rather than the
order's pin — which is why the order has the batch cut its own branch.

A batch is never launched twice: one whose row already holds a launch record, or whose branch or
title already stands among this session's children, is read rather than launched — a launch cancelled before it started being none — and a start cut off
before it answered is not made again before the children are read. What the start answers — the
title, the profile, the worktree and its branch, wherever they stand rather than where they were
expected — with the model and effort the batch should run at and the moment, is its **launch
record**, and goes into its row before anything else is sent; a start report arriving first waits
for that write, the answer being already in hand. **The record carries no session id**: the master
finds the batch by the worktree and branch it records whenever it calls the host about it
(`host.md`). A refusal starts
nothing and names its reason. A launch branch that already stands is a batch launched before,
or what one left: read, never launched over. A bound on the children standing is met by archiving
the accepted batches first (below); any other refusal goes to the user as it came.

## While it runs, and after a restart

A launched batch is **read** — one at a time or every child at once — and **waited on** as
`host.md` gives it. A batch whose start report never arrives is read this way before anything is
concluded about it.

A host that carries its sessions across its own restart never has a batch launched again for
having been out of sight. One that stopped short of `accepted` runs again on a message
([`session-comms.md`](session-comms.md)): one paragraph in the language of the tracker, else of the order, carrying the
batch's title in backticks, that its session was restored, the name of the master it reports to,
and to go on from where it stopped — reading the ledgers and its own transcript, its order among it,
before it acts. One whose folder is gone cannot run until it is back, which goes to the user.
A launch record an earlier version wrote — one carrying a host's id, or naming an agterm
session — is handled as `host.md` says. A master's record whose launch defaults hold no word on
closing keeps the batches' sessions until the user gives one.

## Archiving it

A batch's session is archived once its row reaches `accepted`, unless the user asked to keep it or
it waits on the user — where the host can **archive** one, as `host.md` gives it. A refusal goes to
the user with its reason, and the session stays. Where the host cannot, archiving stays an ask in
the report.
