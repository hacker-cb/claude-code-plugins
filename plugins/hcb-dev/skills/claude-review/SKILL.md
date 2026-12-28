---
name: claude-review
description: >-
  Review a change with Claude's own finders — one agent per angle of the rung and, where the
  session can launch agents, every Critical and Important candidate the rung's budget reaches
  checked by an independent verifier — over the range and at the rung (medium or high) the caller fixes. Use when a
  pipeline, a batch worker or a subagent needs a review pinned to a range, with verified findings
  and a coverage record handed back, or when the user asks for a Claude review of the current
  change. Review-only: returns the findings and never fixes anything. For Codex and the security
  angle in the same round, use `hcb-dev:multi-review` instead; for more than the high rung, the
  built-in `/code-review`, typed by the user. Invoke deliberately, when asked — not as an
  auto-trigger on every change.
---

# Claude review

One review round whose one source is Claude's finders, one agent per angle of the rung. This
skill is **review-only**: never fix what it reports, return it and let the caller decide.
**Paths**, substituted at invocation — use verbatim: `<plugin root>` is `${CLAUDE_PLUGIN_ROOT}`.

**References** are read with the `Read` tool — never `sed`, `awk` or another shell command: they sit outside the workspace, where such a read is taken for a write and stops to ask. An output too long for one call, which Claude Code saves to a file and answers with that file's path, is read the same way, in parts by `offset` and `limit`: a shell read of it, by `grep` or `cat` too, can stop the session to ask.

Run it as [`../../references/review-pipeline.md`](../../references/review-pipeline.md)'s
*Running one* says, with `claude` as the round's sources, and hand back what that reference's
*Reading the result* makes of it.
