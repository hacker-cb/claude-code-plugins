# An epic in format 1, a master without a record — bringing them to the current shape

Read by the master on assuming the role, after a restart, or once the plugin moved under it, where
it holds an epic whose ledger `ledger.mjs` answers as `format.found: 1`, or finds no record of its
own while its epics' headers still carry its state. The two are independent: either, both, or
neither applies.

## An epic in format 1

The labels come at once ([`epic-structure.md`](epic-structure.md), *An epic in an older shape*);
the rest waits for the point below, and nothing already closed is touched.

### Until the transition point

The rebuild is an expectation in the ledger, owed by this session and named in the next wave
report. Until the point comes the ledger stays in format 1 and is written as it stands — a
format-1 body over a format-1 ledger, through `ledger.mjs --write` like any write
([`wave-ledger.md`](wave-ledger.md)): nothing moves out of it and no shape is asked of it. The
wave running now runs to its end in the old shape, its later steps dispatched as before: an order
names that one ledger for both, and the epic as where the return goes.

### The transition point

A wave closed, no batch of the epic running, and the next wave not launched yet. There, in order:

1. **Dump it** (`--dump`), and read it through against what the new shape keeps.
2. **The reasoning goes out first, verbatim.** Each case the rebuilt ledger will only link — why a
   decision went as it did, how a constraint came to be known, a long journal entry — goes into an
   archive with `--append-archive`, markers left out of the text, each run answering the link the
   new entry cites. Over a format-1 ledger the archive stands unlisted until step 3 indexes it —
   the one fault between the two steps, and one the next write settles.
3. **The epic's ledger, rebuilt**: its sections per `wave-ledger.md`, the header listing every
   wave — the closed ones pointing at the archive or comment their record stands in — decisions and
   constraints as one entry each with the link step 2 answered, the expectations the user owes,
   the journal's recent lines. Written with `--write --body-file` and the `--was` the dump's read
   answered; it indexes every archive standing, the old ones included.
4. **The next wave opens as an issue** with its own ledger ([`wave-issue.md`](wave-issue.md)): its
   batches, its queue, its expectations and the candidates still unruled move there from the dump,
   and the issues it takes move under it. The issues no wave takes stay under the epic.

What the old archives hold stays where it is: a closed wave's record is not rewritten into the new
shape, only pointed at. The journal line recording the rebuild names the dump's digest.

## A master without a record

Where the listing in [`master-record.md`](master-record.md) ("Finding it") answered whole with no
record, or the headers of the epics this master holds still carry the landings mark, the merge
authority, the launch line or the plugin version, the record is taken — or finished — at once, once
no second master stands (`hcb-dev:master-session`'s taking of the role checks it). It adds and
breaks nothing, so no transition point is waited for and a running wave runs on; each step is
taken where it has not been yet, so one cut off by a restart is finished there:

1. **The record, filed and written** per `master-record.md`. Its header takes the plugin version
   the oldest of those epics' headers records, and for each base they land on the oldest landings
   mark among them; the project's authorities and launch defaults are written `not set`. `epics`
   takes a line per open epic it holds — its base and completion mode as its waves' pins and its
   header's mark name them — carrying the authority and launch that epic's header recorded,
   marked as given to that epic before the record. **A line so marked stands for its
   epic as written** — the one case an epic's line holds more than the header — so nothing given
   for one epic is widened to the project unasked, and nothing that epic runs on is lost.
2. **One question to the user**, in the record's expectations and the next wave report: whether
   what each epic was given stands for the project, the recommendation first. What stands for the
   project goes into the header, and the epic's line keeps only what then narrows it, its mark
   gone; what stands for that epic alone stays on its line, marked.
3. **The title**, where this session wears the old shape the skill gave it —
   `[master] <epic> — <topic>`, or `[master] <epic>` alone — renamed once to `[master] <PROJECT>`
   ([`session-naming.md`](session-naming.md)); a title in any other shape is the user's, and is
   kept. Every open epic whose `master` field names another title than the one now worn is
   rewritten to it, and its batches still engaged told as [`session-comms.md`](session-comms.md)
   has a rename announced.
4. **The epics' headers** drop those fields at each one's next write, a journal line naming the
   record's link; a header still carrying them is read as it stands until then. A sidebar group one
   names, other than `none`, is reported to the user once, as theirs to delete.
