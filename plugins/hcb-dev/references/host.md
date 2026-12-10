# The host — what it gives a session, and how each host gives it

Read by whatever starts, reaches, reads, titles or archives another session, and by whatever puts
an ask before its person. It owns the host: the capabilities the process stands on, how each host
gives them — Helmhouse, the Claude desktop app, Claude Code itself — and what stands in where none
does. Every other file names a capability; the tool that gives it is named here and nowhere else.
It lives outside any one skill because a master starting batches, a batch reporting to it and any
session asking its person stand on the same capabilities.

**A capability is what answers now** — its tool present in this session and the target resolving
— never the name of the environment. Several can answer at once, Claude Code's own beside a host's;
each capability is taken from the first column below that answers, left to right.

**No host's session id is written down.** An id a host's call needs is read from the host at the moment of
the call — the parent from this session's own record, any other session from a listing, matched by
its worktree or branch and, where those do not settle it, by its title, which a session or a person
may change; a match still short of one session is read before anything is sent, archived or moved —
and never stands in an order, a ledger or a return, save beside the master's title in its record
as a hint only ([`master-record.md`](master-record.md)). What is recorded is what survives: the
title and the worktree ([`session-comms.md`](session-comms.md)). A start report carries the
transcript's id as diagnostics, never as an address. A launch record an earlier
version wrote with a host's id in it is read for its title and worktree, the id at most a hint the
listing confirms, and a way it records as `Helmhouse` is a launch.

## The capabilities

| capability | Helmhouse | desktop app | Claude Code itself | where none answers |
|---|---|---|---|---|
| **start** a session under this one | `session_create` | — | — | **offer** it |
| **offer** a start the user takes — a **chip** | — | `spawn_task`; withdrawn with `dismiss_task` | — | a fenced block the user pastes ([`session-prompts.md`](session-prompts.md)) |
| **parentage** — this session's parent, its children | `whoami`'s `parentSessionId`; `session_list` | — | — | none: a counterpart is reached by title |
| **send** to a session | `session_send`, to the parent or a child | — | the live registry: `ListAgents`, then `SendMessage` to a name it lists | the user, a block carried by hand |
| **read** a session's state | `session_status`, `session_list` | — | — | ask the session itself |
| **wake** on a counterpart | its message starts a turn here; `session_wait` | — | a wait armed for the purpose — a background run, a monitor | a person nudges it |
| **title** itself | `session_rename` | the app's titling tool | — | the name set, said to be unconfirmed (`session-comms.md`) |
| **run at** a model, effort, profile | named at the start; read back with `whoami` | `set_session_model`, `set_session_effort`, once the start report names the session | — | the user, starting it |
| **worktree** made for it | at the start; `session_move` for a session standing in none | the chip's session starts in one of its own | the session has Claude Code make one | — |
| **archive** a session, and bring it back | `session_archive`, `session_unarchive` | `archive_session` | — | an ask in the report |
| **keep asks** before the person | `needs_put`, `needs_remove`, read back with `needs` | — | — | the report's ask block ([`report-format.md`](report-format.md)) |
| **reparent** — move a session under another | `session_reparent`; or the user's move in its list | — | — | — |

## Helmhouse

**Before a wave's first launch**, and again after a refusal — `whoami` and `profile_list`, both
read-only, both into the launch report; nothing read here holds a launch back:

| field | what it settles |
|---|---|
| `whoami.limits`, `whoami.children` | the bounds on what this session starts, and how many of its children stand out of the archive now |
| `profile_list.autoPick` | the profile a batch would start under now |
| `profiles[].forChildren` | whether a batch may start under each profile here, and `why` not — `untrusted-folder` is the user's to give, by starting a session in this repository from Helmhouse under that profile |

**Starting.** `session_create`, one call per batch:

| field | value |
|---|---|
| `prompt` | the wave order, whole: it reaches the session as its first prompt |
| `title` | the batch's title, the string in backticks on the order's first line |
| `newBranch` | `<epic>-<id>`, or a standalone order's tag in ref form (`batch-launch.md`) — the worktree is made on it, at `.claude/worktrees/<that name>` unless the project's settings or a path already taken put it elsewhere, cut from a base of its own rather than the wave's pin, which is why the order has the batch cut its own branch |
| `autoProfile` | `true`, unless the user's word names a `profileId` |
| `model`, `effort`, `profileId` | only where the user's word names them |

The answer comes once the session runs — its worktree, profile and title — or at once as
`waiting`, its `waitingFor` saying why: such a session starts by itself later, and nothing is
called again — a launch still waiting that the plan withdrew is cancelled with `session_close`. A profile that does not offer the model starts it on its own default. A call cut off
as interrupted is not made again before `session_list` says whether the batch's session stands. A
refusal naming the bound on children out of the archive is the bound [`batch-launch.md`](batch-launch.md) meets.

**Sending.** `session_send`, to the id read when sending — a parent's is `whoami`'s
`parentSessionId`, which a person may move, and its title `session_status` reads on that id. A running counterpart gets it between two tool calls or
as a turn of its own; one not running is started by it. `waiting` is on its way and never resent,
save where its reason says it cannot arrive, which goes to the user. A refusal delivered nothing,
and the code ending it routes it:

| code | what follows |
|---|---|
| `[peer.hops]`, `[peer.rate]` | the host's limit: to the user, never around it — as is a refusal with no code whose words name a limit |
| `[peer.pending]` | wait until the counterpart has taken what is queued, then send again |
| `[message.long]` | send again as a pointer, what it carried written at its coordinate — or split, where the work has none |
| `[message.empty]` | a send to fix |
| any other | the live registry instead, opening with the challenge line (`session-comms.md`) |

A call cut off as interrupted is no refusal: it is made again — the same words sent again to the
same session go once.

**Reading and waking.** `session_status` reads one session — its `status`, whether it is `busy`,
its `stopReason`, its `messagesWaiting`, whether it is `archived`, its folder gone (`cwdGone`) or
writable (`canWrite`); `session_list` reads every child at once, with whether `session_archive`
would take each (`canArchive`), and its `query` matches a title, folder or branch — `scope: "all"`
finds a session no longer among this one's children; with `scope: "running"` or `"all"` each row
gives the folder the session works in, `cwd` — the only listing that gives a session's folder: the
live registry names a session without one, and the desktop app lists none. `session_wait` returns once a session is idle, finished, waiting on
an answer or failed — or once a message reaches this one. Helmhouse carries its sessions across its
own restart: a session out of sight is read, never started again. One whose `cwdGone` is `true`
cannot run until its folder is back, which goes to the user.

**Reparenting.** A session is reached by `session_send` only within its tree. Batches a replaced
master started stay out of the new one's reach until they are put under it: each found with
`session_list`, `scope: "all"`, by the worktree its launch record names, then `session_reparent`
puts it before the person as a card, an ask the report names first.

**Archiving.** `session_archive` waits, up to `timeoutSeconds`, for nothing to run in that
session's tree, and is refused while anything there is not done; the worktree goes only where
nothing would be lost, the branch only where it was merged, and `session_unarchive` brings the
session back whole. A refusal goes to the user with its reason, and the session stays.

**Asks.** `needs_put` keeps an ask before the person until they answer; the answer arrives as their
message naming the item, and `needs_remove` takes it off once settled. Where an ask goes, how it is
put, what a message may say of an open one and how it leaves are the tool's own description, read
whole before the first ask; how those rules meet a report is `report-format.md`'s.

**A launch record naming an agterm session** came from a version of this plugin that started
batches in agterm, and nothing here reads, wakes or archives it: the batch is reached through the
live registry as a chip's is; a session of it that ended is the user's to resume in its worktree —
or to have the master start again on their word, into that worktree (`worktree` in place of
`newBranch`) — and closing it stays an ask.

## The desktop app

**A chip** is `spawn_task`: **title** the batch or standalone shape of [`session-naming.md`](session-naming.md)
under the titling tool's cap, the order's first line carrying the same string; **tldr** why this
batch exists, one sentence for the human deciding to click; **cwd** the repository's main checkout
— the host starts the session in a worktree of its own, which the order has the receiver verify;
**prompt** the wave order. The click is the user's, and its timing with it. `dismiss_task`
withdraws a chip not yet clicked.

## Claude Code itself

**The live registry** is `ListAgents`, then `SendMessage` to a name it lists — resolved fresh
before every send, as `session-comms.md` has it, matched by the title or by a name the registry
derived from the session's working directory; a session another program holds answers there by
the name its host's listing gives. A session not standing in a worktree of its own, where no host
makes one, has Claude Code make one — `EnterWorktree` — and stands in it before its first write.
