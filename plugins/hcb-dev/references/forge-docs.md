# Forge documentation — where an answer gets resolved

Where a flag, an endpoint or a concept name is looked up on either forge, and
what each forge calls the thing its counterpart names differently. It sits
outside any one skill because change requests, reviews and issues all resolve the
same questions against the same two sources.

## Two sources, two jobs

**The installed CLI is authoritative about what exists here.** `gh <command>
--help` and `glab <command> --help` report the subcommands, flags and output
fields of the build actually installed, which is not the build the site
documents. Read it before writing an invocation, and treat a flag it does not
list as absent whatever the site says.

**Both CLIs answer with a small first page.** Paginate to the end, or set the
limit above the listing's own total where the listing honours it, before
counting or sweeping anything — a short read is indistinguishable from an empty
one. [`forge-behaviour.md`](forge-behaviour.md) names the listings that do not.

**The sites are authoritative about meaning** — what a field holds, which values
an enum takes, and every operation the porcelain never wrapped. Both serve their
pages as markdown, by forms that differ; a wrong form errors rather than falling
back to the rendered page.

| | GitHub | GitLab |
|---|---|---|
| a page | `https://docs.github.com/en/<path>.md` | `https://docs.gitlab.com/<path>/index.md` |
| what comes back | the page as markdown | the Hugo source, shortcodes (`{{< details >}}`) left in |
| the CLI's own pages | `https://docs.github.com/en/github-cli/<path>.md` — install and configuration only; the per-command pages are HTML at `cli.github.com/manual/`, so `--help` is the only markdown-free route to them | `https://docs.gitlab.com/cli/<path>/index.md` — the full command reference, generated from the source |
| every path there is | `https://docs.github.com/api/pagelist/en/<version>` — one path per line, and it decides the row above: only a path it enumerates has the markdown twin | [llms.txt](https://docs.gitlab.com/llms.txt) — the navigation tree only, so a deep page is reached from its parent, not from here |
| search | `https://docs.github.com/api/search/v1?query=<q>&language=en&version=<ver>&client_name=<caller>` — `client_name` is mandatory, and the `&` mean the URL is quoted wherever a shell sees it | none |
| a self-hosted version | `enterprise-server@<ver>` leads the path, and is a `<version>` the page list takes; which ones are still served is [the versions endpoint](https://docs.github.com/api/pagelist/versions) | the site carries the current release only — for an older one take the source under `https://gitlab.com/gitlab-org/gitlab/-/raw/<tag>/doc/`, since [archives.docs.gitlab.com](https://archives.docs.gitlab.com/) is rendered HTML |

**A URL outside the page list has no markdown, and asking for it anyway fails
quietly rather than loudly.** The `.md` suffix 404s, which is the honest answer;
`https://docs.github.com/api/article/body?pathname=<path>` instead returns the
*parent* page's markdown under a 200, so the fetch looks like it worked and the
content is of something else. Check the page list rather than either response.

In the GitLab source tree the file name follows what the path is: a section
directory holds `<path>/_index.md`, a leaf page is a flat `<path>.md`. Try the
flat form when `_index.md` 404s.

GitHub's [llms.txt](https://docs.github.com/llms.txt) is a curated shortlist, not
an index: when a path is not in it, go to the page list. GitLab publishes no
`llms-full.txt`.

Fetch the page a flag is on, never the section above it — a schema or API
reference is large enough to crowd out the context you needed it for.

## What each forge calls it

| concept | GitHub | GitLab |
|---|---|---|
| CLI (host override) | `gh` (`GH_HOST`) | `glab` (`GITLAB_HOST`) |
| change request | pull request (PR) | merge request (MR) |
| merge gates | rulesets + classic branch protection | protected branches + approval rules |
| automated review | Copilot code review | GitLab Duo Code Review |
| review conversations | review threads (resolve) | discussions (resolve) |
| CI | Actions (`.github/workflows/`) | GitLab CI (`.gitlab-ci.yml`) |
| dependency updates | Dependabot (`.github/dependabot.yml`) | Renovate (`renovate.json`) |
| issue hierarchy | sub-issues, one parent per issue | work items — epic → issue → task |
| issue dependencies | issue dependencies: *blocked by* / *blocking* | linked issues: *blocks* / *is blocked by* |
| issue classification | issue types, defined per organization | work item types |
| where an issue stands | issue statuses, each in a category: `backlog`, `planned`, `started`, `completed`, `not_planned`, `duplicate` | work item statuses, each in a category: `TRIAGE`, `TO_DO`, `IN_PROGRESS`, `DONE`, `CANCELED` |
| time-boxing | milestones | milestones, iterations |

The issue rows are where the two stop lining up: GitHub keeps hierarchy and
blocking in **separate** mechanisms, while GitLab expresses hierarchy through the
work-item tree and blocking through links between issues. Neutral prose that
implies one mechanism per forge will be wrong on both.

## Change requests, gates and review

| | GitHub | GitLab |
|---|---|---|
| the request itself | [REST](https://docs.github.com/en/rest/pulls/pulls.md) | [REST](https://docs.gitlab.com/api/merge_requests/index.md) |
| review comments | [reviews](https://docs.github.com/en/rest/pulls/reviews.md), [comments](https://docs.github.com/en/rest/pulls/comments.md) | [discussions REST](https://docs.gitlab.com/api/discussions/index.md) |
| what a gate can demand | [the rules a ruleset can carry](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/available-rules-for-rulesets.md), [rules REST](https://docs.github.com/en/rest/repos/rules.md) | [approval rules](https://docs.gitlab.com/user/project/merge_requests/approvals/index.md), [protected branches](https://docs.gitlab.com/user/project/repository/branches/protected/index.md), [REST](https://docs.gitlab.com/api/protected_branches/index.md) |
| the automated reviewer | [Copilot code review](https://docs.github.com/en/copilot/concepts/agent-capabilities/agent-powered-workflows-and-operations/code-review.md) | [Duo Code Review](https://docs.gitlab.com/user/gitlab_duo/code_review/index.md) |
| a reply to the automated reviewer's comment | [not seen by it, and never answered](https://docs.github.com/en/copilot/how-tos/use-copilot-agents/use-code-review.md) | answered where it mentions `@GitLabDuo` — [a follow-up question in the thread](https://docs.gitlab.com/user/gitlab_duo/code_review/index.md) |
| the reviewer's handle written into the conversation | `@copilot` [starts the cloud agent](https://docs.github.com/en/copilot/how-tos/use-copilot-agents/cloud-agent/use-cloud-agent-on-github.md) on any pull request, from anyone with write access, and it pushes commits to the branch | `@GitLabDuo` answers in the thread and changes nothing |

## Issues: what each CLI reads and writes

Both CLIs create, list, view, comment on and close an issue, and edit its own
fields (`gh issue edit`, `glab issue update`). Past the flat issue they part:
**`gh` reads and writes hierarchy, dependencies and the native type itself;
`glab` reads none of them and writes links only while creating an issue.** What a
CLI does not carry is reached through its `api` subcommand — `gh api` / `glab
api`, against REST, or with `graphql` as the endpoint where the schema carries
what REST does not.

| | GitHub — `gh` | GitLab — `glab` |
|---|---|---|
| read a slice's links | `gh issue list --limit <above the slice's total> --json parent,subIssues,subIssuesSummary,blockedBy,blocking,issueType` — one request per 100 issues, the limit defaulting to 30; `gh issue view --json` carries the same fields | none — `glab api graphql`, one request per 50–100 issues; REST reads links one issue per call |
| write hierarchy | `gh issue create --parent`; `gh issue edit --parent`, `--remove-parent`, `--add-sub-issue`, `--remove-sub-issue` | `glab issue create --epic` at creation; afterwards `glab api` |
| write dependencies | `gh issue create --blocked-by`, `--blocking`; `gh issue edit --add-blocked-by`, `--remove-blocked-by`, `--add-blocking`, `--remove-blocking` | `glab issue create`, then `glab api` against issue links — not `--linked-issues --link-type` at creation (`forge-behaviour.md`) |
| write the native type | `gh issue create --type`; `gh issue edit --type`, `--remove-type` | none — `glab api` |
| write the milestone | `-m` on create and edit, `--remove-milestone` | `-m` on `glab issue create` and `glab issue update` |
| read and write the native status | the plugin's [`../scripts/issue-status.mjs`](../scripts/issue-status.mjs) — `gh` carries no status flag or JSON field, so it goes through `gh api`: REST `status` on an issue and `status` when creating or updating one, `repos/{owner}/{repo}/planning-statuses`; GraphQL `Issue.status`, `Repository.planningStatuses`, `setIssueStatus` | the same script — `glab` carries none, so `glab api graphql`: the work item's `STATUS` widget, the type's `allowedStatuses`, `workItemUpdate` with `statusWidget` |
| an issue's or a change request's labels | the plugin's `label-write.mjs` ([`label-lifecycle.md`](label-lifecycle.md)) — `--label`, `--add-label` and `--remove-label` split a name on its commas | the same — `--label` and `--unlabel` split it too |
| writing labels by name, from a script | `repos/{owner}/{repo}/issues/<n>/labels` — POST a JSON body `{"labels": […]}`, DELETE `…/labels/<name>` URL-encoded; a pull request is an issue here | PUT `projects/<id>/issues/<n>` or `…/merge_requests/<n>`, a JSON body with `add_labels` and `remove_labels`, each comma-separated |
| the label set — every name read in, never pasted (`label-lifecycle.md`) | `gh label create`; `gh label edit <name> --name` (a rename), `--color`, `--description`; `gh label delete <name> --yes` | `glab label create`; `glab label edit --label-id <id> --new-name`, `--color`, `--description`; `glab label delete <name>` |
| close as a duplicate | `gh issue close --reason duplicate --duplicate-of <n or URL>`, or the duplicate status with its original (`setIssueStatus` takes `duplicateIssueId`) | none — `glab issue close` takes no reason, and a status marks no duplicate |
| the CLI build it needs | `gh` 2.94.0 for every hierarchy, dependency and type field and flag; 2.88.0 for `--duplicate-of`; 2.73.0 for `closedByPullRequestsReferences`; 2.48.0 for `gh api --slurp` | `glab` 1.64.0 for a working `glab api graphql`; 1.77.0 for `glab milestone list --include-ancestors` |
| the server it needs | GHES 3.17 for types, `parent` and `subIssues`; 3.19 for `blockedBy`, `blocking`, `issueDependenciesSummary` and the dependencies REST; the sub-issues REST is absent on GHES through 3.22; statuses are a public preview of GitHub.com | the tier: `relates_to` on Free; `blocks` / `is_blocked_by`, epics, iterations, weight and statuses on Premium and up — statuses from 18.2 |

What a write does beyond its flag, and the cost and the silent failures of these
reads, are `forge-behaviour.md`'s.

| | GitHub | GitLab |
|---|---|---|
| whether the tracker is there at all | `has_issues` on [the repository](https://docs.github.com/en/rest/repos/repos.md), `hasIssuesEnabled` through `gh repo view --json` — a boolean either way | `issues_access_level` on [the project](https://docs.gitlab.com/api/projects/index.md) — a string, `enabled` or `private` being a tracker and `disabled` none, so a test for a non-empty one passes on every project; `issues_enabled` beside it is the deprecated boolean |
| classification beyond labels | [issue types on the org](https://docs.github.com/en/rest/orgs/issue-types.md), [on the repository](https://docs.github.com/en/rest/repos/issue-types.md) — organisation-owned repositories only, one per issue | [configurable work item types](https://docs.gitlab.com/user/work_items/configurable_work_item_types/index.md) — paid tier, configured on the top-level group, no REST surface |
| hierarchy | [sub-issues REST](https://docs.github.com/en/rest/issues/sub-issues.md) | [epics](https://docs.gitlab.com/user/group/epics/index.md), [work items](https://docs.gitlab.com/user/work_items/index.md), [epics REST](https://docs.gitlab.com/api/epics/index.md) |
| dependencies | [issue dependencies REST](https://docs.github.com/en/rest/issues/issue-dependencies.md) | [linked issues](https://docs.gitlab.com/user/project/issues/related_issues/index.md), [issue links REST](https://docs.gitlab.com/api/issue_links/index.md) |
| labels | [labels REST](https://docs.github.com/en/rest/issues/labels.md) — a description of 100 characters or fewer; [managing labels](https://docs.github.com/en/issues/using-labels-and-milestones-to-track-work/managing-labels.md) — one set for issues and pull requests, a deleted label gone from both | [labels REST](https://docs.gitlab.com/api/labels/index.md); [scoped labels](https://docs.gitlab.com/user/project/labels/index.md) |
| time-boxing | [milestones REST](https://docs.github.com/en/rest/issues/milestones.md) | [milestones REST](https://docs.gitlab.com/api/milestones/index.md) |
| statuses | [about issue statuses](https://docs.github.com/en/issues/tracking-your-work-with-issues/learning-about-issues/about-issue-statuses.md) — its table the default set by key: Backlog, Todo, In progress and In review, Done, Not planned, Duplicate; [planning statuses REST](https://docs.github.com/en/rest/repos/planning-statuses.md) — `404` where the repository has none | [status](https://docs.gitlab.com/user/work_items/status/index.md) — configured on the top-level group, GraphQL only; its default statuses To do, In progress, Done, Won't do, Duplicate |
| the schema, where REST falls short | [issues](https://docs.github.com/en/graphql/reference/issues.md) | [GraphQL](https://docs.gitlab.com/api/graphql/index.md) |

## Closing an issue from a change request

Both forges close an issue by matching a keyword in the request body, and the two
patterns differ:
[GitHub's](https://docs.github.com/en/issues/tracking-your-work-with-issues/using-issues/linking-a-pull-request-to-an-issue.md)
is fixed, while
[GitLab's](https://docs.gitlab.com/user/project/issues/managing_issues/index.md)
matches more words and is
[redefinable on a self-managed instance](https://docs.gitlab.com/administration/issue_closing_pattern/index.md).
A keyword in a request into any other base closes nothing when that request merges; one in a
commit message closes its issue once the commit reaches the default branch.
