# The anatomy of an order — what a dispatched task settles

Read by whatever writes an order for another session to execute, over any carrier
[`session-prompts.md`](session-prompts.md) admits. The envelope owns how a crossing
prompt behaves; this file owns what an order settles. The answer it asks for is
[`order-return.md`](order-return.md).

## The payload

The decision is made; the order carries it. The writing session's numbers,
coordinates and settled decisions go in full, and anything already verified says
**how** it was verified, so the receiver re-checks the method instead of
re-deriving the result. What the writing session did *not* check is named too —
a receiver told only what is known treats the rest as known.

## Every slot stated or explicitly empty

- **The ask** — one imperative, in the second person.
- **Where to work** — a rule about the receiver's own checkout, and refreshing
  its base is step one, never a closing sentence. Where the work belongs on a
  separate track, say which base to cut from and which branch not to build on —
  the base being one you resolved rather than one you remember
  ([`base-resolution.md`](base-resolution.md)). An order that touches no
  checkout says so here.
- **The base pin** — the base as `<remote>/<branch>@<sha>`, the remote-tracking
  form `base-resolution.md` carries forward — `<branch>@<sha>` for the local branch
  where no remote exists, or for the local parent an epic completing in `local` mode
  stands on: the commit the order's facts were verified on. It dates the payload —
  the receiver reads what the base brought from the pin to the tip
  ([`base-delta.md`](base-delta.md)) as the list of facts to re-verify before
  relying on them, refreshing the base itself where the named process does not.
  An order whose facts are the tracker's alone has no delta of this kind. An
  issue among the facts is re-verified either way, and against the code rather
  than the tracker ([`issue-currency.md`](issue-currency.md)): the pin dates
  what the tree made true, never what the body claims about it.
- **The process** — the workflow that runs the work:
  `hcb-dev:implementation-workflow` where there is something to build, written as
  running **in full**, since it brings its own slicing, review and completion (*A
  skill's own ask is the permission its caller needs* — naming it here is what
  hands the receiver the ask). An order with nothing to build names what runs it
  instead: `hcb-dev:issue-tracking` where classification and bodies are the work,
  or the method its evidence comes from where the deliverable is a verdict. Past
  that, name only a domain methodology the receiver's own rules do not carry, and
  mark it mandatory.
- **The checks** that have to pass before it is complete.
- **The terminal deliverable** — what exists at the end that does not now, in a
  form the receiver can check itself against. Code is one kind; recorded
  tracker state (issues rewritten, a decision written into a body) and a
  verdict with its evidence are deliverables too — a verdict naming the
  revision its evidence was read at, in the base pin's form; a recommendation
  on a fork is such a verdict, landing nothing.
- **The completion mode**, in the vocabulary of
  [`slice-completion.md`](slice-completion.md). Settling it here is what stops
  the receiver's planning gate asking for it; an order that lands nothing in
  the repository states it as none.
- **The merge authority**, in that same vocabulary — the value *and* the
  addressee it names, never read off the receiver's own role. Settling it here is
  what stops the receiver defaulting it to its own user; an order that lands
  nothing states it as none (*An authority narrows on the way down*).
- **The decision points** — which forks the receiver settles alone and
  narrates, and which come back — each with its addressee: the user, or the
  session that wrote the order
  ([`architecture-decisions.md`](architecture-decisions.md)).
- **The negative constraint** — the envelope's, plus any workaround
  deliberately left in place elsewhere. A workflow's own policy is never one —
  which reviews a driver waits for or asks for, how its findings close: the
  workflow the order names owns it, and a fact a batch reported about a base
  goes in as that fact
  ([`invariants.md`](invariants.md), *Configuration predicts nothing; read the
  result*). Where the writer keeps standing constraints in a ledger — a master's
  record ([`master-record.md`](master-record.md)), an epic's — the order names
  each one's coordinate rather than copying it, so what holds for the project
  reaches every order.
- **The closing act** — never empty: the return of
  [`order-return.md`](order-return.md), or a named end state with nothing coming
  back. A return travelling by message also carries the address to answer — the
  name the writing session answers to, read back rather than assumed
  (*Configuration predicts nothing; read the result* —
  [`session-comms.md`](session-comms.md)).
- **The answer's coordinate** — where an answer that changes what the receiver
  is building will be written, so it is read there rather than waited for in an
  inbox (`session-comms.md`); never empty, and where the work has no such place
  the slot says so, and the answer travels in the message instead.

## The tag

Coin one naming the subject, unique among the orders this session has out — except
for a master's order, tagged by its title's identifier — `<epic>/<id>` in a wave, the
standalone `<tasks | nickname>` beside it ([`session-naming.md`](session-naming.md)) —
where none is coined. It goes in the first line beside the ask, and into the writing
session's own record together with the ask and the deliverable expected back — a
master's, its record's `orders` row or its wave's batch row.

## More than one order

One self-contained order per receiving session, never one covering two. Each
says whether it starts now or waits on another order's return.
