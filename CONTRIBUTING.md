# Contributing

This repo is a Claude Code plugin marketplace (`hacker-cb-plugins`). It hosts themed plugins; each plugin bundles one or more skills, and the agents those skills launch (and, later, commands / rules).

Official docs:

- [Plugins](https://code.claude.com/docs/en/plugins)
- [Marketplaces](https://code.claude.com/docs/en/plugin-marketplaces)
- [Skills](https://code.claude.com/docs/en/skills)
- [Full index of every docs page](https://code.claude.com/docs/llms.txt)

## Naming convention

- **Plugins are prefixed with `hcb-`**: `hcb-<domain>` (e.g. `hcb-dev`). This makes the `/`-menu namespace obviously personal/non-official and avoids clashing with official plugins (e.g. the official `github` plugin).
- **Skills, commands and agents are NOT prefixed.** The visible plugin namespace (`hcb-<domain>:`) already carries the provenance, so name them for what they do: `github-pr-workflow` → `/hcb-dev:github-pr-workflow`.

`scripts/validate.sh` enforces the plugin-name prefix.

## Add a skill to an existing plugin

> Author skills with the **skill-creator** methodology: draft per its Skill Writing Guide and tune the `description` for reliable triggering with its `run_loop.py`. On Claude Code web it's mounted at `/mnt/skills/examples/skill-creator`; otherwise pull it from Anthropic's public skills repo.
>
> What belongs in the body, and what stays out of it, is [`.claude/rules/skill-authoring.md`](.claude/rules/skill-authoring.md) — Claude loads it automatically when editing under `plugins/`.

1. Create `plugins/hcb-<domain>/skills/<skill-name>/SKILL.md`:

   ```markdown
   ---
   name: <skill-name>          # optional; if set, must equal the directory name
   description: <what it does and WHEN to use it>   # required in practice; ≤ 1024 chars, measured by validate.sh
   ---

   # <Skill title>

   Instructions Claude follows when this skill runs. Keep it tight.
   ```

2. Optional supporting files live next to `SKILL.md`: `references/*.md`, `scripts/*`, etc. Reference them from `SKILL.md` so Claude knows when to load them.

   **A bundled script is named by how the file reaches Claude.** A `SKILL.md` writes `"${CLAUDE_PLUGIN_ROOT}/scripts/x.mjs"`, which Claude Code substitutes as it loads the skill. A `references/*.md` arrives through `Read`, where that placeholder would stay literal text and the command would run from `/`, so it writes `<plugin root>` — and every skill whose links reach such a file carries the binding line CLAUDE.md gives, last in its opening paragraph. `scripts/validate.sh` checks three things here: no substitution placeholder in a by-path file, `<plugin root>` in a `SKILL.md` only on that line, and the binding present exactly where a skill reaches a file that uses it. **And a skill says once what reads those files**: the plugin's own files sit in Claude Code's plugin cache, outside the workspace, where slicing one with `sed` is judged a write and stops the run to ask the user — so every skill whose links reach a `references/*.md` carries the reading line CLAUDE.md gives, its own paragraph after the opening one, and no other file carries it. The same line covers an output Claude Code saved to a file, so nothing under `references/` repeats that rule.

   **A plugin setting reaches a `SKILL.md` as `${user_config.KEY}`, and only once the user has saved a value** — until then the literal stays in the text, the manifest's `default` notwithstanding. So a skill passes settings to a script on one settings line, each value a single-quoted word, and the script treats a value still reading `${user_config.KEY}` as unset and applies the default from the manifest itself. `scripts/validate.sh` holds the form: no `${user_config.…}` in a by-path file, every KEY declared in the plugin's `userConfig` and none sensitive, each one single-quoted, one settings line per plugin, and that line present exactly where a skill reaches a file naming `<launch settings>`.

   **A shell or awk positional parameter cannot be written in a `SKILL.md`.** Claude Code replaces it with a word from whatever arguments the skill was invoked with, so a run block using one arrives corrupted — and still looks runnable, which is the dangerous part. Use a named variable set before the call, or `sed` / `awk -v`; escape it with a backslash where a literal is what you mean. This holds for the whole file, comments included. A `references/*.md` is exempt: it reaches Claude through `Read`, verbatim. `scripts/validate.sh` fails the build on one.
3. **Shared between skills?** Put it one level up, in `plugins/hcb-<domain>/references/*.md`, and link it from each skill by relative path (`../../references/<file>.md`). Only `skills/`, `commands/`, `agents/` and `hooks/` are component dirs, so a `references/` at the plugin root is data, not a component — `scripts/validate.sh` skips it when scanning skills, and still applies every link rule to it. Prose copied into two skills drifts: a fix lands in one and the other keeps saying something else. See [`plugins/hcb-dev/references/base-resolution.md`](plugins/hcb-dev/references/base-resolution.md), shared by most of that plugin's skills.
4. **Two ceilings, enforced by `scripts/validate.sh`:** a `SKILL.md` is at most 202 lines — 200 of its own prose plus the two every skill spends on the reading line above and its blank — and a `references/*.md` at most 150, with [`plugins/hcb-dev/references/forge-docs.md`](plugins/hcb-dev/references/forge-docs.md) and [`plugins/hcb-dev/references/forge-behaviour.md`](plugins/hcb-dev/references/forge-behaviour.md) named exceptions — both are lookup tables, and the second is where a measured fact goes *instead* of into a skill. A fenced `bash` block longer than 15 lines fails the same gate: that much machinery belongs in a script with a suite under [`tests/suites`](tests/suites). Over a ceiling, the question is never how to phrase it shorter — it is which of the three the content actually is: mechanics (a script), a measurement (the fact table), or a subject of its own (a reference a reader reaches at a different moment).
5. The skill is invoked as `/hcb-<domain>:<skill-name>`.

## Add an agent a skill launches

An agent is a definition a skill hands work to through the Agent tool — a checker, a finder — never a
command a user types. It lives at `plugins/hcb-<domain>/agents/<group>/<name>.md` and is launched as
`hcb-<domain>:<group>:<name>`:

```markdown
---
name: <name>
description: Internal agent of hcb-<domain>: what it does, and who launches it on what.
tools: Read, Grep, Glob, Bash
model: opus
maxTurns: 20
---
The whole of what the agent knows: its task, its limits, and the one command it reports through.
```

It follows the `SKILL.md` rules for scripts and positional parameters, plus its own, which
[`CLAUDE.md`](CLAUDE.md) gives and `scripts/validate.sh` enforces: the `name` equals the file name,
`tools` is always declared, whole on its own line, nothing but agent definitions sits under `agents/`, no reference is
linked from the body, an agent that submits through a schema-checked script names every field
and enum value of that schema, and two lines of [`scripts/validate.sh`](scripts/validate.sh) are
carried verbatim: `saved_output_line`, on reading a saved output, by one whose `tools` include `Bash`,
and `agent_limits_line`, on ending no process and searching nowhere but the checkout under review, by
one with `omitClaudeMd: true`.

A **rule** is the same artifact: a skill whose body is guidance rather than a step-by-step procedure, with the triggering conditions carried by the `description` so it's pulled in exactly when relevant. To keep one out of the `/` menu, add frontmatter `user-invocable: false` (it can still be model-invoked); to keep Claude from auto-invoking it, add `disable-model-invocation: true` (it stays available as a slash command). Setting both makes the skill unreachable.

## Add a new plugin

1. Create the plugin directory and manifest:

   ```text
   plugins/hcb-<domain>/
     .claude-plugin/plugin.json   # { "name": "hcb-<domain>", "description": ..., "version": "0.1.0", ... }
     skills/...
     README.md
   ```

2. Add an entry to `.claude-plugin/marketplace.json`:

   ```json
   {
     "name": "hcb-<domain>",
     "source": "./plugins/hcb-<domain>",
     "description": "...",
     "category": "...",
     "tags": ["..."]
   }
   ```

   Keep `version` (semver) in `plugin.json` only — it's the single source of truth for the plugin. Don't add a version to the marketplace entry or anywhere else; `scripts/validate.sh` enforces both (valid semver, and no `version` on the marketplace entry).

   **Bump it in every PR that changes the plugin** — anything under its directory, `plugin.json` included — to a version above the one on the default branch. Claude Code [keys its plugin cache on the version](https://code.claude.com/docs/en/plugins-reference#version-management), so a change merged under an unchanged version never reaches anyone who already has that version. The `Plugin version bump` status holds every open PR to this, and is re-evaluated whenever the default branch moves: if another PR lands the same bump first, yours turns red until you bring the default branch in and bump again. To see the verdict before pushing, fetch and run `bash scripts/version-gate.sh --base <remote>/<default> --head HEAD`.

## Add an external MCP wrapper

For an MCP server that lives in its **own** repo / npm package (third-party or your own), don't re-host its code — add a thin wrapper under `external_plugins/`, mirroring the [`anthropics/claude-plugins-official`](https://github.com/anthropics/claude-plugins-official) layout:

```text
external_plugins/<name>/
  .claude-plugin/plugin.json   # { "name": "<upstream-name>", "description": ..., "author": {...} } — NO version
  .mcp.json                    # { "<server>": { "command": "npx", "args": ["-y", "<pkg>@latest"] } }
  README.md
```

Then add a marketplace entry with a relative `source`:

```json
{
  "name": "<upstream-name>",
  "source": "./external_plugins/<name>",
  "description": "...",
  "category": "...",
  "tags": ["mcp", "..."],
  "homepage": "https://github.com/<owner>/<repo>"
}
```

Unlike `plugins/hcb-*`, wrappers use the **upstream package name** (no `hcb-` prefix) and **omit** `version` — the server is versioned in its own repo and pinned in `.mcp.json` (`@latest` or `@x.y.z`). `scripts/validate.sh` exempts `./external_plugins/*` from the prefix and semver checks. See [`external_plugins/markdown-docs`](external_plugins/markdown-docs) for a worked example.

## Before opening a PR

```bash
bash scripts/validate.sh         # must pass (0 errors)
bash tests/run.sh                # must pass (0 failed)
```

CI runs the same structural validation and the same tests, plus the official
`claude plugin validate`.

The tests are grouped into suites — one directory under `tests/suites/` per script
under test, holding its cases, its fixtures and the stubs that stand in for the
commands it shells out to. They cover what must not vary: how a script reads what its
engine returned and what it therefore tells the caller. They need `jq`, a git
checkout, and whatever the script under test runs under — `bash`, or `node` for one
written in JavaScript — and nothing else: no engine, no account, no network. What each case holds,
and the rules for adding a case or a whole suite, are in
[`tests/README.md`](tests/README.md).

A pointer to another file in this repo is a markdown link whose path is
**relative to the file it is written in**. `scripts/validate.sh` takes that as
given and checks five things on top of it:

1. A link text written as a path is the path it points at.
2. Every entry under `## Reference files` is a link.
3. No markdown file is named through the `CLAUDE_PLUGIN_ROOT` placeholder.
4. A docs URL carries the markdown form in the files Claude reads and drops it
   in `README.md` / `CONTRIBUTING.md`, which people read. The form differs per
   site — `.md` on `code.claude.com/docs`, `<path>/index.md` on
   `docs.gitlab.com` — and is only *demanded* where every page has one, so a
   `docs.github.com` link is checked in the human direction alone.
5. A shared reference named in backticks is linked at least once in that file.

`lychee` is what proves a link resolves; CI runs it over internal paths on each
PR. To check external URLs too, run it locally:

```bash
lychee './**/*.md' '.claude/**/*.md'
```
