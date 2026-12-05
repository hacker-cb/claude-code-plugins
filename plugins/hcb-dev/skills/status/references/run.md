# A run's slice — whether its request merged

What `hcb-dev:status` reads for a standalone run in request mode, per slice: whether the slice's
change request merged, told by the repository the slice publishes to rather than by its branch
name alone.

```bash
SLICE="<the slice's branch>"
# Where THIS slice publishes — the checkout may stand on another branch, and in a fork workflow
# the two differ. `remotes.push` is a remote's NAME, and a remote may push somewhere else again.
PUSH_REMOTE="$(git config --get "branch.$SLICE.pushRemote" || git config --get remote.pushDefault \
  || git config --get "branch.$SLICE.remote" \
  || node "<plugin root>/scripts/resolve-base.mjs" | jq -r '.remotes.push // ""')"
PUSH_URL="$(git remote get-url --push "$PUSH_REMOTE")"
# GitHub — `--head` matches the branch NAME across every head repository, forks included
gh repo view "$PUSH_URL" --json id,nameWithOwner
gh pr list --head "$SLICE" --state merged --limit 1000 --json number,url,mergedAt,headRepository
# GitLab — `source_project_id` against the project's own, which the same view answers
glab repo view "$PUSH_URL" --output json
glab mr list --source-branch "$SLICE" --merged --per-page 100 --output json   # --page 2, 3… while a page comes back full
```

An empty `PUSH_REMOTE` or `PUSH_URL` leaves the identity unread, and with it the slice's merged state —
that is a bullet of `## The picture`, never a slice printed unmerged. A request whose head is not
that repository by identity is another project's
([`../../../references/forge-behaviour.md`](../../../references/forge-behaviour.md)) — a fork keeps the
upstream's name — and the slice stays unmerged until one of that repository's own says otherwise.
A listing that came back as long as its limit is not whole: no request of that repository in it
leaves the merged state unread, never unmerged.
