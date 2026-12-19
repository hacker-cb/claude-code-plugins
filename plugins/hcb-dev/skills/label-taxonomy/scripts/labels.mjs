#!/usr/bin/env node
// labels.mjs — read a repository's label set and every carrier of it, and check a proposed set and
// a relabelling plan against what was read, apply the plan, and verify it. Prints JSON. A label put on
// or taken off a carrier goes through `scripts/label-write.mjs`; a native status read or set, through
// `scripts/issue-status.mjs`.
//
// usage:
//   node labels.mjs snapshot --out <file> [--forge gh|glab] [--host <host>] [--repo <path>] [--repo-dir <path>]
//   node labels.mjs check-set --snapshot <file> --plan <file>
//   node labels.mjs check-roles --snapshot <file> --roles <file> [--plan <file>] [--rows <dir> --population <scope>]
//   node labels.mjs verify --snapshot <file> --approved <file> --plan <file>
//   node labels.mjs apply --snapshot <file> --plan <file> --journal <file> [--repo-dir <path>]
//
// `snapshot` writes the set, the default branch, and every carrier with its labels to --out —
// issues (GitLab: every work item), change requests, and discussions where GitHub keeps them; an
// issue with `parent` (it has children) and `closedBy`, the full references of the requests that
// close it. It prints what it read: `read`, `complete` (false where a listing came back short or
// cut), `unavailable` (what this forge or server does not carry), `reason`, and `statuses` — whether
// the repository's native statuses were read (`read`), whether it offers any (`supported`), how many
// (`count`), and why not (`reason`). Where it offers them, the snapshot holds them (`statuses`: name,
// key, state) and each issue its own (`status`: { name, key }, or null for none); an issue whose
// status was not read — a GitLab type without the status widget — has no `status` key at all.
// `complete` speaks of the labels alone. `check-roles` and
// `verify` answer `complete` too: nothing a snapshot read short says is the whole.
// `check-roles` lists under `bothWays` each carrier whose kind stands in a native type and a label
// both: whether the two agree is the reader's to judge.
//
// The plan (`--plan`) is JSON: { "create": [{ "name", "color", "description" }],
// "edit": [{ "name", "newName"?, "color"?, "description"? }], "delete": [name],
// "relabel": [{ "kind": "issue"|"request", "number", "add": [name], "remove": [name] }],
// "stages": [{ "label", "name" }], "status": [{ "number", "name", "label" }] }, a colour six hex
// digits without `#`. `stages` maps each stage label to the native status it means, named exactly as
// the snapshot lists it; a relabel row takes one off an issue only with a `status` row, or where the
// issue stands at that status or further on. A `status` row puts an open issue in the status its
// stage label maps to, in place of that label, which the issue holds and its relabel row takes off;
// it never moves the issue back, nor inside one category, nor goes on an issue a change request is
// linked to, save one read closed without a merge. `check-set` answers `closes` beside `problems` —
// the open issues a status of a closed category will close, which `check-roles` reads as closed — and
// `notes`, what it could not check. The roles (`--roles`) are JSON: { "families": [{ "prefix", "leaf": [min,
// max|null], "parent": [...], "request": [...], "whileOpen": bool? }], "skip": [name], "nativeKind":
// "<prefix>"?, "nativeTypes": [name]?, "parentLabel": name? }: `nativeKind` the prefix whose role a
// native type may carry instead — any GitHub issue type, or only the types `nativeTypes` names (on
// GitLab only those, every work item having a type by being one); `parentLabel` the label that marks
// a parent where the server carries no hierarchy.
//
// `apply` writes a plan `check-set` passes, onto the repository its snapshot read: renames, then
// creates, then edits, then each status row, then each relabel row, then deletions. A status row whose
// issue's labels, status or state moved since the snapshot is skipped, and one whose status the forge
// now lists otherwise stops the run; the stage label comes off only an issue standing in its row's
// status or further on, the rest of its relabel row running either way. Every write is read back, and a step
// that did not land as planned stops the run; each step is recorded in --journal, and a run over the
// same journal skips what is done. A status row on an issue a change request was linked to since the
// snapshot is skipped. A status write that ran and did not read back is journalled
// `uncertain`, and so is one whose run ended with no answer: a run over the journal reads it again —
// `done` where it landed — and never resends it, stopping again where it has not. A carrier whose labels moved since the snapshot is skipped, and
// a label something still holds is not deleted. It answers `applied` (true once every step is done
// or skipped), `stopped` (the step and why), `steps`, `problems` (check-set's, where it refused).
//
// Exit: 0 whenever an answer is printed; 2 called wrong.

import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  STATUS_RANK, dirOk, glStatusKey, hostOk, labelNameOk, parsePages, projectPathOk, repoOk, resolveRepository, runner, sameLabel, text, why, writeAll,
} from '../../../scripts/lib/forge.mjs';

const usage = 'usage: node labels.mjs <snapshot|check-set|check-roles|verify|apply> [flags] — see the header of this file';
const die = (msg) => { writeAll(2, `labels: ${msg}\n${usage}\n`); process.exit(2); };

const SPEC = {
  snapshot: ['--out', '--forge', '--host', '--repo', '--repo-dir'],
  'check-set': ['--snapshot', '--plan'],
  'check-roles': ['--snapshot', '--roles', '--plan', '--rows', '--population'],
  verify: ['--snapshot', '--approved', '--plan'],
  apply: ['--snapshot', '--plan', '--journal', '--repo-dir'],
};
const [cmd, ...rest] = process.argv.slice(2);
if (!cmd || !Object.hasOwn(SPEC, cmd)) die(`the first word is one of ${Object.keys(SPEC).join(', ')}`);
const opts = {};
for (let i = 0; i < rest.length; i += 1) {
  const flag = rest[i];
  if (!SPEC[cmd].includes(flag)) die(`${cmd} takes no ${flag}`);
  if (i + 1 >= rest.length || rest[i + 1] === '' || rest[i + 1].startsWith('--')) die(`${flag} takes a value`);
  if (Object.hasOwn(opts, flag)) die(`${flag} given twice`);
  opts[flag] = rest[i += 1];
}
const parseOut = (r) => { try { return JSON.parse(r.out); } catch { return null; } };
const out = (answer) => { writeAll(1, `${JSON.stringify(answer, null, 2)}\n`); process.exit(0); };
const readJson = (file, flag) => {
  try { return JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, '')); } catch { return die(`${flag} '${file}' is not a JSON file`); }
};
const ranked = (s) => Boolean(s) && Object.hasOwn(STATUS_RANK, s.key ?? '');
// Keys that say why work closed without being done: a reason, never a stage a label moves to.
const CLOSINGS = ['not_planned', 'duplicate'];
// Whether an issue in `status` and `state` stands where `target` takes it, or further on: in that
// status, of the same category still, or in a category past it — and a closed issue past every stage.
// An open issue in a status of a closed category stands nowhere this can order: the forge left it
// open, so it reaches no stage.
const openInClosed = (status, state) => state !== 'closed' && ranked(status) && STATUS_RANK[status.key] === STATUS_RANK.completed;
const reaches = (status, state, target) => state === 'closed'
  || (!openInClosed(status, state) && ((Boolean(status) && status.name === target.name && status.key === target.key)
  || (ranked(status) && ranked(target) && STATUS_RANK[status.key] > STATUS_RANK[target.key])));
// `scripts/issue-status.mjs` on one repository: its answer, or an unread one where it printed none.
const statusScript = fileURLToPath(new URL('../../../scripts/issue-status.mjs', import.meta.url));
const issueStatus = (args, dir) => {
  const r = spawnSync(process.execPath, [statusScript, ...args, '--repo-dir', dir], { encoding: 'utf8', timeout: 300000 });
  try { return JSON.parse(r.stdout); } catch {
    // No answer is no word on a write it may have sent.
    return { read: false, answered: false, reason: `issue-status answered nothing: ${(r.stderr || '').trim().split('\n').pop() || 'no detail'}` };
  }
};

// ---------------------------------------------------------------- snapshot
function snapshot() {
  if (!opts['--out']) die('snapshot takes --out <file>');
  const dir = opts['--repo-dir'] ?? process.cwd();
  if (!dirOk(dir)) die(`--repo-dir '${dir}' is not a directory`);
  const forgeArg = opts['--forge'] ?? null;
  if (forgeArg !== null && forgeArg !== 'gh' && forgeArg !== 'glab') die('--forge takes gh or glab');
  if (opts['--host'] && !hostOk(opts['--host'])) die('--host takes a forge host');
  if (opts['--repo'] && !projectPathOk(opts['--repo'])) die(`--repo '${opts['--repo']}' is not a repository path`);
  if (opts['--repo'] && forgeArg === null) die('--repo takes --forge with it');
  // `gh repo view` without a repository asks the CLI's own default host, never the one named.
  if (forgeArg === 'gh' && opts['--host'] && !opts['--repo']) die('--host on GitHub takes --repo with it');
  if (opts['--repo'] && forgeArg === 'gh' && !repoOk(opts['--repo'])) die('--repo on GitHub takes owner/name');

  const answer = { read: false, complete: null, forge: null, host: null, path: null, file: opts['--out'], counts: null, unavailable: [], reason: null };
  const resolved = resolveRepository({ dir, forge: forgeArg, host: opts['--host'] ?? null, repo: opts['--repo'] ?? null });
  if (resolved.reason) out({ ...answer, reason: text(resolved.reason) });
  const { forge, host, path } = resolved;
  Object.assign(answer, { forge, host, path });
  const cli = runner(dir, forge);
  const shortfalls = [];
  const unread = (what, r) => out({ ...answer, reason: text(`could not read ${what}: ${why(r)}`) });

  const parse = (r) => { try { return JSON.parse(r.out); } catch { return null; } };
  const one = (what, endpoint) => {
    const r = cli(['api', '--hostname', host, endpoint], 60000);
    if (!r.ok) unread(what, r);
    return parse(r) ?? out({ ...answer, reason: `${what} answered with something that is not JSON` });
  };
  // A GraphQL listing to its last page, one call a page: a whole listing in one answer outgrows
  // what a child process may hand back. Variables go as -f, a string each: -F would read a
  // number, a boolean or an `@file` out of an owner's name.
  // `soft` names errors that leave the listing unanswered without failing the snapshot: the walk then
  // answers null, for a caller asking again without what they are about. An error at an issue's
  // status marks that issue's status unread, and leaves its labels whole.
  const walk = (what, query, vars, pick, soft = null) => {
    const items = [];
    let after = null;
    let total = null;
    for (let page = 0; ; page += 1) {
      if (page === 10000) { shortfalls.push(`${what}: stopped after ${page} pages`); break; }
      const args = ['api', 'graphql', '--hostname', host, '-f', `query=${query}`];
      for (const [k, v] of Object.entries({ ...vars, ...(after ? { after } : {}) })) args.push('-f', `${k}=${v}`);
      const r = cli(args, 120000);
      const v = parse(r);
      const raw = (Array.isArray(v?.errors) ? v.errors : []).filter(Boolean);
      const conn = pick(v?.data);
      if ((!conn || !Array.isArray(conn.nodes)) && soft && raw.length && raw.every(soft)) return null;
      const at = (e) => (Array.isArray(e.path) && e.path.includes('status') ? e.path[e.path.indexOf('nodes') + 1] : undefined);
      const errors = raw.filter((e) => !(Number.isInteger(at(e)) && conn?.nodes?.[at(e)])).map((e) => String(e?.message ?? ''));
      for (const e of raw) if (Number.isInteger(at(e)) && conn?.nodes?.[at(e)]) conn.nodes[at(e)].statusUnread = true;
      if (!conn || !Array.isArray(conn.nodes)) {
        if (!r.ok) unread(what, r);
        out({ ...answer, reason: text(`${what} answered without its list${errors.length ? ` — ${errors.join('; ')}` : ''}`) });
      }
      if (errors.length) shortfalls.push(`${what}: ${errors.join('; ')}`);
      total ??= Number.isInteger(conn.totalCount) ? conn.totalCount : (Number.isInteger(conn.count) ? conn.count : null);
      // A node the server could not resolve comes back null beside an error: it is not read.
      items.push(...conn.nodes.filter((n) => n && typeof n === 'object'));
      if (!conn.pageInfo?.hasNextPage) break;
      if (!conn.pageInfo.endCursor || conn.pageInfo.endCursor === after) { shortfalls.push(`${what}: the cursor did not advance`); break; }
      after = conn.pageInfo.endCursor;
    }
    if (total === null || items.length !== total) shortfalls.push(`${what}: ${items.length} of ${total ?? 'an unknown number'} read`);
    return items;
  };
  // A carrier's labels, or none and a shortfall where they came back cut or not at all.
  const labelsOf = (conn, what, key, total) => {
    const nodes = Array.isArray(conn?.nodes) ? conn.nodes.filter((l) => typeof l?.[key] === 'string') : null;
    if (!nodes) { shortfalls.push(`${what}: its labels are unread`); return []; }
    if (!Number.isInteger(conn[total]) || conn[total] > nodes.length) shortfalls.push(`${what}: its labels are cut`);
    return nodes.map((l) => l[key]);
  };

  // The requests that close an issue: null where the server carries none, or where the list came
  // back cut or with an entry unread — a short read.
  const closers = (asked, conn, what, ref) => {
    if (!asked) return null;
    const refs = Array.isArray(conn?.nodes) ? conn.nodes.map(ref) : null;
    const total = Number.isInteger(conn?.totalCount) ? conn.totalCount : conn?.count;
    if (!refs || refs.includes(null) || !Number.isInteger(total) || total > refs.length) {
      shortfalls.push(`${what}: its closing requests are cut`);
      return null;
    }
    return refs;
  };

  const snap = {
    forge, host, path, readAt: new Date().toISOString(), defaultBranch: null, set: [], issues: [], requests: [], discussions: [],
    statuses: null, statusRead: null, unavailable: [],
  };
  const enc = encodeURIComponent(path);
  const setOf = (what, endpoint) => {
    const r = cli(['api', '--hostname', host, '--paginate', endpoint], 300000);
    if (!r.ok) unread(what, r);
    const pages = parsePages(r.out);
    if (!pages || pages.some((p) => !Array.isArray(p))) out({ ...answer, reason: `${what} answered with something that is not a list` });
    return pages.flat();
  };
  // The repository's statuses, read by the script that writes them: an issue's own is asked below
  // only where the repository offers any. Unread is not "none", and leaves the labels whole.
  const sv = issueStatus(['--forge', forge, '--host', host, '--repo', path], dir);
  const statusRead = { read: sv?.read === true, supported: null, count: null, reason: null };
  if (statusRead.read) statusRead.supported = sv.supported === true;
  if (statusRead.supported && Array.isArray(sv.statuses)) {
    snap.statuses = sv.statuses.map(({ name, key, state }) => ({ name, key, state }));
    statusRead.count = snap.statuses.length;
  } else {
    if (statusRead.supported) Object.assign(statusRead, { read: false, supported: null });
    statusRead.reason = text(sv?.reason ?? (statusRead.read ? 'the repository offers no native statuses' : 'issue-status answered without its statuses'));
    if (statusRead.read) snap.unavailable.push('native issue statuses');
  }
  snap.statusRead = statusRead;
  const statusesOffered = snap.statuses !== null;

  if (forge === 'gh') {
    const repo = one('the repository', `repos/${path}`);
    snap.defaultBranch = repo?.default_branch ?? null;
    snap.set = setOf('the label set', `repos/${path}/labels?per_page=100`).map((l) => ({
      name: l.name, id: l.id ?? null, color: l.color ?? null, description: l.description ?? null,
      archived: Boolean(l.archived_at), inherited: false,
    }));
    // What this server's schema carries, asked once: a field it lacks fails the whole query.
    const schema = cli(['api', 'graphql', '--hostname', host, '-f', 'query={issue:__type(name:"Issue"){fields{name args{name}}}}'], 60000);
    const fields = parse(schema)?.data?.issue?.fields;
    if (!Array.isArray(fields)) {
      if (!schema.ok) unread('the schema', schema);
      out({ ...answer, reason: 'the schema answered without the fields of an issue' });
    }
    const has = (field, arg) => fields.some((x) => x?.name === field && (!arg || x.args?.some((a) => a?.name === arg)));
    const f = {
      children: has('subIssuesSummary'), type: has('issueType'), reason: has('stateReason'),
      closedBy: has('closedByPullRequestsReferences', 'includeClosedPrs'), status: statusesOffered && has('status'),
    };
    if (!f.children) snap.unavailable.push('sub-issue counts');
    if (!f.type) snap.unavailable.push('native issue types');
    if (!f.reason) snap.unavailable.push('the reason an issue closed');
    if (!f.closedBy) snap.unavailable.push('the change request that closed an issue');
    if (statusesOffered && !f.status) snap.unavailable.push('the status of each issue');
    const [owner, name] = path.split('/');
    const vars = { owner, name };
    const head = 'query($owner:String!,$name:String!,$after:String){repository(owner:$owner,name:$name){';
    const labels = 'labels(first:100){totalCount nodes{name}}';
    snap.issues = walk('issues', `${head}
      issues(first:100,after:$after,states:[OPEN,CLOSED],orderBy:{field:CREATED_AT,direction:ASC}){totalCount pageInfo{hasNextPage endCursor}
      nodes{number id state author{__typename} ${labels} ${f.reason ? 'stateReason' : ''}
      ${f.children ? 'subIssuesSummary{total}' : ''} ${f.type ? 'issueType{name}' : ''} ${f.status ? 'status{name category{key}}' : ''}
      ${f.closedBy ? 'closedByPullRequestsReferences(first:100,includeClosedPrs:true){totalCount nodes{number repository{nameWithOwner}}}' : ''}}}}}`,
    vars, (d) => d?.repository?.issues).map((n) => {
      const children = Number.isInteger(n.subIssuesSummary?.total) ? n.subIssuesSummary.total : null;
      return {
        number: n.number, id: n.id, state: n.state === 'OPEN' ? 'open' : 'closed', reason: n.stateReason ?? null,
        bot: n.author?.__typename === 'Bot', labels: labelsOf(n.labels, `issue ${n.number}`, 'name', 'totalCount'),
        children, parent: children === null ? null : children > 0, type: n.issueType?.name ?? null,
        ...(f.status && !n.statusUnread ? { status: n.status ? { name: n.status.name, key: n.status.category?.key ?? null } : null } : {}),
        closedBy: closers(f.closedBy, n.closedByPullRequestsReferences, `issue ${n.number}`,
          (p) => (typeof p?.repository?.nameWithOwner === 'string' && Number.isInteger(p.number) ? `${p.repository.nameWithOwner}#${p.number}` : null)),
      };
    });
    snap.requests = walk('pull requests', `${head}
      pullRequests(first:100,after:$after,states:[OPEN,MERGED,CLOSED],orderBy:{field:CREATED_AT,direction:ASC}){totalCount pageInfo{hasNextPage endCursor}
      nodes{number id state baseRefName author{__typename} ${labels}}}}}`,
    vars, (d) => d?.repository?.pullRequests).map((n) => ({
      number: n.number, id: n.id, state: String(n.state).toLowerCase(), base: n.baseRefName,
      bot: n.author?.__typename === 'Bot', labels: labelsOf(n.labels, `pull request ${n.number}`, 'name', 'totalCount'),
    }));
    // Discussions carry labels too, where the repository keeps them.
    if (repo?.has_discussions === true) {
      snap.discussions = walk('discussions', `${head}
        discussions(first:100,after:$after){totalCount pageInfo{hasNextPage endCursor} nodes{number id ${labels}}}}}`,
      vars, (d) => d?.repository?.discussions).map((n) => ({
        number: n.number, id: n.id, labels: labelsOf(n.labels, `discussion ${n.number}`, 'name', 'totalCount'),
      }));
    }
  } else {
    snap.defaultBranch = one('the project', `projects/${enc}`)?.default_branch ?? null;
    snap.set = setOf('the label set', `projects/${enc}/labels?per_page=100&include_ancestor_groups=true`).map((l) => ({
      name: l.name, id: l.id ?? null, color: typeof l.color === 'string' ? l.color.replace(/^#/, '') : null,
      description: l.description ?? null, archived: l.archived === true, inherited: l.is_project_label === false,
    }));
    // Whether this server carries the requests that close a work item, asked by naming them: a
    // `__type` probe gitlab.com answers with its whole schema. Refused as a field or type it lacks,
    // it carries none; refused otherwise, the snapshot is unread.
    const probe = cli(['api', 'graphql', '--hostname', host, '-f', `query=query($fullPath:ID!){project(fullPath:$fullPath){workItems(first:0){nodes{widgets{
      ... on WorkItemWidgetDevelopment{closingMergeRequests(first:0){count}}}}}}}`, '-f', `fullPath=${path}`], 60000);
    const pv = parse(probe);
    const lacks = (e) => ['undefinedField', 'undefinedType'].includes(e?.extensions?.code)
      && (e.extensions.fieldName === 'closingMergeRequests' || e.extensions.typeName === 'WorkItemWidgetDevelopment');
    const perrs = Array.isArray(pv?.errors) ? pv.errors : [];
    // GitLab answers a project it will not show with `null` and no error.
    if (pv?.data && pv.data.project === null && !perrs.length) out({ ...answer, reason: 'the project was not found, or this token cannot see it' });
    const carried = Boolean(pv?.data?.project) && !perrs.length;
    if (!carried && !(perrs.length && perrs.every(lacks))) {
      if (!probe.ok && !perrs.length) unread('the schema', probe);
      out({ ...answer, reason: text(`the schema answered without saying whether a work item names its closing requests${perrs.length ? ` — ${perrs.map((e) => String(e?.message ?? '')).join('; ')}` : ''}`) });
    }
    const closing = carried;
    if (!closing) snap.unavailable.push('the change request that closed an issue');
    snap.unavailable.push('the reason an issue closed');
    const vars = { fullPath: path };
    const head = 'query($fullPath:ID!,$after:String){project(fullPath:$fullPath){';
    const labels = 'labels(first:100){count nodes{title}}';
    // Every work item type the project holds — issues, incidents, tasks — carries labels.
    const items = (withStatus) => walk('work items', `${head}
      workItems(first:100,after:$after,sort:CREATED_ASC){count pageInfo{hasNextPage endCursor}
      nodes{iid id state workItemType{name} author{bot} widgets{type ... on WorkItemWidgetLabels{${labels}}
      ... on WorkItemWidgetHierarchy{hasChildren children(first:1){count}}
      ${withStatus ? '... on WorkItemWidgetStatus{status{name category}}' : ''}
      ${closing ? '... on WorkItemWidgetDevelopment{closingMergeRequests(first:100){count nodes{mergeRequest{reference(full:true)}}}}' : ''}}}}}}`,
    vars, (d) => d?.project?.workItems, withStatus ? (e) => e?.extensions?.typeName === 'WorkItemWidgetStatus'
      || (Array.isArray(e?.path) && e.path.some((x) => String(x).includes('WorkItemWidgetStatus'))) : null);
    // A server that lists the statuses and refuses the work item's own widget is read without it.
    let read = statusesOffered ? items(true) : null;
    const withStatus = read !== null;
    if (!withStatus) {
      read = items(false);
      if (statusesOffered) snap.unavailable.push('the status of each work item');
    }
    snap.issues = read.map((w) => {
      const by = {};
      for (const x of Array.isArray(w.widgets) ? w.widgets : []) if (x?.type) by[x.type] = x;
      const h = by.HIERARCHY;
      return {
        number: Number(w.iid), id: w.id, state: w.state === 'OPEN' ? 'open' : 'closed', reason: null,
        bot: typeof w.author?.bot === 'boolean' ? w.author.bot : null,
        labels: by.LABELS ? labelsOf(by.LABELS.labels, `work item ${w.iid}`, 'title', 'count') : [],
        // `hasChildren` holds where the children themselves are hidden from this token.
        // A type without the hierarchy widget leaves its children unread, not absent.
        children: h ? (h.children?.count ?? null) : null, parent: h ? h.hasChildren === true : null,
        type: w.workItemType?.name ?? null,
        // The repository's list is the Issue type's: an issue's status is read against it, and another
        // type's, or one without the widget, is unread.
        ...(withStatus && by.STATUS && !w.statusUnread && w.workItemType?.name === 'Issue' ? { status: by.STATUS.status ? {
          name: by.STATUS.status.name, key: glStatusKey(by.STATUS.status.category),
        } : null } : {}),
        closedBy: closers(closing && by.DEVELOPMENT !== undefined, by.DEVELOPMENT?.closingMergeRequests, `work item ${w.iid}`,
          (m) => (typeof m?.mergeRequest?.reference === 'string' ? m.mergeRequest.reference : null)),
      };
    });
    snap.requests = walk('merge requests', `${head}
      mergeRequests(first:100,after:$after,sort:CREATED_ASC){count pageInfo{hasNextPage endCursor}
      nodes{iid id state targetBranch author{bot} ${labels}}}}}`,
    vars, (d) => d?.project?.mergeRequests).map((m) => ({
      number: Number(m.iid), id: m.id,
      // `locked` is a request mid-merge: still open.
      state: m.state === 'opened' || m.state === 'locked' ? 'open' : m.state, base: m.targetBranch,
      bot: typeof m.author?.bot === 'boolean' ? m.author.bot : null,
      labels: labelsOf(m.labels, `merge request ${m.iid}`, 'title', 'count'),
    }));
  }

  snap.complete = shortfalls.length === 0;
  try { writeFileSync(opts['--out'], `${JSON.stringify(snap, null, 1)}\n`); } catch {
    out({ ...answer, reason: `could not write ${opts['--out']}` });
  }
  out({
    ...answer, read: true, complete: snap.complete, unavailable: snap.unavailable,
    counts: { labels: snap.set.length, issues: snap.issues.length, requests: snap.requests.length, discussions: snap.discussions.length },
    statuses: snap.statusRead, reason: shortfalls.length ? text(shortfalls.join('; ')) : null,
  });
}

// ---------------------------------------------------------------- plan and snapshot readers
const loadSnapshot = (flag = '--snapshot') => {
  if (!opts[flag]) die(`${cmd} takes ${flag} <file>`);
  const s = readJson(opts[flag], flag);
  if (!s || !Array.isArray(s.set) || !Array.isArray(s.issues) || !Array.isArray(s.requests) || !Array.isArray(s.discussions)
    || (s.forge !== 'gh' && s.forge !== 'glab') || typeof s.complete !== 'boolean' || !Object.hasOwn(s, 'defaultBranch')) {
    die(`${flag} is not a file \`snapshot\` wrote`);
  }
  return s;
};
const descOk = (d) => d === undefined || d === null || typeof d === 'string';
const loadPlan = (required, forge) => {
  if (!opts['--plan']) { if (required) die(`${cmd} takes --plan <file>`); return { create: [], edit: [], delete: [], relabel: [], status: [], stages: [] }; }
  const p = readJson(opts['--plan'], '--plan');
  if (p === null || typeof p !== 'object' || Array.isArray(p)) die('--plan is a JSON object');
  const plan = {
    create: p?.create ?? [], edit: p?.edit ?? [], delete: p?.delete ?? [], relabel: p?.relabel ?? [], status: p?.status ?? [], stages: p?.stages ?? [],
  };
  if (![plan.create, plan.edit, plan.delete, plan.relabel, plan.status, plan.stages].every(Array.isArray)) {
    die('--plan: create, edit, delete, relabel, status and stages are lists');
  }
  for (const c of plan.create) {
    if (!labelNameOk(c?.name) || typeof c.color !== 'string' || !descOk(c.description)) die('--plan: a create is { name, color, description }');
  }
  for (const e of plan.edit) {
    if (!labelNameOk(e?.name) || (e.newName !== undefined && !labelNameOk(e.newName))
      || (e.color !== undefined && typeof e.color !== 'string') || !descOk(e.description)) die('--plan: an edit is { name, newName?, color?, description? }');
  }
  for (const d of plan.delete) if (!labelNameOk(d)) die('--plan: a delete that is not a label name');
  const same = sameLabel(forge);
  const rows = new Set();
  for (const r of plan.relabel) {
    if ((r?.kind !== 'issue' && r?.kind !== 'request') || !Number.isInteger(r.number) || r.number < 1
      || ![r.add ?? [], r.remove ?? []].every((l) => Array.isArray(l) && l.every(labelNameOk))) die('--plan: a relabel row is { kind, number, add, remove }');
    // One row a carrier, and no name both added and taken off: the writer refuses either.
    if (rows.has(`${r.kind} ${r.number}`)) die(`--plan: two relabel rows for ${r.kind} ${r.number}`);
    rows.add(`${r.kind} ${r.number}`);
    const both = (r.add ?? []).find((n) => (r.remove ?? []).some((m) => same(m, n)));
    if (both !== undefined) die(`--plan: ${r.kind} ${r.number} both adds and takes off ${both}`);
  }
  const statusRows = new Set();
  for (const r of plan.status) {
    // A status's name is the forge's own text, compared whole.
    if (!Number.isInteger(r?.number) || r.number < 1 || typeof r.name !== 'string' || r.name === '' || !labelNameOk(r.label)
      || (r.kind !== undefined && r.kind !== 'issue')) die('--plan: a status row is { number, name, label }, on an issue');
    if (statusRows.has(r.number)) die(`--plan: two status rows for issue ${r.number}`);
    statusRows.add(r.number);
  }
  for (const [i, g] of plan.stages.entries()) {
    if (!labelNameOk(g?.label) || typeof g.name !== 'string' || g.name === '') die('--plan: a stage is { label, name }');
    if (plan.stages.findIndex((o) => same(o.label, g.label)) !== i) die(`--plan: two stages for ${g.label}`);
  }
  return plan;
};

// The plan's renames, as a function from a name to the one it will carry.
const renamer = (plan, same) => {
  const renames = plan.edit.filter((e) => e.newName !== undefined);
  return (n) => renames.find((e) => same(e.name, n))?.newName ?? n;
};
// The labels a carrier holds once the plan's renames and its own row are applied.
const afterPlan = (snap, plan) => {
  const same = sameLabel(snap.forge);
  const rename = renamer(plan, same);
  const rows = new Map(plan.relabel.map((r) => [`${r.kind}:${r.number}`, r]));
  // A status of a closed category closes its issue.
  const closes = new Set((plan.status ?? []).filter((r) => Array.isArray(snap.statuses)
    && snap.statuses.find((s) => s.name === r.name)?.state === 'closed').map((r) => r.number));
  const apply = (kind) => (c) => {
    const row = rows.get(`${kind}:${c.number}`);
    let labels = c.labels.map(rename);
    if (row) {
      const remove = (row.remove ?? []).map(rename);
      labels = labels.filter((l) => !remove.some((n) => same(n, l)));
      for (const n of (row.add ?? []).map(rename)) if (!labels.some((l) => same(l, n))) labels.push(n);
    }
    return { ...c, labels, ...(kind === 'issue' && closes.has(c.number) ? { state: 'closed' } : {}) };
  };
  return { issues: snap.issues.map(apply('issue')), requests: snap.requests.map(apply('request')), discussions: snap.discussions.map(apply('discussion')) };
};

// ---------------------------------------------------------------- check-set
function checkSet() {
  const snap = loadSnapshot();
  const plan = loadPlan(true, snap.forge);
  const problems = setProblems(snap, plan);
  const refused = new Set(problems.filter((x) => x.op === 'status').map((x) => x.name));
  const notes = plan.status.length && !carriesClosers(snap)
    ? ['this server names no change request linked to an issue, so a status row is not checked against one'] : [];
  out({ ok: problems.length === 0, forge: snap.forge, problems, closes: closing(snap, plan).filter((n) => !refused.has(`issue ${n}`)), notes });
}
// The status a row names, and the issue it goes on, as the snapshot read them.
const statusOf = (snap, r) => ({
  status: Array.isArray(snap.statuses) ? snap.statuses.find((s) => s.name === r.name) : undefined,
  issue: snap.issues.find((c) => c.number === r.number),
});
// Whether the snapshot's server names the change requests linked to an issue at all.
const carriesClosers = (snap) => !(snap.unavailable ?? []).includes('the change request that closed an issue');
// The change requests linked to an issue that may still move its status — any not read closed
// without a merge — or null where they are unread. A request of another repository is unread.
const requestsByNumber = new WeakMap();
const linkedLive = (snap, issue) => {
  if (!carriesClosers(snap)) return [];
  if (!Array.isArray(issue.closedBy)) return null;
  if (!issue.closedBy.length) return [];
  if (!requestsByNumber.has(snap)) requestsByNumber.set(snap, new Map(snap.requests.map((c) => [String(c.number), c])));
  const byNumber = requestsByNumber.get(snap);
  const sep = snap.forge === 'gh' ? '#' : '!';
  // Both forges find a repository by its path whatever its case.
  const here = String(snap.path ?? '').toLowerCase();
  return issue.closedBy.filter((ref) => {
    const i = typeof ref === 'string' ? ref.lastIndexOf(sep) : -1;
    const req = i > 0 && ref.slice(0, i).toLowerCase() === here ? byNumber.get(ref.slice(i + 1)) : undefined;
    return req?.state !== 'closed';
  });
};
// The open issues a status row closes: a status of a closed category closes its issue.
const closing = (snap, plan) => plan.status.filter((r) => {
  const { status, issue } = statusOf(snap, r);
  return status?.state === 'closed' && issue?.state === 'open';
}).map((r) => r.number);
function setProblems(snap, plan) {
  const same = sameLabel(snap.forge);
  const problems = [];
  const flag = (op, name, problem) => problems.push({ op, name, problem });
  const held = (n) => snap.set.find((l) => same(l.name, n));
  const colourOk = (c) => typeof c === 'string' && /^[0-9a-fA-F]{6}$/.test(c);
  const descFits = (d) => typeof d !== 'string' || snap.forge !== 'gh' || [...d].length <= 100;

  for (const [i, c] of plan.create.entries()) {
    if (held(c.name)) flag('create', c.name, 'already in the set');
    if (plan.create.findIndex((o) => same(o.name, c.name)) !== i) flag('create', c.name, 'created twice by the plan');
    if (!colourOk(c.color)) flag('create', c.name, 'the colour is not six hex digits without #');
    if (!descFits(c.description)) flag('create', c.name, 'the description is over 100 characters, GitHub\'s limit');
    if (snap.forge === 'glab' && c.name.includes(',')) flag('create', c.name, 'GitLab refuses a comma in a label name');
  }
  for (const [i, e] of plan.edit.entries()) {
    const l = held(e.name);
    if (!l) { flag('edit', e.name, 'not in the set'); continue; }
    if (plan.edit.findIndex((o) => same(o.name, e.name)) !== i) flag('edit', e.name, 'edited twice by the plan: one row a label');
    if (plan.delete.some((d) => same(d, e.name))) flag('edit', e.name, 'edited and deleted by the same plan');
    if (l.inherited) flag('edit', e.name, 'a label its group passes down: the project cannot change it');
    if (e.color !== undefined && !colourOk(e.color)) flag('edit', e.name, 'the colour is not six hex digits without #');
    if (!descFits(e.description)) flag('edit', e.name, 'the description is over 100 characters, GitHub\'s limit');
    if (e.newName !== undefined && snap.forge === 'glab' && e.newName.includes(',')) flag('edit', e.name, 'GitLab refuses a comma in a label name');
  }
  // A rename lands on a free name: not one the set keeps, not one another rename or a create takes.
  // A rename chain or cycle — one label taking a name another is leaving — is refused whole: the
  // order that would make it safe is not the plan's to guess.
  const renames = plan.edit.filter((e) => e.newName !== undefined);
  for (const e of renames) {
    const target = held(e.newName);
    if (target && !same(target.name, e.name)) {
      flag('edit', e.name, renames.some((o) => same(o.name, e.newName)) ? 'renames into a name another rename is leaving: a chain or a cycle' : `renames into ${e.newName}, which the set keeps`);
    }
    if (renames.filter((o) => same(o.newName, e.newName)).length > 1) flag('edit', e.name, `two renames take ${e.newName}`);
    if (plan.create.some((c) => same(c.name, e.newName))) flag('edit', e.name, `a create takes ${e.newName} too`);
  }
  // A deletion stands only on carriers read whole, and only where the plan takes the label off each.
  const after = afterPlan(snap, plan);
  const carriers = [...after.issues.map((c) => ({ kind: 'issue', c })), ...after.requests.map((c) => ({ kind: 'request', c })),
    ...after.discussions.map((c) => ({ kind: 'discussion', c }))];
  for (const d of plan.delete) {
    const l = held(d);
    if (!l) { flag('delete', d, 'not in the set'); continue; }
    if (l.inherited) flag('delete', d, 'a label its group passes down: the project cannot delete it');
    if (!snap.complete) flag('delete', d, 'the snapshot read the carriers short, so who holds it is unread');
    // GitLab's label filters read these two as "no label" and "any label", never as a name.
    if (snap.forge === 'glab' && /^(none|any)$/i.test(d)) flag('delete', d, 'GitLab reads this name as a filter, so who holds it cannot be counted');
    const holders = carriers.filter(({ c }) => c.labels.some((n) => same(n, d)));
    if (holders.length) flag('delete', d, `still on ${holders.slice(0, 10).map(({ kind, c }) => `${kind} ${c.number}`).join(', ')}${holders.length > 10 ? ` and ${holders.length - 10} more` : ''}`);
  }
  const rename = renamer(plan, same);
  for (const r of plan.relabel) {
    const both = (r.add ?? []).find((n) => (r.remove ?? []).some((m) => same(rename(m), rename(n))));
    if (both !== undefined) flag('relabel', both, `added to and taken off ${r.kind} ${r.number} once the plan's renames apply`);
    // Where GitLab's tier keeps one value a scope, adding one takes the other off; where it does not,
    // both stay. The plan says which by taking the old value off itself.
    const carrier = (r.kind === 'issue' ? snap.issues : snap.requests).find((c) => c.number === r.number);
    if (snap.forge === 'glab' && carrier) {
      const key = (n) => (n.includes('::') ? n.slice(0, n.lastIndexOf('::')) : null);
      const removed = (r.remove ?? []).map(rename);
      const added = (r.add ?? []).map(rename);
      const kept = carrier.labels.map(rename);
      for (const n of added) {
        const other = key(n) !== null && kept.find((l) => key(l) === key(n) && l !== n && !removed.includes(l));
        if (other) flag('relabel', n, `added to ${r.kind} ${r.number} beside ${other}: take ${other} off in the same row`);
        const twin = key(n) !== null && added.find((l) => key(l) === key(n) && l !== n);
        if (twin) flag('relabel', n, `added to ${r.kind} ${r.number} with ${twin}, a value of the same scope`);
      }
    }
    for (const n of r.add ?? []) {
      const l = held(n);
      // A renamed label keeps what it was: an archived one renamed is still archived.
      const coming = plan.create.some((c) => same(c.name, n)) || renames.some((e) => same(e.newName, n) && !held(e.name)?.archived);
      if (!(l && !l.archived) && !coming) flag('relabel', n, `added to ${r.kind} ${r.number}, and neither a live label of the set nor created by the plan`);
      if (plan.delete.some((d) => same(d, n))) flag('relabel', n, `added to ${r.kind} ${r.number} and deleted by the same plan`);
    }
    const where = r.kind === 'issue' ? snap.issues : snap.requests;
    if (!where.some((c) => c.number === r.number)) flag('relabel', `${r.kind} ${r.number}`, `no such carrier in the snapshot${!snap.complete ? ', which read short' : ''}`);
  }
  // A stage label maps to one status the repository offers; a row moving to it, and a relabel taking
  // it off an issue, keep to that map.
  const stageFor = (l) => plan.stages.find((g) => same(g.label, l));
  for (const g of plan.stages) {
    if (!held(g.label)) flag('stage', g.label, 'not in the set');
    const status = Array.isArray(snap.statuses) ? snap.statuses.find((x) => x.name === g.name) : undefined;
    if (!Array.isArray(snap.statuses)) flag('stage', g.label, 'the repository offers no native statuses, or they are unread');
    else if (!status) flag('stage', g.label, `there is no status named '${g.name}' here`);
    else if (CLOSINGS.includes(status.key) || !ranked(status)) flag('stage', g.label, `${g.name} is no stage: ${status.key}`);
  }
  for (const r of plan.relabel.filter((x) => x.kind === 'issue')) {
    const issue = snap.issues.find((c) => c.number === r.number);
    if (!issue) continue;
    // A status row's label goes with its row; any other stage label taken off is judged against
    // where the issue stands once that row is written.
    const row = plan.status.find((x) => x.number === r.number);
    const rowStatus = row && Array.isArray(snap.statuses) ? snap.statuses.find((x) => x.name === row.name) : undefined;
    // Labels as the plan's renames leave them, the way apply and verify read them.
    const stageOf = (l) => plan.stages.find((g) => same(rename(g.label), rename(l)));
    for (const l of (r.remove ?? []).filter(stageOf)) {
      if (row && same(rename(row.label), rename(l))) continue;
      const target = Array.isArray(snap.statuses) ? snap.statuses.find((x) => x.name === stageOf(l).name) : undefined;
      const known = Boolean(rowStatus) || Object.hasOwn(issue, 'status');
      // A row into a closed category closes the issue: it stands there closed once written.
      const state = rowStatus?.state === 'closed' ? 'closed' : issue.state;
      if (target && known && reaches(rowStatus ?? issue.status, state, target)) continue;
      flag('relabel', l, `taken off issue ${r.number}, which stands short of ${stageOf(l).name}${known ? '' : ' as far as its unread status shows'}${row ? ` once in ${row.name}` : ', with no status row'}`);
    }
  }
  // A status goes on an issue the snapshot read in a status, only forward, and never on a closed one.
  for (const r of plan.status) {
    const at = `issue ${r.number}`;
    if (!Array.isArray(snap.statuses)) {
      flag('status', at, snap.statusRead?.read === true ? 'this repository offers no native statuses'
        : `the repository's statuses are unread${snap.statusRead?.reason ? `: ${snap.statusRead.reason}` : ''}`);
      continue;
    }
    const { status, issue } = statusOf(snap, r);
    if (!issue) {
      flag('status', at, snap.requests.some((c) => c.number === r.number) && snap.forge === 'gh'
        ? 'a change request: this run sets the statuses of issues only'
        : `no such issue in the snapshot${!snap.complete ? ', which read short' : ''}`);
      continue;
    }
    if (!status) { flag('status', at, `there is no status named '${r.name}' here — name one as the snapshot lists it`); continue; }
    if (CLOSINGS.includes(status.key)) { flag('status', at, `${r.name} is a closing reason, not a stage: ${status.key}`); continue; }
    if (!Object.hasOwn(STATUS_RANK, status.key ?? '')) { flag('status', at, `${r.name} stands in a category this run cannot order: ${status.key}`); continue; }
    // The stage label the status takes over: one the issue holds, and the row's relabel takes off.
    const relabel = plan.relabel.find((x) => x.kind === 'issue' && x.number === r.number);
    if (!stageFor(r.label)) flag('status', at, `${r.label} is no stage the plan maps`);
    else if (stageFor(r.label).name !== r.name) flag('status', at, `${r.label} maps to ${stageFor(r.label).name}, not ${r.name}`);
    if (!issue.labels.some((l) => same(l, r.label))) flag('status', at, `does not hold ${r.label}, the label its status stands on`);
    else if (!(relabel?.remove ?? []).some((l) => same(l, r.label))) flag('status', at, `${r.label} is not taken off it by its relabel row`);
    if (!Object.hasOwn(issue, 'status')) { flag('status', at, 'its status is unread'); continue; }
    const now = issue.status;
    if (openInClosed(now, issue.state)) { flag('status', at, `open in ${now.name}, a status of a closed category: the forge left it open, and this run does not settle it`); continue; }
    if (now?.name === r.name) continue;
    if (issue.state === 'closed') { flag('status', at, `closed${now ? ` in ${now.name}` : ''}: a closed issue keeps the status it closed in`); continue; }
    // A linked change request moves the issue's status itself, up to closing it on its merge: a row
    // written beside one may close the issue before the request lands.
    const live = linkedLive(snap, issue);
    if (live === null) { flag('status', at, 'the change requests linked to it are unread: one may move its status'); continue; }
    if (live.length) { flag('status', at, `linked to ${live.join(', ')}, a change request not read closed without a merge: its status is the request's to move`); continue; }
    if (now && !Object.hasOwn(STATUS_RANK, now.key ?? '')) { flag('status', at, `stands in ${now.name}, whose category this run cannot order`); continue; }
    const from = now ? STATUS_RANK[now.key] : -1;
    if (STATUS_RANK[status.key] < from) flag('status', at, `moves it back from ${now.name} to ${r.name}`);
    // Inside one category the forge keeps no order this run can read: a move there is the user's.
    else if (STATUS_RANK[status.key] === from) flag('status', at, `stands in ${now.name}, of the same category as ${r.name}: a move inside a category is not this run's`);
  }
  return problems;
}

// ---------------------------------------------------------------- check-roles
function checkRoles() {
  const snap = loadSnapshot();
  const plan = loadPlan(false, snap.forge);
  if (!opts['--roles']) die('check-roles takes --roles <file>');
  const roles = readJson(opts['--roles'], '--roles');
  if (roles === null || typeof roles !== 'object' || Array.isArray(roles)) die('--roles is a JSON object');
  const range = (v) => Array.isArray(v) && v.length === 2 && Number.isInteger(v[0]) && v[0] >= 0 && (v[1] === null || (Number.isInteger(v[1]) && v[1] >= v[0]));
  if (!Array.isArray(roles?.families) || !roles.families.every((f) => typeof f?.prefix === 'string' && f.prefix !== ''
    && range(f.leaf) && range(f.parent) && range(f.request))) {
    die('--roles: families are { prefix, leaf: [min, max|null], parent: [...], request: [...] }');
  }
  if (roles.skip !== undefined && !(Array.isArray(roles.skip) && roles.skip.every((s) => typeof s === 'string'))) die('--roles: skip is a list of label names');
  if (roles.nativeTypes !== undefined && !(Array.isArray(roles.nativeTypes) && roles.nativeTypes.every((t) => typeof t === 'string'))) die('--roles: nativeTypes is a list of type names');
  if (roles.parentLabel !== undefined && !labelNameOk(roles.parentLabel)) die('--roles: parentLabel is a label name');
  const skip = roles.skip ?? [];
  const same = sameLabel(snap.forge);
  const fold = snap.forge === 'gh' ? (s) => s.toLowerCase() : (s) => s;
  const after = afterPlan(snap, plan);
  const violations = [];
  const bothWays = [];
  // A tool's own requests stand outside the roles; an issue a tool filed is work like any other.
  const skipped = (c) => c.labels.some((l) => skip.some((s) => same(s, l)));
  const inScope = (c) => !skipped(c) && c.bot !== true && snap.defaultBranch !== null && c.base === snap.defaultBranch && c.state !== 'closed';

  const native = (c) => typeof c.type === 'string'
    && (roles.nativeTypes ? roles.nativeTypes.includes(c.type) : snap.forge === 'gh');
  // Where the server carries no hierarchy, the label the roles name marks a parent.
  const isParent = (c) => c.parent === true
    || (c.parent === null && roles.parentLabel !== undefined && c.labels.some((l) => same(l, roles.parentLabel)));
  const check = (kind, c, place) => {
    for (const f of roles.families) {
      let n = c.labels.filter((l) => fold(l).startsWith(fold(f.prefix))).length;
      // A native type names the role where it is one the roles adopt; beside a label of the family
      // it is the same value carried two ways, not a second one.
      if (roles.nativeKind === f.prefix && native(c)) {
        // Whether the two name the same kind is the reader's to judge: they are listed.
        if (n > 0) bothWays.push({ kind, number: c.number, type: c.type, labels: c.labels.filter((l) => fold(l).startsWith(fold(f.prefix))) });
        n = Math.max(n, 1);
      }
      let [min, max] = f[place];
      if (f.whileOpen && c.state !== 'open') { min = 0; max = 0; }
      if (n < min || (max !== null && n > max)) violations.push({ kind, number: c.number, place, family: f.prefix, count: n, want: [min, max] });
    }
  };
  // The run's scope: open and closed issues, open and merged requests into the default branch —
  // every carrier where none is named.
  const PARTS = ['open-issues', 'closed-issues', 'open-requests', 'merged-requests'];
  const words = { issues: PARTS.slice(0, 2), requests: PARTS.slice(2), all: PARTS };
  const population = new Set(String(opts['--population'] ?? 'all').split(',').flatMap((w) => words[w] ?? [w]));
  if (!population.size || ![...population].every((p) => PARTS.includes(p))) die(`--population takes issues|requests|all, or a list of ${PARTS.join(', ')}`);
  if (opts['--rows'] !== undefined && opts['--population'] === undefined) die('--rows takes --population: coverage is of a named scope');
  // The scope is the carriers as read: an issue the plan closes stays in the population it was read in.
  const readState = new Map(snap.issues.map((c) => [c.number, c.state]));
  const issueIn = (c) => !skipped(c) && population.has(`${readState.get(c.number) === 'open' ? 'open' : 'closed'}-issues`);
  const requestIn = (c) => inScope(c) && population.has(`${c.state === 'open' ? 'open' : 'merged'}-requests`);
  for (const c of after.issues) if (issueIn(c)) check('issue', c, isParent(c) ? 'parent' : 'leaf');
  for (const c of after.requests) if (requestIn(c)) check('request', c, 'request');

  let coverage = null;
  if (opts['--rows'] !== undefined) {
    if (!dirOk(opts['--rows'])) die(`--rows '${opts['--rows']}' is not a directory`);
    const seen = new Map();
    const bad = [];
    const read = (file) => { try { return readFileSync(join(opts['--rows'], file), 'utf8'); } catch { return die(`--rows: ${file} is not a readable file`); } };
    for (const f of readdirSync(opts['--rows'])) {
      if (!f.endsWith('.jsonl')) continue;
      for (const [i, line] of read(f).replace(/^\uFEFF/, '').split('\n').entries()) {
        if (!line.trim()) continue;
        let row;
        try { row = JSON.parse(line); } catch { bad.push(`${f}:${i + 1}`); continue; }
        if ((row?.kind !== 'issue' && row?.kind !== 'request') || !Number.isInteger(row.number)) { bad.push(`${f}:${i + 1}`); continue; }
        const key = `${row.kind} ${row.number}`;
        seen.set(key, (seen.get(key) ?? 0) + 1);
      }
    }
    const want = new Set([
      ...after.issues.filter(issueIn).map((c) => `issue ${c.number}`),
      ...after.requests.filter(requestIn).map((c) => `request ${c.number}`),
    ]);
    coverage = {
      missing: [...want].filter((k) => !seen.has(k)),
      twice: [...seen].filter(([, n]) => n > 1).map(([k]) => k),
      extra: [...seen.keys()].filter((k) => !want.has(k)),
      unreadable: bad,
    };
  }
  // A snapshot read short counts only what it read, and one without the default branch no request.
  const complete = snap.complete && snap.defaultBranch !== null;
  out({
    ok: complete && violations.length === 0 && (!coverage || Object.values(coverage).every((l) => l.length === 0)),
    forge: snap.forge, complete, violations, bothWays, coverage,
  });
}

// ---------------------------------------------------------------- verify
function verify() {
  const snap = loadSnapshot();
  // The snapshot the plan was approved against: the statuses a row and a stage were judged by are
  // its, as apply's were, whatever the forge lists now.
  const approved = loadSnapshot('--approved');
  if (approved.forge !== snap.forge || approved.host !== snap.host || approved.path !== snap.path) die('--approved is a snapshot of another repository');
  const plan = loadPlan(true, snap.forge);
  const same = sameLabel(snap.forge);
  const rename = renamer(plan, same);
  const mismatches = [];
  const want = (what, problem) => mismatches.push({ what, problem });
  const held = (n) => snap.set.find((l) => same(l.name, n));
  // A label created or edited without a description reads back as either empty or null.
  const desc = (d) => d ?? '';
  for (const c of plan.create) {
    const l = held(c.name);
    if (!l) want(c.name, 'not created');
    else if (String(l.color).toLowerCase() !== c.color.toLowerCase() || desc(c.description) !== desc(l.description)) want(c.name, 'created, but not as planned');
  }
  for (const e of plan.edit) {
    const name = e.newName ?? e.name;
    // A rename is read by its exact spelling: on GitHub a change of case alone matches either way.
    const l = e.newName !== undefined ? snap.set.find((x) => x.name === e.newName) : held(e.name);
    if (!l) { want(name, e.newName !== undefined ? 'not renamed' : 'not in the set'); continue; }
    // The old name is gone: by its exact spelling where only its case changes, as the forge reads it otherwise.
    const stays = same(e.name, e.newName ?? e.name) ? snap.set.some((x) => x.name === e.name) : Boolean(held(e.name));
    if (e.newName !== undefined && e.name !== e.newName && stays) want(e.name, 'still in the set beside its new name');
    if (e.color !== undefined && String(l.color).toLowerCase() !== e.color.toLowerCase()) want(name, 'the colour is not the planned one');
    if (e.description !== undefined && desc(l.description) !== desc(e.description)) want(name, 'the description is not the planned one');
  }
  // A stage label apply kept — its issue, read now, short of the status it leads to — is named as
  // kept, as apply named it, and so is a deletion nothing but such issues holds back.
  const kept = [];
  const keptOn = [];
  const stageFor = (n) => plan.stages.find((g) => same(rename(g.label), n));
  const stays = (c, n) => {
    const target = stageFor(n) && Array.isArray(approved.statuses) ? approved.statuses.find((x) => x.name === stageFor(n).name) : undefined;
    return Boolean(target) && Object.hasOwn(c, 'status') && !reaches(c.status, c.state, target);
  };
  for (const r of plan.relabel) {
    const c = (r.kind === 'issue' ? snap.issues : snap.requests).find((x) => x.number === r.number);
    if (!c) { want(`${r.kind} ${r.number}`, 'not in the snapshot'); continue; }
    for (const n of (r.add ?? []).map(rename)) if (!c.labels.some((l) => same(l, n))) want(`${r.kind} ${r.number}`, `does not hold ${n}`);
    for (const n of (r.remove ?? []).map(rename)) {
      if (!c.labels.some((l) => same(l, n))) continue;
      if (r.kind === 'issue' && stays(c, n)) {
        kept.push({ what: `issue ${r.number}`, label: n, why: `it does not stand in ${stageFor(n).name} or further` });
        keptOn.push([c, n]);
      } else want(`${r.kind} ${r.number}`, `still holds ${n}`);
    }
  }
  for (const d of plan.delete) {
    if (!held(d)) continue;
    const holders = [...snap.issues, ...snap.requests, ...snap.discussions].filter((c) => c.labels.some((l) => same(l, d)));
    if (holders.length && holders.every((c) => keptOn.some(([k, n]) => k === c && same(n, d)))) kept.push({ what: d, label: d, why: 'held only where it was kept' });
    else want(d, 'not deleted');
  }
  const meant = (r) => approved.statuses?.find((s) => s.name === r.name);
  for (const r of plan.status) {
    const c = snap.issues.find((x) => x.number === r.number);
    if (!c) want(`issue ${r.number}`, 'not in the snapshot');
    else if (!Object.hasOwn(c, 'status')) want(`issue ${r.number}`, 'its status is unread');
    else if (c.status?.name !== r.name) want(`issue ${r.number}`, `stands in ${c.status?.name ?? 'no status'}, not ${r.name}`);
    else if (meant(r)?.key !== c.status.key) want(`issue ${r.number}`, `stands in ${r.name}, now ${c.status.key ?? 'of no category'}, not ${meant(r)?.key} as approved`);
    else if (meant(r)?.state === 'closed' && c.state !== 'closed') want(`issue ${r.number}`, `stands in ${r.name} and is still open`);
  }
  const { complete } = snap;
  out({ ok: complete && mismatches.length === 0, forge: snap.forge, complete, mismatches, kept });
}

// ---------------------------------------------------------------- apply
function apply() {
  const snap = loadSnapshot();
  const plan = loadPlan(true, snap.forge);
  const journal = opts['--journal'];
  if (!journal) die('apply takes --journal <file>');
  const dir = opts['--repo-dir'] ?? process.cwd();
  if (!dirOk(dir)) die(`--repo-dir '${dir}' is not a directory`);
  const { forge } = snap;
  const answer = { applied: false, forge, stopped: null, steps: [], problems: [] };
  const problems = setProblems(snap, plan);
  if (problems.length) out({ ...answer, problems, stopped: 'check-set refuses the plan' });

  // The repository the snapshot read, asked again: a write goes nowhere else.
  const resolved = resolveRepository({ dir, forge, host: snap.host, repo: snap.path });
  if (resolved.reason) out({ ...answer, stopped: text(resolved.reason) });
  if (resolved.host !== snap.host || resolved.path !== snap.path) out({ ...answer, stopped: `this checkout answers for ${resolved.host}/${resolved.path}, not the snapshot's` });
  const { host, path } = resolved;
  const enc = encodeURIComponent(path);
  const cli = runner(dir, forge);
  const same = sameLabel(forge);
  const rename = renamer(plan, same);

  // What earlier runs over this journal finished: the last word on each step. A journal holds one
  // plan over one snapshot; a step of another is not this one's, whatever its name.
  const run = createHash('sha256').update(readFileSync(opts['--plan'])).update(readFileSync(opts['--snapshot'])).digest('hex').slice(0, 16);
  const done = new Set();
  const failed = new Set();
  const wroteBefore = new Set();
  const unsettled = new Set();
  if (existsSync(journal)) {
    for (const line of readFileSync(journal, 'utf8').split('\n')) {
      let e = null;
      try { e = JSON.parse(line); } catch { continue; }
      if (typeof e?.step !== 'string') continue;
      if (e.run !== run) out({ ...answer, stopped: `the journal ${journal} holds another plan's run: start a journal of its own` });
      done.delete(e.step);
      failed.delete(e.step);
      // A step that started sent its write, whatever came after.
      if (e.outcome === 'started') wroteBefore.add(e.step);
      if (e.outcome === 'refused') wroteBefore.delete(e.step);
      // A step skipped stays skipped; one that failed, or started and never answered, may resume.
      if (e.outcome === 'done' || e.outcome === 'skipped') done.add(e.step);
      if (e.outcome === 'failed' || e.outcome === 'started') failed.add(e.step);
      // A status sent and never settled may land yet — a write that did not read back, or one whose
      // run ended with no answer: read again, never sent again, whatever failed after it. Only a step
      // that landed, or one settled with nothing sent, lets it go.
      if (e.step.startsWith('status ')) {
        if (e.outcome === 'started' || e.outcome === 'uncertain') unsettled.add(e.step);
        if (e.outcome === 'done' || e.outcome === 'skipped' || e.outcome === 'refused') unsettled.delete(e.step);
      }
    }
  }
  // A journal whose last line lost its line end takes one first, or the next line would join it.
  let lead = existsSync(journal) && /[^\n]$/.test(readFileSync(journal, 'utf8')) ? '\n' : '';
  const log = (step, outcome, detail = null) => {
    try { appendFileSync(journal, `${lead}${JSON.stringify({ run, step, outcome, detail, at: new Date().toISOString() })}\n`); lead = ''; } catch {
      out({ ...answer, stopped: `${step}: could not write the journal ${journal}` });
    }
    answer.steps.push({ step, outcome, detail });
  };
  const stop = (step, detail) => { log(step, 'failed', detail); out({ ...answer, stopped: text(`${step}: ${detail}`) }); };
  const unsure = (step, detail) => { log(step, 'uncertain', detail); out({ ...answer, stopped: text(`${step}: ${detail}`) }); };

  const tmp = mkdtempSync(join(tmpdir(), 'labels-apply-'));
  process.on('exit', () => rmSync(tmp, { recursive: true, force: true }));
  let files = 0;
  const file = (value) => { const f = join(tmp, `b${files += 1}.json`); writeFileSync(f, JSON.stringify(value)); return f; };
  // A body goes as a JSON file, never as fields: a name is data the forge handed over.
  const send = (method, endpoint, body) => cli(['api', '--hostname', host, '--method', method, endpoint,
    ...(body ? ['-H', 'Content-Type: application/json', '--input', file(body)] : [])], 60000);
  // A name of dots stays a name: unencoded, `.` and `..` are path steps a server resolves away.
  const seg = (n) => encodeURIComponent(n).replace(/\./g, '%2E');
  const colour = (c) => (forge === 'glab' ? `#${c}` : c);

  // The set as it stands, read whole: what a write left is read here, never from its answer.
  const readSet = (step) => {
    const r = cli(['api', '--hostname', host, '--paginate', forge === 'gh' ? `repos/${path}/labels?per_page=100`
      : `projects/${enc}/labels?per_page=100&include_ancestor_groups=true`], 120000);
    const pages = r.ok ? parsePages(r.out) : null;
    if (!pages || pages.some((p) => !Array.isArray(p))) return stop(step, `could not read the label set: ${r.ok ? 'not a list' : why(r)}`);
    return pages.flat().filter((l) => typeof l?.name === 'string').map((l) => ({
      name: l.name, id: l.id ?? null, color: typeof l.color === 'string' ? l.color.replace(/^#/, '').toLowerCase() : null,
      description: l.description || '',
    }));
  };
  const exact = (set, n) => set.find((l) => l.name === n);
  const planned = (l, c) => l && (c.color === undefined || l.color === c.color.toLowerCase())
    && (c.description === undefined || l.description === (c.description ?? ''));

  // 1. Renames, before anything takes the new names.
  for (const e of plan.edit.filter((x) => x.newName !== undefined && x.newName !== x.name)) {
    const step = `rename ${e.name}`;
    if (done.has(step)) continue;
    const left = (set) => (same(e.name, e.newName) ? !exact(set, e.name) : !set.some((l) => same(l.name, e.name)));
    let set = readSet(step);
    if (!(exact(set, e.newName) && left(set))) {
      const cur = set.find((l) => same(l.name, e.name));
      if (!cur) stop(step, `${e.name} is not in the set, and ${e.newName} is not what took its place`);
      const r = forge === 'gh' ? send('PATCH', `repos/${path}/labels/${seg(cur.name)}`, { new_name: e.newName })
        : send('PUT', `projects/${enc}/labels/${cur.id}`, { new_name: e.newName });
      set = readSet(step);
      if (!(exact(set, e.newName) && left(set))) stop(step, `not renamed${r.ok ? '' : `: ${why(r)}`}`);
    }
    log(step, 'done');
  }
  // 2. Creates — once: a label standing under the name is either the plan's or someone else's.
  for (const c of plan.create) {
    const step = `create ${c.name}`;
    if (done.has(step)) continue;
    let set = readSet(step);
    if (!exact(set, c.name)) {
      const r = send('POST', forge === 'gh' ? `repos/${path}/labels` : `projects/${enc}/labels`,
        { name: c.name, color: colour(c.color), description: c.description ?? '' });
      set = readSet(step);
      if (!exact(set, c.name)) stop(step, `not created${r.ok ? '' : `: ${why(r)}`}`);
    }
    if (!planned(exact(set, c.name), { ...c, description: c.description ?? '' })) stop(step, 'a label stands under this name, not as planned');
    log(step, 'done');
  }
  // 3. Colour and description, on the name each label carries now.
  for (const e of plan.edit.filter((x) => x.color !== undefined || x.description !== undefined)) {
    const step = `edit ${e.name}`;
    if (done.has(step)) continue;
    const name = e.newName ?? e.name;
    let set = readSet(step);
    const now = set.find((l) => same(l.name, name));
    if (!now) stop(step, `${name} is not in the set`);
    if (!planned(now, e)) {
      const body = {
        ...(e.color !== undefined ? { color: colour(e.color) } : {}),
        ...(e.description !== undefined ? { description: e.description ?? '' } : {}),
      };
      const r = forge === 'gh' ? send('PATCH', `repos/${path}/labels/${seg(now.name)}`, body)
        : send('PUT', `projects/${enc}/labels/${now.id}`, body);
      set = readSet(step);
      if (!planned(set.find((l) => same(l.name, name)), e)) stop(step, `not edited as planned${r.ok ? '' : `: ${why(r)}`}`);
    }
    log(step, 'done');
  }
  const writer = fileURLToPath(new URL('../../../scripts/label-write.mjs', import.meta.url));
  const carrierPath = (kind, n) => (forge === 'gh' ? `repos/${path}/issues/${n}`
    : `projects/${enc}/${kind === 'issue' ? 'issues' : 'merge_requests'}/${n}`);
  // A carrier REST cannot find is gone only where the repository answers and the forge's own
  // listing holds no such number either: on GitLab REST reaches issues and tasks, not every type.
  const gone = (step, kind, n) => {
    const q = forge === 'gh'
      ? `query($owner:String!,$name:String!){repository(owner:$owner,name:$name){issueOrPullRequest(number:${n}){__typename}}}`
      : `query($fullPath:ID!){project(fullPath:$fullPath){${kind === 'issue' ? `workItems(iids:["${n}"])` : `mergeRequests(iids:["${n}"])`}{nodes{iid}}}}`;
    const [owner, name] = path.split('/');
    const g = cli(['api', 'graphql', '--hostname', host, '-f', `query=${q}`,
      ...(forge === 'gh' ? ['-f', `owner=${owner}`, '-f', `name=${name}`] : ['-f', `fullPath=${path}`])], 60000);
    const v = parseOut(g);
    const at = forge === 'gh' ? v?.data?.repository : v?.data?.project;
    if (!at) return false;
    if (forge === 'gh') return at.issueOrPullRequest === null && !v.errors?.some((e) => e?.type !== 'NOT_FOUND') ? null : false;
    const nodes = Object.values(at)[0]?.nodes;
    if (!Array.isArray(nodes)) return false;
    // Listed, yet out of REST's reach: a work item type the writer cannot label.
    return nodes.length === 0 ? null : 'unreachable';
  };
  const labelsNow = (step, kind, n) => {
    const r = cli(['api', '--hostname', host, carrierPath(kind, n)], 60000);
    const v = parseOut(r);
    if (r.ok && Array.isArray(v?.labels)) return v.labels.map((l) => (typeof l === 'string' ? l : l?.name)).filter((l) => typeof l === 'string');
    // Only the forge's own not-found goes to the listing; any other failure is a failure.
    const g = !r.ok && /\bHTTP (404|410)\b/.test(r.err) ? gone(step, kind, n) : false;
    if (g !== false) return g;
    return stop(step, `could not read it: ${r.ok ? 'no labels in the answer' : why(r)}`);
  };
  const holds = (list, n) => list.some((l) => same(l, n));
  // The change requests linked to an issue now, of any repository, that may still move its status —
  // every one not closed without a merge — or null where the list came back cut.
  const linkedNow = (step, n) => {
    const [owner, name] = path.split('/');
    const q = forge === 'gh'
      ? `query($owner:String!,$name:String!){repository(owner:$owner,name:$name){issue(number:${n}){closedByPullRequestsReferences(first:100,includeClosedPrs:true){totalCount nodes{number state repository{nameWithOwner}}}}}}`
      : `query($fullPath:ID!){project(fullPath:$fullPath){workItems(iids:["${n}"]){nodes{widgets{... on WorkItemWidgetDevelopment{closingMergeRequests(first:100){count nodes{mergeRequest{reference(full:true) state}}}}}}}}}`;
    const g = cli(['api', 'graphql', '--hostname', host, '-f', `query=${q}`,
      ...(forge === 'gh' ? ['-f', `owner=${owner}`, '-f', `name=${name}`] : ['-f', `fullPath=${path}`])], 60000);
    const v = parseOut(g);
    // A server without the field or its type carries no link to read.
    const errs = Array.isArray(v?.errors) ? v.errors : [];
    if (errs.length && errs.every((e) => ['undefinedField', 'undefinedType'].includes(e?.extensions?.code)
      && (['closedByPullRequestsReferences', 'closingMergeRequests'].includes(e.extensions.fieldName ?? '')
        || e.extensions.typeName === 'WorkItemWidgetDevelopment'))) return [];
    const conn = forge === 'gh' ? v?.data?.repository?.issue?.closedByPullRequestsReferences
      : (v?.data?.project?.workItems?.nodes?.[0]?.widgets ?? []).find((w) => w && Object.hasOwn(w, 'closingMergeRequests'))?.closingMergeRequests;
    if (!g.ok || v?.errors || !Array.isArray(conn?.nodes)) {
      return stop(step, `could not read the change requests linked to it: ${!g.ok ? why(g) : (v?.errors ?? []).map((e) => e?.message).join('; ') || 'no list in the answer'}`);
    }
    const total = forge === 'gh' ? conn.totalCount : conn.count;
    if (!Number.isInteger(total) || total > conn.nodes.length) return null;
    return conn.nodes.filter((x) => String((forge === 'gh' ? x?.state : x?.mergeRequest?.state) ?? '').toLowerCase() !== 'closed')
      .map((x) => (forge === 'gh' ? `${x?.repository?.nameWithOwner}#${x?.number}` : String(x?.mergeRequest?.reference)));
  };
  // 4. Status rows, each on an issue whose labels and status still stand as the snapshot read them,
  // into a status the forge still lists as it did, through the status script.
  const statusArgs = ['--forge', forge, '--host', host, '--repo', path];
  const statusNow = (n) => issueStatus([...statusArgs, '--number', String(n)], dir);
  for (const r of plan.status) {
    const step = `status issue ${r.number}`;
    if (done.has(step)) continue;
    const was = snap.issues.find((c) => c.number === r.number);
    const target = snap.statuses.find((s) => s.name === r.name);
    // The label the row stands on is still where the snapshot read it, or the row has no ground.
    const labels = labelsNow(step, 'issue', r.number);
    // A write that never read back is not let go on an issue this run cannot read.
    if (unsettled.has(step) && !Array.isArray(labels)) unsure(step, 'an earlier run\'s write never read back, and the issue does not read now: it is not sent again');
    if (labels === null) { log(step, 'skipped', 'it is gone since the snapshot'); continue; }
    if (labels === 'unreachable') { log(step, 'skipped', 'a work item type the REST API does not reach: set it by hand'); continue; }
    const v = statusNow(r.number);
    if (v?.read !== true) stop(step, `could not read its status: ${v?.reason ?? 'no answer'}`);
    if (v.supported !== true || !v.issue) stop(step, `no status read: ${v.reason ?? 'the repository offers none now'}`);
    // The status the user approved, as the forge lists it now: one of that name, in the same category.
    const listed = (v.statuses ?? []).filter((s) => s.name === r.name);
    if (listed.length !== 1 || listed[0].key !== target.key || listed[0].state !== target.state) {
      stop(step, `${r.name} is not the status the snapshot read: ${listed.length ? listed.map((s) => `${s.key}, ${s.state}`).join('; ') : 'no longer listed'}`);
    }
    const now = v.issue.status;
    // This plan's own write, sent and never answered, may have closed it on the way.
    if (now?.name === r.name && now.key === target.key && (wroteBefore.has(step) || v.issue.state === was.state)
      && (target.state !== 'closed' || v.issue.state === 'closed')) { log(step, 'done', 'already as planned'); continue; }
    if (unsettled.has(step)) {
      unsure(step, `an earlier run's write never read back, and is not sent again — it stands in ${now?.name ?? 'no status'}, ${v.issue.state}: let it land, or settle it by hand where its labels and linked requests still call for ${r.name}, then run again`);
    }
    const wasLabels = was.labels.map(rename);
    if (labels.length !== wasLabels.length || !labels.every((l) => holds(wasLabels, l))) {
      log(step, 'skipped', `its labels moved since the snapshot: ${labels.join(', ')}`);
      continue;
    }
    // A move since the snapshot is someone's word on where it stands — GitHub's own, after a linked
    // pull request, among them: it is not overwritten.
    if ((now?.name ?? null) !== (was.status?.name ?? null) || (now?.key ?? null) !== (was.status?.key ?? null) || v.issue.state !== was.state) {
      log(step, 'skipped', `its status moved since the snapshot: ${now?.name ?? 'none'}, ${v.issue.state}`);
      continue;
    }
    // A change request linked since the snapshot moves the status itself, up to closing the issue
    // on its merge: the row is not written beside it. Asked whatever the snapshot read.
    const linked = linkedNow(step, r.number);
    if (linked === null || linked.length) {
      log(step, 'skipped', linked ? `linked to ${linked.join(', ')} since the snapshot: its status is that request's to move` : 'the change requests linked to it read cut: one may move its status');
      continue;
    }
    // Read again just before the write: labels moved while the rest was read are no ground for it.
    const again = labelsNow(step, 'issue', r.number);
    if (!Array.isArray(again) || again.length !== wasLabels.length || !again.every((l) => holds(wasLabels, l))) {
      log(step, 'skipped', `its labels moved since the snapshot: ${Array.isArray(again) ? again.join(', ') : 'gone'}`);
      continue;
    }
    log(step, 'started');
    // The status read here, and the category approved, go with the write: the script sends nothing
    // where its own read finds either moved.
    const w = issueStatus([...statusArgs, '--number', String(r.number), '--set-name', r.name,
      '--expect', now ? now.name : '-', '--as', target.key], dir);
    const result = w?.set?.result;
    if (result === 'moved') { log(step, 'skipped', `its status moved since the snapshot: ${w.reason ?? 'moved'}`); continue; }
    // Settled with nothing sent: the script refused, or could not read the issue before its write.
    if (result === 'refused' || result === 'unsupported' || (w?.answered !== false && (w?.read !== true || !result))) {
      log(step, 'refused', `issue-status: ${w?.reason ?? result ?? 'no result'}`);
      out({ ...answer, stopped: text(`${step}: issue-status: ${w?.reason ?? result ?? 'no result'}`) });
    }
    // Sent and not read back, or no answer at all: the write may land yet, so it is journalled as such
    // and never resent.
    if (result === 'uncertain' || w?.answered === false) {
      unsure(step, `issue-status: ${w?.reason ?? result} — a rerun reads it again and does not resend it`);
    }
    if (result !== 'written' && result !== 'already') stop(step, `issue-status: ${w?.reason ?? `wrote ${w?.wrote}`}${result ? ` (${result})` : ''}`);
    // Behind `--expect`, kept: a move the script read that this step did not is one it wrote over.
    const before = w.issue;
    if (result === 'written' && before && ((before.status?.name ?? null) !== (now?.name ?? null)
      || (before.status?.key ?? null) !== (now?.key ?? null) || before.state !== v.issue.state)) {
      stop(step, `written over a move made just before it: the issue stood in ${before.status?.name ?? 'no status'}, ${before.state}`);
    }
    // What the script wrote into is the status approved: the same category, and a closed one closing.
    const into = (w.statuses ?? []).find((x) => x.name === r.name);
    if (!into || into.key !== target.key || into.state !== target.state) stop(step, `written into ${r.name} as the forge lists it now: ${into ? `${into.key}, ${into.state}` : 'unlisted'}`);
    if (target.state === 'closed' && (w.after ?? w.issue)?.state !== 'closed') stop(step, `it stands in ${r.name} and is still open`);
    log(step, 'done', w.notes?.length ? text(w.notes.join('; ')) : null);
  }
  // 5. Relabel rows, each on a carrier still as the snapshot read it. A stage label comes off an issue
  // only where it stands in its stage's status or further on, read now; elsewhere it stays, and the
  // rest of the row runs — save a row built for a closing that did not land, and one adding a label
  // GitLab would trade the kept one for.
  const stageFor = (l) => plan.stages.find((g) => same(rename(g.label), l));
  const scope = (n) => (n.includes('::') ? n.slice(0, n.lastIndexOf('::')) : null);
  for (const r of plan.relabel) {
    const step = `relabel ${r.kind} ${r.number}`;
    if (done.has(step)) continue;
    const add = (r.add ?? []).map(rename);
    let remove = (r.remove ?? []).map(rename);
    const now = labelsNow(step, r.kind, r.number);
    if (now === null) { log(step, 'skipped', 'it is gone since the snapshot'); continue; }
    if (now === 'unreachable') { log(step, 'skipped', 'a work item type the REST API does not reach: label it by hand'); continue; }
    const stages = r.kind === 'issue' ? remove.filter(stageFor) : [];
    // The stage labels the issue does not stand where they lead, read now.
    const keptNow = () => {
      const v = statusNow(r.number);
      if (v?.read !== true || v.supported !== true || !v.issue) stop(step, `could not read its status: ${v?.reason ?? 'no answer'}`);
      return stages.filter((l) => {
        const target = snap.statuses.find((x) => x.name === stageFor(l).name);
        return !target || !reaches(v.issue.status, v.issue.state, target);
      });
    };
    const kept = stages.length ? keptNow() : [];
    let keptNote = null;
    if (kept.length) {
      const row = plan.status.find((x) => x.number === r.number);
      const closingRow = row && snap.statuses.find((x) => x.name === row.name)?.state === 'closed';
      const traded = forge === 'glab' && add.find((n) => kept.some((k) => scope(k) !== null && scope(k) === scope(n)));
      const keeps = `it keeps ${kept.join(', ')}: it does not stand where ${kept.length > 1 ? 'they lead' : 'it leads'}`;
      if (closingRow) { log(step, 'skipped', `${keeps}, and the row was built for its closing`); continue; }
      if (traded) { log(step, 'skipped', `${keeps}, and adding ${traded} would take it off`); continue; }
      remove = remove.filter((n) => !kept.some((k) => same(k, n)));
      if (!add.length && !remove.length) { log(step, 'skipped', keeps); continue; }
      keptNote = keeps;
    }
    const meant = (list) => add.every((n) => holds(list, n)) && !remove.some((n) => holds(list, n));
    // Unmoved is the snapshot's labels; along, those labels part of the way through this row —
    // some taken off, some put on, nothing else — which a run of this plan that stopped on it left.
    const was = (r.kind === 'issue' ? snap.issues : snap.requests).find((c) => c.number === r.number)?.labels.map(rename);
    const along = Boolean(was) && now.every((l) => holds(was, l) || holds(add, l)) && was.every((l) => holds(now, l) || holds(remove, l));
    const unmoved = Boolean(was) && now.length === was.length && now.every((l) => holds(was, l));
    // What this plan's own stopped write left is read again: a label it lost is still lost.
    if (failed.has(step) && !along) stop(step, `a stopped write left it without ${(was ?? []).filter((l) => !holds(now, l) && !holds(remove, l)).join(', ') || 'what it held'}`);
    if (meant(now)) { log(step, 'done', 'already as planned'); continue; }
    if (!(failed.has(step) ? along : unmoved)) { log(step, 'skipped', `its labels moved since the snapshot: ${now.join(', ')}`); continue; }
    // Read again just before the write: a status moved while the row was read changes what may come off.
    if (stages.length) {
      const still = keptNow();
      if (still.length !== kept.length || !still.every((l) => kept.includes(l))) {
        log(step, 'skipped', `its status moved while the row was read: it now stands short of ${still.join(', ') || 'none of them'}`);
        continue;
      }
    }
    log(step, 'started');
    const w = spawnSync(process.execPath, [writer, '--number', String(r.number), '--kind', r.kind, '--forge', forge,
      '--host', host, '--repo', path, '--repo-dir', dir, '--expect', file(now), ...(add.length ? ['--add', file(add)] : []),
      ...(remove.length ? ['--remove', file(remove)] : [])], { encoding: 'utf8', timeout: 300000 });
    let v = null;
    try { v = JSON.parse(w.stdout); } catch { /* read below */ }
    // A write that reached further than it was sent — a label lost — is a stop, whatever landed.
    if (v?.wrote === null) stop(step, `label-write: ${v.reason ?? 'the carrier read back otherwise'}${v.lost?.length ? ` — lost ${v.lost.join(', ')}` : ''}`);
    if (v?.wrote === false && Array.isArray(v.ran) && v.ran.length === 0) {
      // Refused before anything was sent: nothing of this row is on the carrier to resume from.
      log(step, 'refused', `label-write: ${v.reason}`);
      out({ ...answer, stopped: text(`${step}: label-write: ${v.reason}`) });
    }
    if (v?.wrote !== true) {
      stop(step, v ? `label-write: ${v.reason ?? `wrote ${v.wrote}`}` : `label-write answered nothing: ${(w.stderr || '').trim().split('\n').pop()}`);
    }
    log(step, 'done', keptNote);
  }
  // 6. Deletions last, and only of a label nothing holds now — each counted on the spot, the
  // discussions read whole for it, since a label counts none of them.
  const discussionsHolding = (step, d) => {
    const repo = cli(['api', '--hostname', host, `repos/${path}`], 60000);
    const v = parseOut(repo);
    if (!repo.ok || typeof v?.has_discussions !== 'boolean') stop(step, `could not read whether discussions are kept: ${repo.ok ? 'no answer to it' : why(repo)}`);
    if (!v.has_discussions) return 0;
    const [owner, name] = path.split('/');
    const q = 'query($owner:String!,$name:String!,$after:String){repository(owner:$owner,name:$name){discussions(first:100,after:$after){'
      + 'totalCount pageInfo{hasNextPage endCursor} nodes{labels(first:100){totalCount nodes{name}}}}}}';
    const read = [];
    let after = null;
    let total = null;
    for (;;) {
      const g = cli(['api', 'graphql', '--hostname', host, '-f', `query=${q}`, '-f', `owner=${owner}`, '-f', `name=${name}`, ...(after ? ['-f', `after=${after}`] : [])], 120000);
      const p = parseOut(g);
      const c = p?.data?.repository?.discussions;
      if (!g.ok || p?.errors || !Array.isArray(c?.nodes) || c.nodes.some((n) => !Array.isArray(n?.labels?.nodes) || n.labels.totalCount > n.labels.nodes.length)) {
        stop(step, `could not read the discussions whole: ${g.ok ? 'a short answer' : why(g)}`);
      }
      total ??= c.totalCount;
      read.push(...c.nodes.map((n) => n.labels.nodes.map((l) => l.name)));
      if (!c.pageInfo?.hasNextPage) break;
      if (!c.pageInfo.endCursor || c.pageInfo.endCursor === after) stop(step, 'could not read the discussions whole: the cursor did not advance');
      after = c.pageInfo.endCursor;
    }
    if (read.length !== total) stop(step, `could not read the discussions whole: ${read.length} of ${total}`);
    return read.filter((ls) => holds(ls, d)).length;
  };
  for (const d of plan.delete) {
    const step = `delete ${d}`;
    if (done.has(step)) continue;
    let set = readSet(step);
    // Counted under the name the set spells it, the one the forge files its holders under.
    const l = set.find((x) => same(x.name, d));
    if (!l) { log(step, 'done', 'not in the set'); continue; }
    let held;
    if (forge === 'gh') {
      const [owner, name] = path.split('/');
      const q = 'query($owner:String!,$name:String!,$label:String!){repository(owner:$owner,name:$name){label(name:$label){'
        + 'issues(states:[OPEN,CLOSED]){totalCount} pullRequests(states:[OPEN,CLOSED,MERGED]){totalCount}}}}';
      const g = cli(['api', 'graphql', '--hostname', host, '-f', `query=${q}`, '-f', `owner=${owner}`, '-f', `name=${name}`, '-f', `label=${l.name}`], 60000);
      const v = parseOut(g);
      const label = v?.data?.repository?.label;
      if (!g.ok || v?.errors || !Number.isInteger(label?.issues?.totalCount) || !Number.isInteger(label?.pullRequests?.totalCount)) {
        stop(step, `could not read who holds it: ${!g.ok ? why(g) : (v?.errors ?? []).map((e) => e?.message).join('; ') || 'no count in the answer'}`);
      }
      held = label.issues.totalCount + label.pullRequests.totalCount + discussionsHolding(step, l.name);
    } else {
      // Every work item type and every request, whatever their state.
      const q = 'query($fullPath:ID!,$label:String!){project(fullPath:$fullPath){workItems(labelName:[$label]){count} mergeRequests(labels:[$label]){count}}}';
      const g = cli(['api', 'graphql', '--hostname', host, '-f', `query=${q}`, '-f', `fullPath=${path}`, '-f', `label=${l.name}`], 60000);
      const v = parseOut(g);
      const p = v?.data?.project;
      if (!g.ok || v?.errors || !Number.isInteger(p?.workItems?.count) || !Number.isInteger(p?.mergeRequests?.count)) {
        stop(step, `could not read who holds it: ${!g.ok ? why(g) : (v?.errors ?? []).map((e) => e?.message).join('; ') || 'no count in the answer'}`);
      }
      held = p.workItems.count + p.mergeRequests.count;
    }
    if (held > 0) { log(step, 'skipped', `still held by ${held}`); continue; }
    const r = send('DELETE', forge === 'gh' ? `repos/${path}/labels/${seg(l.name)}` : `projects/${enc}/labels/${l.id}`);
    set = readSet(step);
    if (set.some((x) => same(x.name, d))) stop(step, `not deleted${r.ok ? '' : `: ${why(r)}`}`);
    log(step, 'done');
  }
  out({ ...answer, applied: true });
}

({ snapshot, 'check-set': checkSet, 'check-roles': checkRoles, verify, apply })[cmd]();
