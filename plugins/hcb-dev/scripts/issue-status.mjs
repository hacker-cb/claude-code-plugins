#!/usr/bin/env node
// issue-status.mjs — the native status of one issue, read, and set where the caller asks: the
// statuses the repository offers, the one the issue stands in, and a write read back. Prints JSON.
//
// usage: node issue-status.mjs [--number <n> [--set <key> [--back] | --set-name <name>
//          [--expect <name|->] [--as <key>]] [--duplicate-of <n>]] [--forge gh|glab] [--repo <path>]
//          [--host <host>] [--repo-dir <path>]
//
// Without `--number`, the repository's statuses alone. `--repo` names another repository than this
// checkout's, and takes `--forge` with it: a path alone answers on whichever forge holds one of
// that name.
//
// A status has a KEY, the category it belongs to, the same words on both forges:
//   backlog  planned  started  completed  not_planned  duplicate
// GitHub's categories are these keys. GitLab's are mapped — TRIAGE backlog, TO_DO planned,
// IN_PROGRESS started, DONE completed, CANCELED not_planned, or duplicate where the work item
// names what it duplicates. A category neither maps is passed on as the forge spells it. A key of a
// closed category closes the issue.
//
// `--set <key>` picks the status inside that category, and writes nothing where the issue
// stands in that category already, or further on — the open categories run backlog, planned,
// started, and a closed category, or a closed issue whatever status it reads, is further than any
// of them, so a closed issue answers `ahead` to an open key first; on an issue already closed, a closed
// key it does not stand in is further on too, since writing it would rewrite the close — nor, as
// `refused`, where an open issue stands in a status of a category no key orders — unless
// `--back` allows the move. Of several statuses in a category it takes the one the forge singles
// out — on GitHub named as the category, on GitLab the work item type's default open or closed
// status — else the one carrying the name that key's status has in the forge's own default set,
// where exactly one does; failing both it writes nothing and answers `refused`, the candidates in
// `set.others`, for the caller to name one with `--set-name`. Position and the forge's order
// decide nothing. `--set-name <name>` writes exactly the status named, wherever the issue stands —
// unless the caller says what it read: `--expect <name>` (`-` for no status) writes only where this
// script's own read finds the issue open in that status, and `--as <key>` only where the status
// named, spelled exactly, is still of that key — and reads back under it; either missed answers
// `moved` and sends nothing. The window between this
// script's read and its write stays: the forge takes no expected status.
// `--duplicate-of` goes with a duplicate status, and only on GitHub: GitLab marks no duplicate
// through a status.
//
// Every status shown carries `isDefault`: on GitLab whether it is the work item type's default open
// or closed status — the one the forge gives an item by itself — and null where the type lists none;
// on GitHub null always, since the forge names no default.
//
// Exit: 0 whenever an answer is printed; 2 called wrong.
//
// Three answers about a status, each leading somewhere else:
//   read: false                      nothing was read — `reason` says why. Not "no status".
//   read: true, supported: false     read, and this server, tier or repository has no statuses.
//   read: true, supported: true      `issue.status` is the status, or null: the issue has none.
// `wrote`: true — the issue read back in the status chosen; false — nothing written: none was
// needed, or the forge refused before anything landed; null — a write ran and the read-back does
// not show it, or could not be read. `set` says what was asked, the status chosen, the other
// statuses of its category, and `result`: written; already — the issue stood there; ahead — it
// stood further on; moved — not where `--expect` or `--as` said, so nothing was sent; refused;
// unsupported — this server, or this forge, cannot take the ask; uncertain — a write ran
// and its outcome did not read back. Null where the read itself failed.

import { spawnSync } from 'node:child_process';
import {
  STATUS_KEYS as KEYS, STATUS_RANK as RANK, coord, dirOk, glDuplicateOf, glStatusKey, hostOk, projectPathOk, repoOk, resolveRepository, text, writeAll,
} from './lib/forge.mjs';

const usage = 'usage: node issue-status.mjs [--number <n> [--set <key> [--back] | --set-name <name>'
  + ' [--expect <name|->] [--as <key>]] [--duplicate-of <n>]] [--forge gh|glab] [--repo <path>] [--host <host>] [--repo-dir <path>]';
const die = (msg) => { writeAll(2, `issue-status: ${msg}\n${usage}\n`); process.exit(2); };


const FLAGS = {
  '--number': 'number', '--set': 'set', '--set-name': 'setName', '--duplicate-of': 'dup', '--expect': 'expect', '--as': 'as',
  '--forge': 'forge', '--repo': 'repo', '--host': 'host', '--repo-dir': 'dir',
};
const opts = { number: null, set: null, setName: null, dup: null, expect: null, as: null, back: false, forge: null, repo: null, host: null, dir: null };
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i += 1) {
  if (argv[i] === '--back') {
    if (opts.back) die('--back given twice');
    opts.back = true;
    continue;
  }
  const key = Object.hasOwn(FLAGS, argv[i]) ? FLAGS[argv[i]] : null;
  if (!key) die(`unknown argument '${argv[i]}'`);
  if (i + 1 >= argv.length || argv[i + 1] === '') die(`${argv[i]} takes a value`);
  if (opts[key] !== null) die(`${argv[i]} given twice`);
  opts[key] = argv[i += 1];
}
opts.dir ??= process.cwd();
// A GraphQL `Int` is 32-bit, and a number past it fails the whole request.
const intOk = (w) => /^[1-9][0-9]{0,9}$/.test(w) && Number(w) <= 2147483647;
if (opts.number !== null && !intOk(opts.number)) die('--number takes an issue number');
if (opts.set !== null && opts.setName !== null) die('--set takes a key and --set-name a name: give one');
if ((opts.set !== null || opts.setName !== null) && opts.number === null) die('a status is set on an issue: give --number');
if (opts.set !== null && !KEYS.includes(opts.set)) die(`--set takes a key: ${KEYS.join(', ')} — a status by its name is --set-name`);
// A name is the forge's own text, compared whole: one with padding is another status.
if (opts.setName !== null && (opts.setName.trim() !== opts.setName || [...opts.setName].length > 255)) {
  die('--set-name takes a status name as the forge spells it');
}
if (opts.back && opts.set === null) die('--back goes with --set: a status named with --set-name is written wherever the issue stands');
if ((opts.expect !== null || opts.as !== null) && opts.setName === null) die('--expect and --as go with --set-name: a key decides by its own read');
if (opts.expect !== null && opts.expect !== '-' && (opts.expect.trim() !== opts.expect || [...opts.expect].length > 255)) {
  die('--expect takes a status name as the forge spells it, or - for none');
}
if (opts.as !== null && !KEYS.includes(opts.as)) die(`--as takes a key: ${KEYS.join(', ')}`);
if (opts.dup !== null) {
  if (!intOk(opts.dup)) die('--duplicate-of takes an issue number');
  if (opts.set === null && opts.setName === null) die('--duplicate-of goes with the duplicate status being set');
  if (opts.set !== null && opts.set !== 'duplicate') die('--duplicate-of goes with --set duplicate');
  if (opts.dup === opts.number) die('an issue is no duplicate of itself');
}
if (opts.set === 'duplicate' && opts.dup === null) die('--set duplicate takes --duplicate-of: the issue it duplicates');
if (!dirOk(opts.dir)) die(`--repo-dir '${opts.dir}' is not a directory`);
if (opts.forge !== null && opts.forge !== 'gh' && opts.forge !== 'glab') die('--forge takes gh or glab');
if (opts.host !== null && !hostOk(opts.host)) die('--host takes a forge host');
if (opts.repo !== null && !projectPathOk(opts.repo)) die(`--repo '${opts.repo}' is not a repository path`);
if (opts.repo !== null && opts.forge === null) die('--repo takes --forge with it');
if (opts.repo !== null && opts.forge === 'gh' && !repoOk(opts.repo)) die('--repo on GitHub takes owner/name');
if (opts.forge === 'gh' && opts.host !== null && opts.repo === null) die('--host on GitHub takes --repo with it');

const asked = opts.set !== null || opts.setName !== null;
const answer = {
  read: false,
  supported: null,
  forge: null,
  host: null,
  repo: null,
  statuses: null,
  issue: null,
  set: asked ? { asked: opts.set ?? opts.setName, by: opts.set !== null ? 'key' : 'name', back: opts.back,
    duplicateOf: opts.dup === null ? null : Number(opts.dup), chosen: null, others: [], result: null } : null,
  wrote: false,
  after: null,
  reason: null,
  notes: [],
};
const out = () => { writeAll(1, `${JSON.stringify(answer, null, 2)}\n`); process.exit(0); };
const refuse = (msg) => { answer.reason = text(msg); out(); };
// An ask settled without a write: `result` says which way, for a caller that branches on it.
const settle = (result, msg) => { answer.set.result = result; refuse(msg); };

const resolved = resolveRepository({ dir: opts.dir, forge: opts.forge, host: opts.host, repo: opts.repo });
if (resolved.reason) refuse(resolved.reason);
const { forge, host, path } = resolved;
Object.assign(answer, { forge, host, repo: path });

// --- one GraphQL request, the whole of it on stdin
// `--input` alone sends no Content-Type, which GitLab reads as an empty document; a `-f` list
// field is dropped by glab without a word. So the body is JSON and the header is named.
const gql = (query, variables) => {
  const r = spawnSync(forge, ['api', '--hostname', host, 'graphql', '-H', 'Content-Type: application/json', '--input', '-'], {
    cwd: opts.dir,
    encoding: 'utf8',
    timeout: 60000,
    maxBuffer: 32 * 1024 * 1024,
    input: JSON.stringify({ query, variables }),
    env: { ...process.env, LC_ALL: 'C', LANG: 'C', LC_MESSAGES: 'C' },
  });
  const line = (r.stderr || '').split(/[\r\n]+/).map((l) => l.trim()).filter(Boolean).pop() || 'no detail';
  const timedOut = Boolean(r.error && r.error.code === 'ETIMEDOUT');
  // Both CLIs exit 1 where part of an answer errored, the good part already on stdout: what was
  // printed decides, never the status.
  let json = null;
  try { json = JSON.parse(r.stdout || ''); } catch { json = null; }
  // A body that parses is still no verdict on a write where a gateway sent it: a 5xx or a timeout
  // leaves the write free to land.
  if (json && typeof json === 'object') return { json, why: null, answered: !timedOut && !/\bHTTP 5\d\d\b/.test(r.stderr || '') };
  const why = timedOut ? `${forge} timed out — that is no answer, not an empty one`
    : r.error && r.error.code === 'ENOENT' ? `${forge} is not on PATH`
      : line.startsWith(`${forge}:`) ? text(line) : text(`${forge}: ${line}`);
  // Only the forge's own refusal of the request — a 4xx — says it will not land.
  return { json: null, why, answered: !timedOut && /\bHTTP 4\d\d\b/.test(line) };
};
// GraphQL errors, and the bare `{"message": …}` an HTTP refusal carries instead.
const errorsOf = (json) => [
  ...(Array.isArray(json.errors) ? json.errors.filter(Boolean) : []),
  ...(!json.data && typeof json.message === 'string' ? [{ message: json.message }] : []),
];
const said = (e) => text(typeof e.message === 'string' ? e.message : 'an error with no message');
// A server without statuses refuses a query naming them as a schema error: the field or type is
// not there. That is this server's answer, not a failed read. Any other schema error is a failed read.
// Named by the type a field is missing on, so a `status` missing from some other type is no answer.
const STATUS_TYPES = new Set(['PlanningStatus', 'PlanningStatusCategory', 'SetIssueStatusInput', 'WorkItemWidgetStatus',
  'WorkItemWidgetDefinitionStatus', 'WorkItemStatus', 'WorkItemsStatusesStatusID', 'WorkItemWidgetStatusInput']);
const STATUS_FIELDS = new Set(['Issue.status', 'Issue.viewerCanSetStatus', 'Repository.planningStatuses',
  'Mutation.setIssueStatus', 'WorkItemUpdateInput.statusWidget']);
const lacking = (e) => {
  const x = e && e.extensions;
  if (!x) return false;
  if (x.code === 'undefinedType') return STATUS_TYPES.has(x.typeName);
  if (x.code === 'undefinedField') return STATUS_TYPES.has(x.typeName) || STATUS_FIELDS.has(`${x.typeName}.${x.fieldName}`);
  if (x.code === 'argumentNotAccepted') return [x.name, x.argumentName].includes('statusWidget');
  return false;
};
// Unsupported only where every error says so: one beside them about anything else is a failed read.
const unsupportedBy = (errs) => errs.length > 0 && errs.every(lacking);
// GitLab's duplicate link is older than its status widget, so a server refusing both has no
// statuses; refused alone, it is a failed read.
const onDupLink = (e) => Boolean(e && e.extensions && e.extensions.code === 'undefinedField'
  && e.extensions.typeName === 'WorkItem' && e.extensions.fieldName === 'duplicatedToWorkItemUrl');
const glUnsupportedBy = (errs) => errs.some(lacking) && errs.every((e) => lacking(e) || onDupLink(e));
// What a failed read says: the error that is about neither statuses nor that link, where one is.
const firstSaid = (errs) => said(errs.find((e) => !lacking(e) && !onDupLink(e)) || errs.find((e) => !lacking(e)) || errs[0]);

// --- GitHub
const ghStatus = (s) => ({
  id: s.id,
  name: s.name,
  key: s.category && typeof s.category.key === 'string' ? s.category.key : null,
  category: s.category && typeof s.category.key === 'string' ? s.category.key : null,
  state: s.category && s.category.state === 'CLOSED' ? 'closed' : 'open',
  // The category's own name: the status of that name is the one a key picks among several.
  categoryName: s.category && typeof s.category.name === 'string' ? s.category.name : null,
  isDefault: null,
});
const GH = {
  read: (withIssue) => {
    const [owner, repo] = path.split('/');
    const dup = opts.dup !== null;
    const query = `query($owner: String!, $repo: String!${withIssue ? ', $number: Int!' : ''}${dup ? ', $dup: Int!' : ''}) {
  rateLimit { cost remaining }
  repository(owner: $owner, name: $repo) {
    planningStatuses(first: 100) { totalCount pageInfo { hasNextPage } nodes { id name category { key name state stateReason } } }
    ${withIssue ? 'issue(number: $number) { id number state stateReason viewerCanSetStatus status { id name category { key name state } } duplicateOf { number url } }' : ''}
    ${dup ? 'dup: issue(number: $dup) { id number }' : ''}
  }
}`;
    const r = gql(query, { owner, repo, ...(withIssue ? { number: Number(opts.number) } : {}), ...(dup ? { dup: Number(opts.dup) } : {}) });
    if (!r.json) return { why: r.why };
    const errs = errorsOf(r.json);
    if (unsupportedBy(errs)) return { supported: false, why: 'this server carries no issue statuses' };
    const d = r.json.data && r.json.data.repository;
    // A number that is no issue here comes back null with a NOT_FOUND naming it — a pull request's
    // number among them.
    const missing = (alias) => errs.some((e) => e.type === 'NOT_FOUND' && Array.isArray(e.path) && e.path[1] === alias);
    if (!d) return { why: errs.length ? firstSaid(errs) : 'the repository was not found, or this token cannot see it' };
    if (withIssue && !d.issue) {
      return { why: missing('issue') ? `there is no issue ${opts.number} here, or this token cannot see it`
        : errs.length ? firstSaid(errs) : `issue ${opts.number} did not come back` };
    }
    const other = errs.filter((e) => !(e.type === 'NOT_FOUND' && Array.isArray(e.path) && e.path[1] === 'dup'));
    if (other.length) return { why: said(other[0]) };
    const ps = d.planningStatuses;
    // Statuses the repository does not offer — a preview switched off — read as none at all.
    if (!ps || ps.totalCount === 0) return { supported: false, why: 'this repository offers no issue statuses' };
    if (!Array.isArray(ps.nodes)) return { why: `the repository counts ${ps.totalCount} statuses and listed none of them` };
    if (ps.pageInfo && ps.pageInfo.hasNextPage) return { why: `the repository lists ${ps.totalCount} statuses, more than one page reads` };
    const statuses = ps.nodes.filter(Boolean).map(ghStatus);
    if (statuses.length !== ps.totalCount) return { why: `${statuses.length} of the repository's ${ps.totalCount} statuses came back` };
    let issue = null;
    if (withIssue) {
      const i = d.issue;
      let dupOf = null;
      if (i.duplicateOf) {
        let m = null;
        try { m = new URL(i.duplicateOf.url).pathname.match(/^\/([^/]+)\/([^/]+)\/issues\/(\d+)$/); } catch { m = null; }
        dupOf = m && `${m[1]}/${m[2]}`.toLowerCase() === path.toLowerCase() ? `#${m[3]}` : coord(i.duplicateOf.url);
      }
      issue = {
        id: i.id,
        number: i.number,
        state: i.state === 'CLOSED' ? 'closed' : 'open',
        reason: i.stateReason ? String(i.stateReason).toLowerCase() : null,
        status: i.status ? (({ name, key, category, isDefault }) => ({ id: i.status.id, name, key, category, isDefault }))(ghStatus(i.status)) : null,
        duplicateOf: dupOf,
        canSet: i.viewerCanSetStatus !== false,
      };
    }
    return { supported: true, statuses, issue, dup: dup ? (d.dup ? d.dup.id : null) : undefined };
  },
  write: (issue, status, dupId) => gql(
    `mutation($issueId: ID!, $statusId: ID!${dupId ? ', $dupId: ID!' : ''}) {
  setIssueStatus(input: {issueId: $issueId, statusId: $statusId${dupId ? ', duplicateIssueId: $dupId' : ''}}) { issue { id } }
}`,
    { issueId: issue.id, statusId: status.id, ...(dupId ? { dupId } : {}) },
  ),
};

// --- GitLab
const STATUS_DEF = '... on WorkItemWidgetDefinitionStatus { allowedStatuses { id name category } defaultOpenStatus { id } defaultClosedStatus { id } }';
// `defaults` null where the type lists no statuses, and so names no default either.
const glStatus = (s, defaults = null) => {
  const cat = typeof s.category === 'string' && s.category !== '' ? s.category.toLowerCase() : null;
  return {
    id: s.id,
    name: s.name,
    key: glStatusKey(s.category),
    category: cat,
    state: cat === 'done' || cat === 'canceled' ? 'closed' : 'open',
    isDefault: defaults ? Boolean(s.id) && (s.id === defaults.open || s.id === defaults.closed) : null,
  };
};
const GL = {
  read: (withIssue) => {
    const query = withIssue
      ? `query($path: ID!, $iid: String!) {
  queryComplexity { score limit }
  project(fullPath: $path) {
    workItems(iid: $iid, first: 1) { nodes { id iid state duplicatedToWorkItemUrl
      workItemType { name widgetDefinitions { type ${STATUS_DEF} } }
      widgets { type ... on WorkItemWidgetStatus { status { id name category } } } } }
  }
}`
      : `query($path: ID!) {
  queryComplexity { score limit }
  project(fullPath: $path) { workItemTypes(name: ISSUE) { nodes { name widgetDefinitions { type ${STATUS_DEF} } } } }
}`;
    const r = gql(query, { path, ...(withIssue ? { iid: opts.number } : {}) });
    if (!r.json) return { why: r.why };
    const errs = errorsOf(r.json);
    if (glUnsupportedBy(errs)) return { supported: false, why: 'this server carries no work item statuses' };
    if (errs.length) return { why: firstSaid(errs) };
    const p = r.json.data && r.json.data.project;
    // GitLab answers a project it will not show with `null` and no error.
    if (!p) return { why: 'the project was not found, or this token cannot see it' };
    const w = withIssue ? (p.workItems && Array.isArray(p.workItems.nodes) ? p.workItems.nodes[0] : undefined) : null;
    if (withIssue && !w) {
      return { why: p.workItems ? `there is no issue ${opts.number} here, or this token cannot see it` : `issue ${opts.number} did not come back` };
    }
    const type = withIssue ? w.workItemType : (p.workItemTypes && Array.isArray(p.workItemTypes.nodes) ? p.workItemTypes.nodes[0] : null);
    const def = type && Array.isArray(type.widgetDefinitions)
      ? type.widgetDefinitions.find((x) => x && x.type === 'STATUS') : null;
    // The widget belongs to a tier and to a type: a work item without it has no status here, and
    // one carrying it has one whatever its type's definition lists.
    const widget = withIssue ? (Array.isArray(w.widgets) ? w.widgets : []).find((x) => x && x.type === 'STATUS') : null;
    const listed = Boolean(def && Array.isArray(def.allowedStatuses));
    if (withIssue ? !widget : !listed) {
      return { supported: false, why: `${type && type.name ? `a work item of type ${text(type.name)}` : 'an issue'} carries no status here` };
    }
    const defaults = listed ? { open: def.defaultOpenStatus && def.defaultOpenStatus.id, closed: def.defaultClosedStatus && def.defaultClosedStatus.id } : null;
    const statuses = listed ? def.allowedStatuses.filter(Boolean).map((s) => glStatus(s, defaults)) : [];
    const notes = listed ? [] : ['the work item carries a status, and its type lists none it may take'];
    let issue = null;
    if (withIssue) {
      const s = widget.status ? glStatus(widget.status, defaults) : null;
      const dupOf = glDuplicateOf(w.duplicatedToWorkItemUrl);
      const key = s && glStatusKey(widget.status.category, w.duplicatedToWorkItemUrl);
      issue = {
        id: w.id,
        number: Number(w.iid),
        state: w.state === 'CLOSED' ? 'closed' : 'open',
        reason: null,
        status: s ? { id: s.id, name: s.name, key, category: s.category, isDefault: s.isDefault } : null,
        duplicateOf: dupOf,
        canSet: true,
      };
    }
    return { supported: true, statuses, issue, notes };
  },
  write: (issue, status) => gql(
    `mutation($id: WorkItemID!, $status: WorkItemsStatusesStatusID!) {
  workItemUpdate(input: {id: $id, statusWidget: {status: $status}}) { errors }
}`,
    { id: issue.id, status: status.id },
  ),
};
const F = forge === 'gh' ? GH : GL;

// The name each key's status carries in the forge's own default set — forge-docs.md links the
// page each list is read from. A key picks by it only where its category holds several statuses
// and the forge singles none out; each forge's list is its own, never the other's.
const DEFAULT_NAMES = {
  gh: { backlog: 'Backlog', planned: 'Todo', started: 'In progress', completed: 'Done', not_planned: 'Not planned', duplicate: 'Duplicate' },
  glab: { planned: 'To do', started: 'In progress', completed: 'Done', not_planned: "Won't do" },
};

// What a reader is shown of a status and an issue: no forge ids, which nothing downstream takes.
const shown = (s) => {
  const { name, key, category, state, isDefault } = s;
  return { name, key, category, state, isDefault };
};
const shownIssue = (i) => (i ? {
  number: i.number, state: i.state, reason: i.reason,
  status: i.status ? { name: i.status.name, key: i.status.key, category: i.status.category, isDefault: i.status.isDefault } : null,
  duplicateOf: i.duplicateOf,
} : null);

const before = F.read(opts.number !== null);
if (before.supported === false) {
  answer.read = true;
  answer.supported = false;
  if (asked) settle('unsupported', before.why);
  refuse(before.why);
}
if (!before.supported) refuse(before.why);
answer.read = true;
answer.supported = true;
answer.statuses = before.statuses.map(shown);
answer.issue = shownIssue(before.issue);
answer.notes.push(...(before.notes || []));
if (!asked) out();

// --- which status the ask names
const issue = before.issue;
const current = issue.status;
const set = answer.set;
// GitLab keeps duplicates in the canceled category beside every other cancellation, and marks the
// duplicate itself elsewhere.
if (forge === 'glab' && (opts.dup !== null || opts.set === 'duplicate')) {
  settle('unsupported', 'GitLab marks no duplicate through a status: its work items take no duplicate link here');
}
// …nor takes one off through it: a status written would leave the item reading as the duplicate it is.
if (forge === 'glab' && opts.set === 'not_planned' && issue.duplicateOf) {
  settle('unsupported', 'the work item is a duplicate, and GitLab takes that link off through no status');
}
let chosen = null;
if (opts.setName !== null) {
  const exact = before.statuses.filter((s) => s.name === opts.setName);
  // A caller saying what it read names the status as it read it: no other spelling stands in.
  const guarded = opts.expect !== null || opts.as !== null;
  const loose = exact.length || guarded ? exact : before.statuses.filter((s) => s.name.toLowerCase() === opts.setName.toLowerCase());
  if (loose.length !== 1) {
    settle('refused', loose.length ? `${loose.length} statuses answer to '${opts.setName}': name one exactly`
      : `there is no status named '${opts.setName}' here`);
  }
  chosen = loose[0];
  set.chosen = chosen.name;
  set.others = before.statuses.filter((s) => s.key === chosen.key && s !== chosen).map((s) => s.name);
  // What the caller read, before anything here: a move since is not this write's to overwrite.
  // What the caller read was an open issue: one closed since has moved too.
  if (opts.expect !== null && ((current ? current.name : '-') !== opts.expect || issue.state === 'closed')) {
    settle('moved', `the issue stands in ${current ? current.name : 'no status'}${issue.state === 'closed' ? ', closed' : ''}, not ${opts.expect === '-' ? 'no status' : opts.expect} as expected`);
  }
  if (opts.as !== null && chosen.key !== opts.as) settle('moved', `${chosen.name} is ${chosen.key ?? 'of no category'} now, not ${opts.as} as expected`);
  if (current && current.id === chosen.id && (chosen.key !== 'duplicate' || issue.duplicateOf === `#${opts.dup}`)) {
    settle('already', `the issue is in ${chosen.name} already`);
  }
} else {
  const key = opts.set;
  const inKey = before.statuses.filter((s) => s.key === key);
  set.others = inKey.map((s) => s.name);
  // A closed issue stands past every open category, whatever status it reads in — one closed in an
  // open status of the category asked included: a key does not reopen it.
  const at = Math.max(current && Object.hasOwn(RANK, current.key) ? RANK[current.key] : -1, issue.state === 'closed' ? 3 : -1);
  if (!opts.back && RANK[key] < 3 && at > RANK[key]) {
    settle('ahead', `the issue is ahead already: ${issue.state === 'closed' ? 'closed' : `${current.name} (${current.key})`} — --back moves it back`);
  }
  // An open issue in a status of no category this script orders stands nowhere it can compare: a
  // key never writes over it, since that may be a move back.
  if (!opts.back && issue.state !== 'closed' && current && !Object.hasOwn(RANK, current.key ?? '')) {
    settle('refused', `the issue stands in ${current.name}, of ${current.key ? `the category ${current.key}` : 'no category'}, which no key orders — --back writes over it`);
  }
  // A duplicate of another original is not the duplicate asked for: the status stays, the link moves.
  if (current && current.key === key && (key !== 'duplicate' || issue.duplicateOf === `#${opts.dup}`)) {
    set.chosen = current.name;
    set.others = inKey.filter((s) => s.id !== current.id).map((s) => s.name);
    settle('already', `the issue is in ${key} already: ${current.name}`);
  }
  // Closed already, in another closed category or as a duplicate of another original: the close
  // stands, and a key does not rewrite its reason or its original.
  if (!opts.back && RANK[key] === 3 && issue.state === 'closed') {
    const how = current ? ` in ${current.name} (${current.key}${issue.duplicateOf ? ` of ${issue.duplicateOf}` : ''})` : '';
    settle('ahead', `the issue is ahead already: closed${how} — --back writes over the close`);
  }
  if (!inKey.length) settle('refused', `this repository has no status in ${key}`);
  const named = (list, name) => list.filter((s) => s.name.toLowerCase() === name.toLowerCase());
  const singled = inKey.length === 1 ? inKey
    : forge === 'gh' ? inKey.filter((s) => s.categoryName && s.name.toLowerCase() === s.categoryName.toLowerCase())
      : inKey.filter((s) => s.isDefault);
  const picked = singled.length === 1 ? singled
    : Object.hasOwn(DEFAULT_NAMES[forge], key) ? named(inKey, DEFAULT_NAMES[forge][key]) : [];
  if (picked.length !== 1) {
    settle('refused', `${inKey.length} statuses in ${key}, and none singled out — name one with --set-name: ${inKey.map((s) => s.name).join(', ')}`);
  }
  chosen = picked[0];
  set.chosen = chosen.name;
  set.others = inKey.filter((s) => s !== chosen).map((s) => s.name);
}
if (chosen.key === 'duplicate' && opts.dup === null) settle('refused', `${chosen.name} marks a duplicate: give --duplicate-of`);
if (chosen.key !== 'duplicate' && opts.dup !== null) settle('refused', `${chosen.name} is not a duplicate status, and --duplicate-of goes with one`);
if (opts.dup !== null && !before.dup) settle('refused', `there is no issue ${opts.dup} here to be the original, or this token cannot see it`);
if (!issue.canSet) settle('refused', 'this token may not set the status of this issue');

// --- the write, and what landed
// The read above and this write are two calls, and the write names no status it expects: a move
// made between them — GitHub's own, after a linked pull request — is overwritten.
const w = F.write(issue, chosen, before.dup);
const failures = [];
let unanswered = false;
if (!w.answered) unanswered = true;
if (!w.json) failures.push(w.why);
else {
  failures.push(...errorsOf(w.json).map(said));
  // GitLab's mutation reports a refusal it applied none of in its own `errors` field.
  const payload = w.json.data && w.json.data.workItemUpdate;
  if (payload && Array.isArray(payload.errors)) failures.push(...payload.errors.map((e) => text(String(e))));
}
const after = F.read(true);
if (!after.supported) {
  answer.wrote = null;
  settle('uncertain', `${failures.length ? `the forge answered: ${failures.join('; ')} — and ` : 'wrote, then '}could not read issue ${opts.number} back: ${after.why}`);
}
answer.after = shownIssue(after.issue);
const inStatus = Boolean(after.issue.status) && after.issue.status.id === chosen.id;
// A duplicate landed is the status and its original both; a key asked, the status under that key —
// a canceled one turned duplicate by a link made meanwhile is not the not planned asked.
const linked = chosen.key === 'duplicate' ? after.issue.duplicateOf === `#${opts.dup}`
  : (opts.set === null && opts.as === null) || (Boolean(after.issue.status) && after.issue.status.key === chosen.key);
const landed = inStatus && linked;
const moved = (after.issue.status && after.issue.status.id) !== (current && current.id) || after.issue.state !== issue.state
  || after.issue.duplicateOf !== issue.duplicateOf;
if (landed) {
  answer.wrote = true;
  set.result = 'written';
  if (failures.length) answer.reason = text(`landed, though the forge answered: ${failures.join('; ')}`);
  // What the status does beyond itself, said rather than judged: a closed category closes the
  // issue, and a duplicate names its original.
  if (after.issue.state !== chosen.state) answer.notes.push(`the issue reads ${after.issue.state} in ${chosen.name}, a status of a ${chosen.state} category`);
} else if (!moved && !unanswered) {
  answer.wrote = false;
  set.result = 'refused';
  answer.reason = text(failures.length ? `refused: ${failures.join('; ')}` : 'refused: the forge accepted the write and applied none of it');
} else {
  answer.wrote = null;
  set.result = 'uncertain';
  answer.reason = text(`${inStatus ? (chosen.key === 'duplicate' ? `it reads ${chosen.name}, but not as a duplicate of #${opts.dup}`
    : `it reads ${chosen.name}, but as ${after.issue.status.key}${after.issue.duplicateOf ? ` of ${after.issue.duplicateOf}` : ''}`)
    : unanswered ? 'the write went unanswered and may land yet' : 'did not read back as written'}${
    failures.length ? ` — ${failures.join('; ')}` : ''}`);
}
out();
