# hacker-cb's Claude Code plugins

[![Validate](https://github.com/hacker-cb/claude-code-plugins/actions/workflows/validate.yml/badge.svg)](https://github.com/hacker-cb/claude-code-plugins/actions/workflows/validate.yml)
[![License: MIT](https://img.shields.io/github/license/hacker-cb/claude-code-plugins)](LICENSE)

A personal [Claude Code](https://code.claude.com/docs/en/overview) **plugin marketplace** for skills, rules, workflows and external MCP servers. Install a plugin straight into Claude Code.

> Marketplace name: **`hacker-cb-plugins`**

## Install (as a Claude Code plugin)

```text
/plugin marketplace add hacker-cb/claude-code-plugins
/plugin install hcb-dev@hacker-cb-plugins
```

Then invoke a skill from the `/` menu, e.g.:

```text
/hcb-dev:github-pr-workflow
```

> First-party plugins are prefixed with `hcb-` so it's obvious in the `/` menu that these are personal (non-official) plugins. External MCP wrappers (under `external_plugins/`) keep their upstream package name instead.

## Plugins

| Plugin | Skills | What it does |
| --- | --- | --- |
| [`hcb-dev`](plugins/hcb-dev) | `implementation-workflow`, `issue-tracking`, `label-taxonomy`, `findings-pass`, `dependency-versions`, `seeding-gitignore`, `sync-base`, `codex-review`, `claude-review`, `multi-review`, `shipping-workflow`, `github-pr-workflow`, `session-dispatch`, `session-handoff`, `backlog-survey`, `master-session`, `wave-refresh`, `wave-dispatch`, `wave-worker`, `status`, `session-plugin-refresh` | Personal developer baseline — a connected pipeline: turn tasks or issues into independently reviewable slices behind one planning gate; keep deferred work in the forge's issue tracker, classified against what the repository actually defines; read and write an issue's native status through the work's lifecycle where the forge offers statuses — Todo when the work goes out, In progress when it starts, a close with no change behind it through its status, never a status moved back; set up or rework a repository's whole label set and relabel every carrier, stage-of-work labels moved onto native statuses, written only on two approvals and read back; rule a run's findings cold — each verified independently, all of them shown in one table whose every row says whether it was verified; resolve dependency versions (`.github/dependabot.yml` in sync on GitHub); seed `.gitignore`; bring a branch up to date with a base that moved and read what it brought against the work in flight, never pushing; review a change locally in one round (Claude's angles and a Codex pass, a security angle on request), its Critical and Important findings checked by an independent verifier and each source's coverage reported; complete each slice by mode — merged locally into its parent, or an open change request (PR/MR), with the full drive from a finished branch to a merged PR on GitHub (rename → rebase → open → CI/Copilot fix-loop → merge on the authorization given → report); hand work across sessions as a pasteable prompt in either direction; survey a backlog slice against the code (tiers, critical path, parallel layout, what to take next); master a project — one session per project runs its epics in waves, several at once, and standalone orders beside them, its standing state in a record of its own: it plans batches, starts them as sessions of its own where the host can, or as chips, coordinates over cross-session messaging with a durable wave ledger, and accepts each batch's return, recomputing mid-epic what can safely start beside what is already running (the ground the running batches hold, the delta since the last pin, the capacity actually free); say where the work stands in whichever role a session holds, read again rather than recalled; and refresh a running session when the plugin under it moves, reconciling what it already did with what the text now says. |
| [`markdown-docs`](external_plugins/markdown-docs) | — (MCP server) | Navigate large markdown documents — datasheets, IEC/ISO standards, reference manuals — without dumping the whole file into context. Thin wrapper around the [`markdown-docs-mcp`](https://github.com/hacker-cb/markdown-docs-mcp) npm server (`view_toc` / `read_section` / `search` / `analyze_document`). |
| [`1c-odata`](external_plugins/1c-odata) | — (MCP server) | Query 1C:Enterprise databases over OData V3 — live schema introspection and read-only queries (`list_entities` / `describe_entity` / `query` / `register_query` / …). Thin wrapper around the [`@1c-odata/mcp`](https://github.com/hacker-cb/1c-odata) npm server. |

More skills and rules will be added over time.

## Repository layout

```text
.claude-plugin/marketplace.json   # the marketplace catalog
plugins/hcb-<domain>/             # one themed (first-party) plugin per domain
  .claude-plugin/plugin.json
  skills/<skill>/SKILL.md
  agents/<group>/<agent>.md       # what a skill launches through the Agent tool
external_plugins/<name>/          # thin wrapper around an external npm MCP server
  .claude-plugin/plugin.json      #   upstream name, no version
  .mcp.json                       #   npx <pkg>@latest
scripts/validate.sh               # structural validation (CI + local)
scripts/version-gate.sh           # every changed plugin bumped above the default branch (CI + local)
tests/suites/<suite>/             # one script under test, its cases, fixtures and stubs
.github/workflows/                # validate (PR/push), version-gate (PR statuses), link-check (weekly)
```

## Development

```bash
bash scripts/validate.sh         # validate marketplace, plugins, skills
bash tests/run.sh                # run every test suite
```

See [CONTRIBUTING.md](CONTRIBUTING.md) for how to add a skill, plugin or rule, plus the naming convention.

## License

[MIT](LICENSE) © Pavel Sokolov
