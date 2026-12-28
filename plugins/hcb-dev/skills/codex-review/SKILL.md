---
name: codex-review
description: >-
  Review a change with Codex — OpenAI's coding agent. Use when the user or a pipeline asks for
  a "codex review", or wants a second opinion on a change from an engine other than Claude.
  Review-only: returns the findings and never fixes anything. For Claude's angles in the
  same round, use `hcb-dev:multi-review` instead. Invoke deliberately,
  when asked — not as an auto-trigger on every change.
---

# Codex review

One review round whose one source is Codex, a single read-only pass of its CLI, sandboxed to the
tree and the directories the caller names. This skill is **review-only**: never fix what it
reports, return it and let the caller decide.
**Paths**, substituted at invocation — use verbatim: `<plugin root>` is `${CLAUDE_PLUGIN_ROOT}`.

**References** are read with the `Read` tool — never `sed`, `awk` or another shell command: they sit outside the workspace, where such a read is taken for a write and stops to ask. An output too long for one call, which Claude Code saves to a file and answers with that file's path, is read the same way, in parts by `offset` and `limit`: a shell read of it, by `grep` or `cat` too, can stop the session to ask.

Run it as [`../../references/review-pipeline.md`](../../references/review-pipeline.md)'s
*Running one* says, with `codex` as the round's sources, and hand back what that reference's
*Reading the result* makes of it.
