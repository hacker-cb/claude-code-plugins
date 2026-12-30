#!/usr/bin/env node
// review-round.mjs — the one writer of a review round's work directory. Prints JSON.
//
// A round is where finders, an engine and a verifier meet without handing what they
// found through anybody's words: each submits its answer here, the script checks it
// against schemas/*.json and stores it, and the next step reads the store. A findings
// pass uses the same directory with candidates and a verifier but no finders
// (`--mode pass`). Nothing here judges a finding — grouping is the caller's decision,
// a verdict is the verifier's; this script holds them to their shapes and keeps them.
//
// Usage:
//   node review-round.mjs init --mode round --base <ref> [--rung medium|high]
//                              [--sources <list>] [--language <tag>] [--narrow <text>]
//                              [--codex-model <slug>] [--codex-effort <level>] [--read-dir <dir>]...
//   node review-round.mjs init --mode pass [--tree worktree|<ref>] [--language <tag>]
//   node review-round.mjs plan    --round <id> [--depth]
//   node review-round.mjs brief   --round <id> --task <task>
//   node review-round.mjs diff    --round <id> [--number <n>]
//   node review-round.mjs show    --round <id> (--number <n> | --unit <unit>)
//   node review-round.mjs log     --round <id> (--number <n> | --unit <unit>)
//   node review-round.mjs add     --round <id> --source <source> [--task <task>] [--file <json> | --inbox]
//   node review-round.mjs inbox   --round <id> (--task <task> | --unit <unit> | --units)
//   node review-round.mjs codex   --round <id> [--timeout-s <n>]
//   node review-round.mjs status  --round <id> --task <task> [--state partial|unavailable]
//                                 [--model <model>] [--note <text>]
//   node review-round.mjs merge   --round <id> [--task <task>]
//   node review-round.mjs units   --round <id> [--append] [--file <json> | --inbox]
//   node review-round.mjs queue   --round <id> [--budget <n>]
//   node review-round.mjs task    --round <id> --unit <unit>
//   node review-round.mjs verdict --round <id> --unit <unit> [--file <json> | --inbox]
//   node review-round.mjs wait    --round <id> --for tasks|verdicts [--expect <list>] [--timeout-s <n>]
//                                 (verdicts: the groups the queue queued, unless named)
//   node review-round.mjs result  --round <id>
//
// The JSON `add`, `units` and `verdict` take arrives on stdin, from `--file`, or with `--inbox`
// from the file `inbox` named for that submission, which is removed once it is stored. `diff`
// prints the change as git wrote it, `show` a file as one side holds it, byte for byte, and
// `log` a file's history, their refusals going to stderr; everything else prints JSON.
// Exit: 0 answered; 1 a submission refused, the errors saying what to fix; 2 called
// wrong; 3 the round or the repository could not be read.

import {
  accessSync, closeSync, constants, existsSync, fstatSync, linkSync, lstatSync, mkdirSync, openSync, readFileSync, readSync,
  readdirSync, readlinkSync, realpathSync, renameSync, rmSync, statSync, unlinkSync, writeFileSync,
} from 'node:fs';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { homedir, tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { text, writeAll } from './lib/forge.mjs';
import { schemaDir, validate } from './lib/schema.mjs';

const SCRIPT = fileURLToPath(import.meta.url);
const PLUGIN = path.join(path.dirname(SCRIPT), '..');
const load = schemaDir(path.join(PLUGIN, 'schemas'));

const die = (m) => { writeAll(2, `review-round: ${m}\n${USAGE}`); process.exit(2); };
const answer = (obj, code = 0) => { writeAll(1, `${JSON.stringify(obj, null, 2)}\n`); process.exit(code); };
// `diff`, `show` and `log` print text: a refusal of theirs goes where a pipe does not pass it on as one.
const cannot = (reason) => {
  if (!['diff', 'show', 'log'].includes(cmd)) answer({ read: false, reason }, 3);
  writeAll(2, `${JSON.stringify({ read: false, reason }, null, 2)}\n`);
  process.exit(3);
};
const refuse = (errors, extra = {}) => answer({ accepted: false, errors, ...extra }, 1);

const SPEC = {
  init: ['--mode', '--base', '--tree', '--rung', '--sources', '--language', '--narrow', '--codex-model', '--codex-effort', '--read-dir'],
  plan: ['--round', '--depth'],
  brief: ['--round', '--task'],
  diff: ['--round', '--number'],
  show: ['--round', '--number', '--unit'],
  log: ['--round', '--number', '--unit'],
  add: ['--round', '--source', '--task', '--file', '--inbox'],
  inbox: ['--round', '--task', '--unit', '--units'],
  codex: ['--round', '--timeout-s'],
  status: ['--round', '--task', '--state', '--model', '--note'],
  merge: ['--round', '--task'],
  units: ['--round', '--file', '--inbox', '--append'],
  queue: ['--round', '--budget'],
  task: ['--round', '--unit'],
  verdict: ['--round', '--unit', '--file', '--inbox'],
  wait: ['--round', '--for', '--expect', '--timeout-s'],
  result: ['--round'],
};
const USAGE = `usage: node review-round.mjs <${Object.keys(SPEC).join('|')}> [flags] — see the header of this file\n`;
const [cmd, ...argv] = process.argv.slice(2);
if (!cmd || !SPEC[cmd]) die(cmd ? `unknown subcommand '${cmd}'` : 'a subcommand is required');
// A switch is answered by being there, and takes no value.
const SWITCHES = new Set(['--depth', '--append', '--inbox', '--units']);
// A flag that may be given more than once collects its values, in the order given.
const REPEATABLE = new Set(['--read-dir']);
const opts = {};
for (let i = 0; i < argv.length; i += 1) {
  if (!SPEC[cmd].includes(argv[i])) die(`${cmd} takes no argument '${argv[i]}'`);
  if (SWITCHES.has(argv[i])) { opts[argv[i]] = true; continue; }
  if (argv[i + 1] === undefined) die(`${argv[i]} needs a value`);
  // An empty one would fall back — to the working tree, to no budget, to English — and
  // the fallback answers as though it had been asked for.
  if (argv[i + 1] === '') die(`${argv[i]} was given an empty value — give it one, or drop the flag`);
  if (REPEATABLE.has(argv[i])) (opts[argv[i]] ??= []).push(argv[i + 1]);
  else opts[argv[i]] = argv[i + 1];
  i += 1;
}
if (opts['--inbox'] && opts['--file']) die('a submission comes from --file or from --inbox, not both');

// Short ids, never paths, travel between the session and the agents: a model copying a
// long temp path shortens it, and a shortened path is a relative one that lands inside
// whatever directory the agent stands in — the repository under review.
const ROUND_ID = /^r-[0-9a-f]{8}$/;
const TASK_ID = /^[a-z][a-z0-9-]{0,39}$/;
const SOURCE_ID = /^[a-z][a-z0-9:-]{0,39}$/;
const UNIT_ID = /^U[1-9][0-9]{0,4}$/;
const RANK = { Critical: 0, Important: 1, Minor: 2 };
// Coverage states, the worst first: a source is as covered as its least covered task.
const STATE_ORDER = ['unavailable', 'partial', 'depth', 'nothing', 'covered', 'n/a'];
const worse = (a, b) => (STATE_ORDER.indexOf(a) <= STATE_ORDER.indexOf(b) ? a : b);
const SOURCES = load('review-angles.json').$defs.task.properties.source.enum;
// A source the round was opened with reviews the change. Any other carries findings made
// before the round — a caller's, noticed on the way — and reviewed nothing of it.
const reviews = (req, source) => (req.sources || []).includes(source);
const ROUND_DAYS = 7; // a round's store outlives its report by a week, then goes
const WAIT_CAP_S = 540; // under the Bash tool's 10-minute ceiling, so one window is one call
// The Codex pass: how long its catalog may take, how long a pass asked to stop has before it
// is killed, how long past both its lock still holds, and how much of the diff travels in its
// prompt — a share of the model's window, or a fixed budget where the catalog gives none.
const CATALOG_MS = 60_000;
// A pass a model gave no answer goes on to the next, this many models at the most.
const MAX_RUNS = 3;
// The CLI calls a pass may make beside its runs, each bounded by CATALOG_MS: the MCP servers
// to switch off, the features that tell whether the apps connector has a switch, the catalog,
// and the sandbox's two checks before each run.
const PRE_RUN_CALLS = 3 + 2 * MAX_RUNS;
const TERM_GRACE_MS = 10_000;
const LOCK_GRACE_MS = 60_000;
const INLINE_SHARE = 0.25;
const INLINE_KB = 256;
// It goes on only where this much of its watchdog is left: less is no time to review a
// change in.
const RERUN_MIN_MS = 60_000;
// How much of a log's either end is read to say how a run went.
const LOG_END = 64 * 1024;
const MODEL_ID = /^[A-Za-z0-9][A-Za-z0-9._:/-]{0,127}$/;

// A revision git is to read — a branch, a tag, a sha, `HEAD~1` — held only to never
// reading as an option; whether it names anything is git's to say where it is resolved.
const revOk = (v) => typeof v === 'string' && v !== '' && !v.startsWith('-') && !/[\u0000-\u001f\u007f]/.test(v);
// A path handed on inside a command is single-quoted, a quote in it closed and escaped, so
// the shell never reads it as anything but one word.
const sq = (v) => `'${v.replaceAll("'", `'\\''`)}'`;
const real = (p) => { try { return realpathSync(p); } catch { return null; } };
const inside = (child, parent) => child === parent || child.startsWith(parent + path.sep);
// Where no search starts and no sandbox opens whole: a network volume, a disk snapshot, a
// cloud folder whose files download when read may sit under any of these — and `find` from
// one has held the machine's open-file table before. A path is too wide where it is one of
// them or holds one; one inside them, named, is not.
const forbiddenRoots = () => {
  const home = homedir();
  return [...new Set(['/', home, '/Users', '/Volumes', path.join(home, 'Library'), '/System', '/System/Volumes/Data']
    .flatMap((p) => [p, real(p)]).filter(Boolean))];
};
const FORBIDDEN_SAID = '/, ~, /Users, /Volumes, ~/Library or /System';
const tooWide = (p) => p === path.sep || forbiddenRoots().some((f) => f === p || f.startsWith(p + path.sep));
const MAX_READ_DIRS = 8;
const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));
// Written beside the target and renamed over it: a reader of the store — `wait`, a second
// checker, `result` — sees the old file or the new one, never a truncated half.
const tmpBeside = (file, data) => {
  const tmp = `${file}.${process.pid}.${randomBytes(3).toString('hex')}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(data, null, 2)}\n`);
  return tmp;
};
const writeJson = (file, data) => renameSync(tmpBeside(file, data), file);
// The same write, except that it claims a name nobody holds: `link` fails where the
// target exists, so two writers racing for one name cannot both believe they took it.
const claimJson = (file, data) => {
  const tmp = tmpBeside(file, data);
  try {
    linkSync(tmp, file);
  } catch (e) {
    if (e.code !== 'EEXIST') throw e;
    return false;
  } finally {
    unlinkSync(tmp);
  }
  return true;
};
const roundsRoot = () => {
  const base = real(process.env.TMPDIR || tmpdir());
  return base && path.join(base, 'hcb-review');
};
// A shared temp directory lets anyone create this path first — a link to somewhere of
// theirs, or a directory everybody can write — and a round's diff is the whole change
// under review. Only a real directory of this user's, closed to others, holds rounds.
function checkRoot(root) {
  let st;
  try { st = lstatSync(root); } catch (e) { cannot(`the rounds directory ${root} cannot be read: ${e.code || e.message}`); }
  if (st.isSymbolicLink() || !st.isDirectory()) cannot(`${root} is not a directory of its own — it may be a link someone else put there`);
  if (typeof process.getuid === 'function' && st.uid !== process.getuid()) cannot(`${root} belongs to another user`);
  if ((st.mode & 0o077) !== 0) cannot(`${root} is open to others — a round's diff, its candidates and its evidence are in there`);
}

// Raw output, not trimmed: a line count taken after a trim is short by the blank lines
// the trim ate, and an anchor on the last line of such a file would read as outside it.
// `bytes` keeps what git printed as bytes, for a file shown as it is stored.
// The most one read takes in: past it a file is refused by name, never read whole.
const READ_CAP = 64 * 1024 * 1024;
const gitIn = (cwd) => (args, input, bytes = false) => {
  const r = spawnSync('git', args, {
    cwd,
    input,
    encoding: bytes ? 'buffer' : 'utf8',
    maxBuffer: READ_CAP,
    // A clean filter of the checkout's own — git-lfs, a normalizer — runs inside
    // `hash-object`, and one that hangs would hold the whole round with it.
    timeout: 120_000,
    env: { ...process.env, LC_ALL: 'C', LANG: 'C', LC_MESSAGES: 'C', GIT_OPTIONAL_LOCKS: '0' },
  });
  return {
    ok: r.status === 0,
    code: r.status,
    out: r.stdout || (bytes ? Buffer.alloc(0) : ''),
    err: String(r.stderr || '').trim() || (r.error?.message ?? ''),
  };
};

// The checkout this runs in — the one `init` opens a round for.
function repository() {
  const top = gitIn(process.cwd())(['rev-parse', '--show-toplevel']);
  if (!top.ok) cannot('not inside a git working tree — there is no tree to review');
  const dir = real(top.out.trim());
  return { top: dir, git: gitIn(dir) };
}

function openRound() {
  const id = opts['--round'];
  if (!id) die('--round is required');
  if (!ROUND_ID.test(id)) die(`--round '${id}' is not a round id — pass the id init printed, never a path`);
  const root = roundsRoot();
  const dir = root && path.join(root, id);
  if (!dir || !existsSync(path.join(dir, 'request.json'))) {
    cannot(`there is no round '${id}' under ${root} — pass the id init printed`);
  }
  checkRoot(root);
  const round = { id, dir, req: readJson(path.join(dir, 'request.json')) };
  foreign(round);
  return round;
}

// Every session's rounds share one store, so a round id carried into another session opens
// as readily as its own, and its steps would write into a round somebody else waits on.
// Claude Code hands its session id to every tool process, its agents' and the background
// Codex pass's included — the one mark a round's own steps share wherever they run. A side
// without one, run outside Claude Code, has nothing to tell by.
const SESSION_ID = /^[A-Za-z0-9_-]{1,128}$/;
const sessionNow = () => (SESSION_ID.test(process.env.CLAUDE_CODE_SESSION_ID ?? '') ? process.env.CLAUDE_CODE_SESSION_ID : null);
function foreign(round) {
  const owner = round.req.session;
  const now = sessionNow();
  if (typeof owner !== 'string' || now === null || owner === now) return;
  cannot(`round ${round.id} was opened by another Claude Code session — pass the id your own init printed; a session cleared since it opened the round is another session too, and opens a new one`);
}

// A round belongs to the checkout that opened it: its blobs and anchors describe that
// tree, and read against another one they would describe a change nobody made. So every
// step after `init` reads that checkout, wherever it is run from — an agent starts in its
// session's directory, which may be another checkout of the same repository, or another
// repository. Null where it no longer stands.
function checkoutAt(round) {
  const { top } = round.req;
  const at = existsSync(top) ? gitIn(top)(['rev-parse', '--show-toplevel']) : null;
  return at?.ok && real(at.out.trim()) === top ? { top, git: gitIn(top) } : null;
}
const goneCheckout = (round) => `round ${round.id} was opened for ${round.req.top}, which is no longer a git checkout — open a new round`;
function checkoutOf(round) {
  return checkoutAt(round) ?? cannot(goneCheckout(round));
}
// Said to an agent whose own directory is not the round's checkout, where its reading
// starts: what it reads from there is another tree, and nothing later tells it so.
function elsewhere(round) {
  const at = gitIn(process.cwd())(['rev-parse', '--show-toplevel']);
  const here = at.ok ? real(at.out.trim()) : null;
  if (here === round.req.top) return null;
  return `this runs in ${here ?? 'no git checkout'}, not in the round's checkout — every file you read is under checkout`;
}

// Where a submission written to a file waits to be handed in: inside the round, named for
// what it answers — so the agent passes back no path, and a path it copied short cannot put
// the file anywhere this reads. One name for each side: `inbox` prints it, `--inbox` reads it.
const INBOX = { task: (t) => `task-${t}`, unit: (u) => `unit-${u}`, units: () => 'units' };
const inboxOf = (round, name) => path.join(round.dir, 'inbox', `${name}.json`);

// A file to write a submission into, for an agent whose shell will not carry JSON on stdin:
// it writes there with its own tool, then hands in with `--inbox`. Nothing stands at the path
// it is given, since a write tool may refuse to replace a file it has not read.
function inbox() {
  const round = openRound();
  const named = [opts['--task'], opts['--unit'], opts['--units']].filter((v) => v !== undefined);
  if (named.length !== 1) die('inbox names one submission: --task <task>, --unit <unit> or --units');
  if (opts['--task'] !== undefined && !TASK_ID.test(opts['--task'])) die(`--task '${opts['--task']}' is not a task id: lowercase letters, digits and "-"`);
  const name = opts['--units'] ? INBOX.units()
    : opts['--unit'] !== undefined ? INBOX.unit(queued(round, opts['--unit']).unit) : INBOX.task(opts['--task']);
  const file = inboxOf(round, name);
  try {
    mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
    rmSync(file, { force: true });
  } catch (e) { cannot(`the inbox of round ${round.id} could not be made ready: ${e.message}`); }
  answer({ read: true, path: file });
}

// The inbox file a submission came from, removed once it is stored: one refused stays, for
// its writer to read, fix and hand in again.
let fromInbox = null;
const handedIn = (body) => {
  if (fromInbox) rmSync(fromInbox, { force: true });
  return answer(body);
};

function submission(round, name) {
  const file = opts['--inbox'] ? inboxOf(round, name) : opts['--file'];
  let raw;
  try {
    raw = file ? readFileSync(file, 'utf8') : readFileSync(0, 'utf8');
  } catch (e) {
    refuse([{ at: '', message: opts['--inbox'] && e.code === 'ENOENT'
      ? 'nothing waits in the inbox — run inbox for this submission, write the JSON to the path it prints, then hand it in'
      : `the submission could not be read: ${e.message}` }]);
  }
  if (opts['--inbox']) fromInbox = file;
  if (!raw.trim()) refuse([{ at: '', message: 'the submission is empty — pass the JSON on stdin, with --file, or with --inbox' }]);
  try {
    return JSON.parse(raw);
  } catch (e) {
    return refuse([{ at: '', message: `the submission is not JSON: ${e.message}` }]);
  }
}

const relOk = (p) => typeof p === 'string' && p !== '' && !path.isAbsolute(p)
  && !p.includes('\0') && !p.split(/[\\/]/).includes('..');
// A path git's line-based batches read as itself: they split on newlines, unquote a line
// opening with `"` and strip a trailing CR. Any other path is asked about alone.
const batchable = (p) => !/^"|\n|\r$/.test(p);
const lineCount = (text) => {
  if (text === '') return 0;
  const n = text.split('\n').length;
  return text.endsWith('\n') ? n - 1 : n;
};

// A path as git quotes it where it carries a tab, a quote, a backslash or a control
// character: C escapes, octal for raw bytes.
const unquote = (s) => {
  if (!s.startsWith('"') || !s.endsWith('"')) return s;
  const bytes = [];
  const named = { n: 10, t: 9, '"': 34, '\\': 92, a: 7, b: 8, f: 12, r: 13, v: 11 };
  // By code point: a character outside the BMP is two UTF-16 units, and encoding each
  // alone would turn it into two replacement characters.
  const chars = [...s.slice(1, -1)];
  for (let i = 0; i < chars.length; i += 1) {
    if (chars[i] !== '\\') { bytes.push(...Buffer.from(chars[i], 'utf8')); continue; }
    const n = chars[i + 1];
    if (Object.hasOwn(named, n)) { bytes.push(named[n]); i += 1; } else if (/[0-7]/.test(n)) {
      bytes.push(parseInt(chars.slice(i + 1, i + 4).join(''), 8)); i += 3;
    } else bytes.push(92);
  }
  return Buffer.from(bytes).toString('utf8');
};

// The change split per file, each chunk with the path it lands at, the one it left
// where it moved, and its line counts. The paths are read from the lines git writes for
// them — `---`/`+++`, `rename`/`copy` — and from the header only where neither exists
// (a binary or mode-only change), where the two halves of `a/P b/P` are the same path.
function diffChunks(text) {
  // Line starts by hand: `^` under the `m` flag also matches after a lone \r, U+2028 and
  // U+2029, which a changed line may carry in its content.
  const starts = [];
  for (let at = 0; at !== -1 && at < text.length; at = text.indexOf('\n', at) + 1 || -1) {
    if (text.startsWith('diff --git ', at)) starts.push(at);
  }
  return starts.map((at, i) => {
    const body = text.slice(at, i + 1 < starts.length ? starts[i + 1] : text.length);
    let a; let b; let added = 0; let removed = 0; let hunk = false;
    // Git ends a `---`/`+++` line with a TAB where an unquoted path holds a space.
    const side = (token, prefix) => {
      const t = unquote(token.replace(/\t$/, ''));
      if (t === '/dev/null') return null;
      return t.startsWith(prefix) ? t.slice(prefix.length) : t;
    };
    for (const line of body.split('\n')) {
      if (line.startsWith('@@')) { hunk = true; continue; }
      if (hunk) {
        if (line.startsWith('+')) added += 1;
        else if (line.startsWith('-')) removed += 1;
        continue;
      }
      if (line.startsWith('--- ')) a = side(line.slice(4), 'a/');
      else if (line.startsWith('+++ ')) b = side(line.slice(4), 'b/');
      else if (/^(rename|copy) from /.test(line)) a = unquote(line.replace(/^(rename|copy) from /, ''));
      else if (/^(rename|copy) to /.test(line)) b = unquote(line.replace(/^(rename|copy) to /, ''));
    }
    if (a === undefined && b === undefined) {
      const head = body.slice(0, body.indexOf('\n')).slice('diff --git '.length);
      const half = (head.length - 1) / 2;
      const left = head.slice(0, half);
      const right = head.slice(half + 1);
      const pa = side(left, 'a/');
      const pb = side(right, 'b/');
      if (pa === pb) { a = pa; b = pb; }
    }
    const to = b ?? a ?? null;
    return { path: to, from: a && b && a !== b ? a : null, added, removed, text: body };
  });
}

// Many objects in one git process: `<rev>:<path>` per line in, the blob id of each out.
// A path carrying a newline cannot travel on that protocol, and is left unanswered.
function blobsAt(repo, rev, paths) {
  const out = new Map();
  const wanted = [...new Set(paths)].filter((p) => relOk(p));
  const plain = wanted.filter(batchable);
  if (plain.length) {
    const r = repo.git(['cat-file', '--batch-check=%(objectname) %(objecttype)'], `${plain.map((p) => `${rev}:${p}`).join('\n')}\n`);
    const lines = r.out.split('\n');
    plain.forEach((p, i) => {
      // An answer is `<oid> <type>` exactly; a missing one repeats its question, whose
      // path may hold any word — `blob` among them.
      const m = /^([0-9a-f]{40,64}) blob$/.exec(lines[i] || '');
      if (m) out.set(p, m[1]);
    });
  }
  for (const p of wanted.filter((x) => !batchable(x))) {
    const r = repo.git(['rev-parse', '--verify', '-q', `${rev}:${p}`]);
    const oid = r.out.trim();
    if (r.ok && repo.git(['cat-file', '-t', oid]).out.trim() === 'blob') out.set(p, oid);
  }
  return out;
}

// The angle catalog ships with the plugin and is read on every plan and brief; a
// malformed one is a broken plugin, said as such rather than planned around.
function catalog() {
  const file = path.join(PLUGIN, 'data', 'review-angles.json');
  let c;
  try { c = readJson(file); } catch (e) { cannot(`the angle catalog ${file} cannot be read: ${e.message}`); }
  const bad = validate(load, 'review-angles.json', null, c).map((e) => `${e.at || '/'} ${e.message}`);
  if (!bad.length) {
    // What the schema cannot say: a task's id is a task id, every task a rung names exists,
    // and a note speaks for a source a round can be opened with.
    for (const id of Object.keys(c.tasks)) if (!TASK_ID.test(id)) bad.push(`task id '${id}'`);
    for (const src of Object.keys(c.source_notes ?? {})) if (!SOURCES.includes(src)) bad.push(`source_notes: no source '${src}'`);
    for (const [name, r] of Object.entries(c.rungs)) {
      for (const id of r.tasks) if (!Object.hasOwn(c.tasks, id)) bad.push(`${name}: no task '${id}'`);
      // A rung runs one Codex pass at most, and says how: its level, its limit, its watchdog.
      const passes = r.tasks.filter((id) => c.tasks[id]?.kind === 'codex');
      if (passes.length > 1) bad.push(`${name}: more than one codex task`);
      if (passes.length && !r.codex) bad.push(`${name}: a codex task and no codex settings`);
      // Every source a round can be opened for reviews on every rung.
      for (const src of SOURCES) if (!r.tasks.some((id) => c.tasks[id]?.source === src)) bad.push(`${name}: no task for source '${src}'`);
    }
  }
  if (bad.length) cannot(`the angle catalog ${file} is malformed: ${bad.join('; ')}`);
  return c;
}
// An angle in the catalog's words, ended by its source's own notes — for a finder's brief
// and for the Codex pass alike.
const angleOf = (c, id) => [c.tasks[id].text, c.source_notes?.[c.tasks[id].source]].filter(Boolean).join(' ');
// The sources whose one task is the Codex pass: in a round, only the pass hands in for them.
const passSources = () => new Set(Object.values(catalog().tasks).filter((t) => t.kind === 'codex').map((t) => t.source));

const planFile = (round) => path.join(round.dir, 'plan.json');
// A plan an earlier version wrote — a sweep beside its tasks, or an angle the catalog no longer
// keeps — names work no conductor of this one runs: such a round is opened again, never resumed.
const planOf = (round) => {
  if (!existsSync(planFile(round))) return null;
  const p = readJson(planFile(round));
  const { tasks } = catalog();
  if (p.sweep !== undefined || p.tasks.some((t) => !Object.hasOwn(tasks, t.task))) {
    cannot(`round ${round.id} was planned by an earlier version of this plugin — open a new round`);
  }
  return p;
};
const plannedTasks = (plan) => (plan ? plan.tasks : []);

// When a task began: its first brief, or the Codex pass taking its lock — a brief read again
// later is the same task still running. Kept apart from `sources/`, where every file but a
// status is read as a submission. A stamp that cannot be written costs the round its time,
// never the task its brief.
function stampStart(round, task) {
  try {
    mkdirSync(path.join(round.dir, 'started'), { recursive: true, mode: 0o700 });
    claimJson(path.join(round.dir, 'started', `${task}.json`), { task, at: new Date().toISOString() });
  } catch { /* the time goes unknown; the task goes on */ }
}
// Every queue call with what it queued and when. A queue written before calls were kept holds
// its groups as one call, begun at a time unknown: its `started_at` was only its last call's.
const callsOf = (q) => q?.calls ?? (q?.queue?.length ? [{ at: null, units: q.queue }] : []);
const startedOf = (dir, task) => {
  try { return readJson(path.join(dir, 'started', `${task}.json`)).at ?? null; } catch { return null; }
};
// Grouping and the result each close the round to every later hand-in, so either taken while
// a task still runs — a caller polling `result` beside the conductor — turns its answer away.
// A task of the plan is done once it has a status: handed in, or its loss recorded.
function stillRunning(round, what) {
  const running = plannedTasks(planOf(round)).map((t) => t.task)
    .filter((t) => !existsSync(path.join(round.dir, 'sources', `${t}.status.json`)));
  if (running.length) {
    cannot(`round ${round.id} has task(s) still running (${running.join(', ')}) — ${what} now would close the round to their answers; \`wait --for tasks\` until they answer, and record one that will not with \`status --state unavailable\``);
  }
}

// Which tree a side names. In a round, `head` is the working tree the diff was taken
// from and `base` the merge base; in a pass there is one tree, the one the caller named.
function treeOf(req, side) {
  if (req.mode === 'round') return side === 'base' ? { ref: req.base.merge_base } : { worktree: true };
  if (side === 'base') return { none: 'a pass reads one tree, and a base-side coordinate has no tree in it' };
  return req.tree.kind === 'ref' ? { ref: req.tree.sha } : { worktree: true };
}

// A file as one side holds it — as text, or with `bytes` as the bytes stored; with
// `untracked`, a round's working tree answers for a file nobody added as well.
function readAt(repo, req, file, side, bytes = false, { untracked = false } = {}) {
  if (!relOk(file)) return { missing: `'${file}' is not a path relative to the repository root` };
  const tree = treeOf(req, side);
  if (tree.none) return { missing: tree.none };
  // `cat-file blob`, never `show`: a path in a tree can name a directory, and `show`
  // would print its listing as though it were the file's lines.
  if (tree.ref) {
    const r = repo.git(['cat-file', 'blob', `${tree.ref}:${file}`], undefined, bytes);
    return r.ok ? { text: r.out } : { missing: `${file} is not a file in ${tree.ref.slice(0, 7)}` };
  }
  const abs = path.join(repo.top, file);
  // A symlink is one line of link text to git, and the file it points at is another file
  // with lines of its own: an anchor read through it would be counted against those.
  let link = null;
  try { link = lstatSync(abs).isSymbolicLink(); } catch { link = null; }
  const resolved = link ? real(path.dirname(abs)) : real(abs);
  if (!resolved || !inside(resolved, repo.top)) return { missing: `${file} is not in the working tree` };
  if (!link && !statSync(resolved).isFile()) return { missing: `${file} is not a file` };
  // A round reviews tracked files: an untracked or ignored one is outside every diff.
  if (req.mode === 'round' && !untracked && repo.git(['--literal-pathspecs', 'ls-files', '-z', '--', file]).out === '') {
    return { missing: `${file} is not tracked — a round reviews tracked files only` };
  }
  if (link) return { text: readlinkSync(abs, { encoding: bytes ? 'buffer' : 'utf8' }) };
  return { text: readFileSync(resolved, bytes ? null : 'utf8') };
}

// One process per call answers each (side, path) once: a file several verdicts read is
// hashed, read and looked up once, not once per verdict.
const perFile = (fn) => {
  const kept = new Map();
  return (repo, req, file, side) => {
    const key = `${side}\0${file}`;
    if (!kept.has(key)) kept.set(key, fn(repo, req, file, side));
    return kept.get(key);
  };
};
const blobAt = perFile((repo, req, file, side) => blobOf(repo, req, file, side));
function blobOf(repo, req, file, side) {
  if (!relOk(file)) return null;
  const tree = treeOf(req, side);
  if (tree.none) return null;
  if (tree.ref) return blobsAt(repo, tree.ref, [file]).get(file) ?? null;
  const abs = path.join(repo.top, file);
  // What git keeps for a symlink is the link's own text, and it keeps it for one that
  // dangles or points outside as readily — so the link is read before anything resolves
  // it, and it is the directory holding it that has to be inside the repository.
  let link = null;
  try { link = lstatSync(abs).isSymbolicLink(); } catch { link = null; }
  if (link) {
    const parent = real(path.dirname(abs));
    if (!parent || !inside(parent, repo.top)) return null;
    const r = repo.git(['hash-object', '--stdin'], readlinkSync(abs));
    return r.ok ? r.out.trim() : null;
  }
  const resolved = real(abs);
  if (!resolved || !inside(resolved, repo.top)) return null;
  const r = repo.git(['hash-object', '--', file]);
  return r.ok ? r.out.trim() : null;
}

// Text as a reader has it: line ends as `\n`, since a reader shown a CRLF file sees none of
// the CRs. Nothing else is folded — a space inside a string literal is the code's own.
const lf = (s) => s.replace(/\r\n/g, '\n');

// A file's text on one side, as a reader is shown it: UTF-16 where a BOM says so, else UTF-8
// with any BOM kept — sed prints it — and, for bytes that are not all UTF-8, both the UTF-8
// a reader sees with replacement characters and Latin-1. A link is its own text: its
// target is another file, cited under its own path.
const seenAt = perFile((repo, req, file, side) => {
  if (sizeAt(repo, req, file, side) > READ_CAP) return null;
  const r = readAt(repo, req, file, side, true, { untracked: true });
  if (r.missing) return [];
  const b = r.text;
  if (b[0] === 0xff && b[1] === 0xfe) return [lf(new TextDecoder('utf-16le').decode(b))];
  if (b[0] === 0xfe && b[1] === 0xff) return [lf(new TextDecoder('utf-16be').decode(b))];
  try { return [lf(new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(b))]; } catch {
    return [lf(new TextDecoder('utf-8', { ignoreBOM: true }).decode(b)), lf(b.toString('latin1'))];
  }
});

// A file's size on one side, read without reading the file; 0 where it cannot be said.
function sizeAt(repo, req, file, side) {
  const tree = treeOf(req, side);
  if (tree.ref) return Number(repo.git(['cat-file', '-s', `${tree.ref}:${file}`]).out.trim()) || 0;
  try { return lstatSync(path.join(repo.top, file)).size; } catch { return 0; }
}

// Where a link on the working tree points inside the repository, as a path from its root.
function linkTarget(repo, req, file, side) {
  if (!treeOf(req, side).worktree) return null;
  const abs = path.join(repo.top, file);
  try {
    if (!lstatSync(abs).isSymbolicLink()) return null;
    const target = real(abs);
    return target && inside(target, repo.top) ? path.relative(real(repo.top), target).split(path.sep).join('/') : null;
  } catch { return null; }
}

// Whether an entry's quote stands where it says — whole, within the lines the entry names:
// null where it does, else the field and what to say. An empty quote cites an empty file.
function misquoted(repo, req, e) {
  const seen = seenAt(repo, req, e.path, e.side);
  if (!seen) return { field: 'path', message: `${e.path} is over ${READ_CAP / 1024 / 1024} MB — too large to check a quote in; cite the file that holds what you read` };
  const q = lf(e.quote);
  if (q === '') return seen.includes('') ? null : { field: 'quote', message: `an empty quote cites an empty file, and ${e.path} is not one` };
  const [from, to = from] = e.lines.split('-').map(Number);
  const span = q.replace(/\n$/, '').split('\n').length - 1;
  const at = [];
  for (const t of seen) {
    let line = 1;
    let k = 0;
    for (let i = t.indexOf(q); i !== -1; i = t.indexOf(q, i + 1)) {
      for (; k < i; k += 1) if (t.charCodeAt(k) === 10) line += 1;
      if (line >= from && line + span <= to) return null;
      if (at.length < 5) at.push(span ? `${line}-${line + span}` : `${line}`);
    }
  }
  if (at.length) return { field: 'lines', message: `the quote stands at ${at.join(', ')} in ${e.path}, not ${e.lines} — name the lines it stands at` };
  const target = linkTarget(repo, req, e.path, e.side);
  if (target) return { field: 'path', message: `${e.path} is a link to ${target} — cite ${target}, whose text the quote is` };
  return { field: 'quote', message: `the quote is not in ${e.path} on the ${e.side} side — copy it as sed -n prints the file, stopping short of a secret rather than masking it; a backslash is written twice in JSON` };
}

// Whether a side has anything at a path, by its exact name: `absent` only where it plainly
// has nothing — the path written canonically, every name on the way matched byte for byte
// (a disk that ignores case finds `Config.js` as `config.js`), and nowhere outside the
// repository; a file on the way is a place with nothing under it. A directory or a
// submodule is something; a side the store cannot read says nothing (`unknown`).
const presence = perFile((repo, req, file, side) => {
  if (!relOk(file) || path.posix.normalize(file) !== file || file.endsWith('/')) return 'unknown';
  const tree = treeOf(req, side);
  if (tree.none) return 'unknown';
  if (tree.ref) {
    if (!repo.git(['cat-file', '-e', tree.ref]).ok) return 'unknown';
    return repo.git(['cat-file', '-e', `${tree.ref}:${file}`]).ok ? 'present' : 'absent';
  }
  const names = file.split('/');
  let dir = repo.top;
  for (const name of names.slice(0, -1)) {
    let listed;
    try { listed = readdirSync(dir); } catch { return 'unknown'; }
    if (!listed.includes(name)) return 'absent';
    dir = real(path.join(dir, name));
    if (!dir || !inside(dir, repo.top)) return 'unknown';
    try { if (!statSync(dir).isDirectory()) return 'absent'; } catch { return 'unknown'; }
  }
  try { return readdirSync(dir).includes(names.at(-1)) ? 'present' : 'absent'; } catch { return 'unknown'; }
});

// What is wrong with one evidence entry on the tree the store reads — null where nothing
// is: a file found absent absent still, a file read there by its exact name, its quote
// standing where it says. `verdict` refuses on it and `queue` lets a verdict stand by it.
function entryFault(repo, req, e) {
  const there = presence(repo, req, e.path, e.side);
  const where = `the ${e.side} side of this ${req.mode}`;
  if (there === 'unknown') return { field: 'path', message: `${e.path} names no place on ${where} — write it as a path from the repository root` };
  if (e.absent) return there === 'absent' ? null : { field: 'absent', message: `${e.path} is on ${where} — quote what it says instead` };
  if (there === 'absent' || !blobAt(repo, req, e.path, e.side)) return { field: 'path', message: `${e.path} is not a file on ${where} — quote what you actually read` };
  return misquoted(repo, req, e);
}
// The claim's own coordinate is what a verdict answers, read rather than found absent.
const readsOwn = (evidence, u) => evidence.some((e) => e.path === u.file && e.side === u.side && !e.absent);

const sourceFiles = (dir) => (existsSync(path.join(dir, 'sources'))
  ? readdirSync(path.join(dir, 'sources')).filter((f) => f.endsWith('.json') && !f.endsWith('.status.json')).sort()
  : []);
const statusOf = (dir, task) => {
  const f = path.join(dir, 'sources', `${task}.status.json`);
  return existsSync(f) ? readJson(f) : null;
};
// Every task's status, the ones `status` recorded for a task that never handed in among them.
const statuses = (dir) => (existsSync(path.join(dir, 'sources'))
  ? readdirSync(path.join(dir, 'sources')).filter((f) => f.endsWith('.status.json')).sort()
    .map((f) => readJson(path.join(dir, 'sources', f)))
  : []);
const verdictOf = (dir, unit) => {
  const f = path.join(dir, 'verdicts', `${unit}.json`);
  return existsSync(f) ? readJson(f) : null;
};

// ---------------------------------------------------------------------------------- init
function init() {
  const mode = opts['--mode'];
  if (mode !== 'round' && mode !== 'pass') die("--mode must be 'round' or 'pass'");
  if (mode === 'round' && !opts['--base']) die('--mode round needs --base, the ref the change is measured from');
  if (mode === 'round' && opts['--tree']) die('--tree belongs to --mode pass; a round reads the working tree');
  if (mode === 'pass' && (opts['--base'] || opts['--rung'] || opts['--sources'])) {
    die('--base, --rung and --sources belong to --mode round');
  }
  if (opts['--base'] && !revOk(opts['--base'])) die(`--base '${opts['--base']}' reads as an option, or carries a control character`);
  const rung = mode === 'round' ? (opts['--rung'] || 'medium') : null;
  if (rung && rung !== 'medium' && rung !== 'high') die("--rung must be 'medium' or 'high'");
  const sources = mode === 'round' ? (opts['--sources'] || '').split(',').filter(Boolean) : [];
  for (const s of sources) if (!SOURCES.includes(s)) die(`--sources: '${s}' is not one of ${SOURCES.join(', ')}`);
  const codexModel = opts['--codex-model'];
  const codexEffort = opts['--codex-effort'];
  const passes = passSources();
  if ((codexModel !== undefined || codexEffort !== undefined) && !sources.some((x) => passes.has(x))) {
    die('--codex-model and --codex-effort belong to a round with codex among its --sources');
  }
  if (codexModel !== undefined && !MODEL_ID.test(codexModel)) die(`--codex-model '${codexModel}' is not a model name`);
  if (codexEffort !== undefined && !/^[a-z]{1,20}$/.test(codexEffort)) die(`--codex-effort '${codexEffort}' is not a level`);
  // Directories outside the tree the Codex pass may read — an SDK, a toolchain's headers —
  // each one named, never a root a search must not start from.
  const readDirs = [];
  for (const d of opts['--read-dir'] ?? []) {
    if (!path.isAbsolute(d)) die(`--read-dir '${d}' is not an absolute path`);
    const r = real(d);
    if (!r || !statSync(r).isDirectory()) die(`--read-dir '${d}' is not a directory`);
    if (tooWide(r)) die(`--read-dir '${d}' would open ${r} whole — name the directory the review needs, never ${FORBIDDEN_SAID}`);
    if (!readDirs.includes(r)) readDirs.push(r);
  }
  if (readDirs.length > MAX_READ_DIRS) die(`--read-dir is given at most ${MAX_READ_DIRS} times`);
  if (readDirs.length && !sources.some((x) => passes.has(x))) die('--read-dir belongs to a round with codex among its --sources');
  const language = opts['--language'] || 'en';
  if (!/^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$/.test(language)) die(`--language '${language}' is not a language tag`);
  const narrow = opts['--narrow'] ?? null;
  if (narrow !== null && [...narrow].length > 500) die('--narrow is prose of a sentence or two, not a document');
  const treeArg = mode === 'pass' ? (opts['--tree'] || 'worktree') : null;
  if (treeArg && treeArg !== 'worktree' && !revOk(treeArg)) die(`--tree '${treeArg}' reads as an option, or carries a control character`);

  const repo = repository();
  // The directories nothing of a round may live in: the checkout and its git directories.
  const common = repo.git(['rev-parse', '--path-format=absolute', '--git-common-dir']);
  const own = repo.git(['rev-parse', '--absolute-git-dir']);
  if (!common.ok || !own.ok) cannot(`the git directories of ${repo.top} could not be resolved`);
  const guarded = [repo.top, real(common.out.trim()), real(own.out.trim())].filter(Boolean);
  const root = roundsRoot();
  if (!root) cannot('the temp directory does not resolve to a directory');
  for (const g of guarded) {
    if (inside(root, g)) cannot(`TMPDIR is inside the repository under review (${g}) — a round kept there becomes part of the change it reviews`);
  }
  try {
    mkdirSync(root, { mode: 0o700 });
  } catch (e) {
    if (e.code !== 'EEXIST') cannot(`the rounds directory ${root} could not be created: ${e.code || e.message}`);
  }
  checkRoot(root);
  // A round's store holds a whole change and what was said of it; a week after it opened,
  // nothing reads it again, and it goes.
  for (const e of readdirSync(root, { withFileTypes: true })) {
    if (!e.isDirectory() || !ROUND_ID.test(e.name)) continue;
    let opened = null;
    try { opened = statSync(path.join(root, e.name, 'request.json')).mtimeMs; } catch { opened = null; }
    // A round that will not go stays: pruning never stops the next one from opening.
    if (opened !== null && Date.now() - opened > ROUND_DAYS * 86_400_000) {
      try { rmSync(path.join(root, e.name), { recursive: true, force: true }); } catch { /* left for a later init */ }
    }
  }
  const head = repo.git(['rev-parse', '--verify', '-q', 'HEAD^{commit}']);
  if (!head.ok) cannot('HEAD does not name a commit');
  const headSha = head.out.trim();
  // A round counts tracked changes only: an untracked file is outside every diff, and is
  // named below. A pass reads the working tree as it stands, untracked files included.
  const status = repo.git(['status', '--porcelain', `--untracked-files=${mode === 'pass' ? 'normal' : 'no'}`]);
  if (!status.ok) cannot(`git could not read the status of ${repo.top}: ${status.err}`);
  const dirty = status.out.trim() !== '';
  const snapshot = `${headSha.slice(0, 7)}${dirty ? '+wt' : ''}`;
  const id = `r-${randomBytes(4).toString('hex')}`;
  const dir = path.join(root, id);
  const warnings = [];
  const notes = [];
  let request;

  if (mode === 'round') {
    const mb = repo.git(['merge-base', opts['--base'], headSha]);
    if (!mb.ok) {
      cannot(mb.code === 1
        ? `${opts['--base']} shares no history with HEAD — it is not a base for this branch`
        : `${opts['--base']} is not a ref this checkout knows — refresh it or name another base`);
    }
    const mergeBase = mb.out.trim();
    // One listing carries every file's base-side blob; the head side is the working tree,
    // hashed in one more process. Colour, an external diff tool and quoted non-ASCII paths
    // are the user's configuration, and none of them may reach the text a finder reads.
    const listed = repo.git(['diff', '--raw', '-z', '--no-abbrev', mergeBase]);
    const diff = repo.git(['-c', 'core.quotePath=false', 'diff', '--no-color', '--no-ext-diff', '--no-textconv',
      '--submodule=short', '--src-prefix=a/', '--dst-prefix=b/', mergeBase]);
    const untracked = repo.git(['ls-files', '--others', '--exclude-standard', '-z']);
    if (!listed.ok || !diff.ok || !untracked.ok) cannot(`git could not diff ${mergeBase.slice(0, 7)} against the working tree`);
    const tokens = listed.out.split('\0');
    const files = [];
    for (let i = 0; i < tokens.length && tokens[i].startsWith(':');) {
      const [, , srcBlob, , status] = tokens[i].slice(1).split(' ');
      const moved = /^[RC]/.test(status);
      const from = tokens[i + 1];
      const to = moved ? tokens[i + 2] : tokens[i + 1];
      i += moved ? 3 : 2;
      // Numbered once, here: the number is how every reader names a file to this script.
      files.push({
        n: files.length + 1, path: to, from: moved ? from : undefined, status: status[0], blob_base: status[0] === 'A' ? null : srcBlob,
      });
    }
    const heads = new Map();
    const regular = [];
    for (const f of files.filter((x) => x.status !== 'D')) {
      let st = null;
      try { st = lstatSync(path.join(repo.top, f.path)); } catch { st = null; }
      if (st?.isFile() && batchable(f.path)) regular.push(f.path);
      else if (st?.isFile() || st?.isSymbolicLink()) heads.set(f.path, blobAt(repo, { mode: 'round' }, f.path, 'head'));
    }
    const h = regular.length ? repo.git(['hash-object', '--stdin-paths'], `${regular.join('\n')}\n`) : null;
    // One file git could not hash fails the batch; each is then hashed alone, as it was.
    if (h?.ok) h.out.split('\n').slice(0, regular.length).forEach((oid, k) => heads.set(regular[k], oid));
    else for (const f of regular) heads.set(f, blobAt(repo, { mode: 'round' }, f, 'head'));
    const counts = new Map();
    for (const k of diffChunks(diff.out)) {
      const c = counts.get(k.path) || { added: 0, removed: 0 };
      counts.set(k.path, { added: c.added + k.added, removed: c.removed + k.removed });
    }
    for (const f of files) {
      f.blob_head = heads.get(f.path) ?? null;
      f.added = counts.get(f.path)?.added ?? null;
      f.removed = counts.get(f.path)?.removed ?? null;
    }
    const strays = untracked.out.split('\0').filter((t) => t !== '');
    if (strays.length) {
      warnings.push(`coverage-warning: ${strays.length} untracked path(s) are NOT reviewed — a diff does not show them; \`git add -N <path>\` puts one under review`);
    }
    if (mergeBase === headSha && !dirty) {
      warnings.push('coverage-warning: HEAD is at or behind the base and the working tree is clean — there is nothing to review');
    } else if (!files.length) {
      warnings.push('coverage-warning: the change touches no tracked file — there is nothing to review');
    } else if (mergeBase === headSha) {
      notes.push('HEAD is at the base: the change is the uncommitted edits alone');
    }
    mkdirSync(path.join(dir, 'sources'), { recursive: true, mode: 0o700 });
    writeFileSync(path.join(dir, 'change.diff'), diff.out);
    request = {
      version: 1, round: id, mode, created_at: new Date().toISOString(), top: repo.top, session: sessionNow(),
      base: { ref: opts['--base'], merge_base: mergeBase }, head: { sha: headSha, dirty },
      snapshot, rung, sources, language, narrow, files, untracked: strays, warnings, notes,
      ...(codexModel || codexEffort ? { codex: { model: codexModel ?? null, effort: codexEffort ?? null } } : {}),
      ...(readDirs.length ? { read_dirs: readDirs } : {}),
    };
  } else {
    let tree = { kind: 'worktree', ref: null, sha: null };
    let passSnapshot = snapshot;
    if (treeArg !== 'worktree') {
      const r = repo.git(['rev-parse', '--verify', '-q', `${treeArg}^{commit}`]);
      if (!r.ok) cannot(`${treeArg} is not a commit this checkout knows — refresh it or name another tree`);
      tree = { kind: 'ref', ref: treeArg, sha: r.out.trim() };
      passSnapshot = tree.sha.slice(0, 7);
    }
    mkdirSync(path.join(dir, 'sources'), { recursive: true, mode: 0o700 });
    request = {
      version: 1, round: id, mode, created_at: new Date().toISOString(), top: repo.top, session: sessionNow(),
      tree, head: { sha: headSha, dirty }, snapshot: passSnapshot, language, warnings, notes,
    };
  }
  writeJson(path.join(dir, 'request.json'), request);
  answer({
    read: true,
    round: id,
    mode,
    snapshot: request.snapshot,
    scope: mode === 'round' ? `${opts['--base']}, ${request.files.length} files` : `tree ${treeArg}`,
    files: mode === 'round' ? request.files.length : undefined,
    untracked: mode === 'round' ? request.untracked : undefined,
    warnings,
    notes,
  });
}

// ---------------------------------------------------------------------------------- plan
// The round's tasks, from the catalog: the rung's tasks of every source the round was
// opened for. Written once; asked again it answers the same plan, since a conductor that
// lost its context reads it back from here.
function plan() {
  const round = openRound();
  if (round.req.mode !== 'round') die('plan belongs to --mode round — a pass has no finders');
  const depth = opts['--depth'] === true;
  const prior = planOf(round);
  if (prior) {
    if (depth && !prior.depth) {
      refuse([{ at: '', message: `round ${round.id} is already planned for agents — say --depth on the first plan` }]);
    }
    answer({ read: true, round: round.id, ...prior });
  }
  const c = catalog();
  const rung = c.rungs[round.req.rung];
  const wanted = round.req.sources || [];
  if (!wanted.length) cannot(`round ${round.id} names no sources — open it with --sources`);
  const entry = (id) => ({
    task: id, source: c.tasks[id].source, kind: c.tasks[id].kind, category: c.tasks[id].category,
    limit: c.tasks[id].kind === 'codex' ? rung.codex.limit : rung.limit,
  });
  const tasks = rung.tasks.filter((id) => wanted.includes(c.tasks[id].source)).map(entry);
  const p = { rung: round.req.rung, depth, budget: rung.budget, tasks, planned_at: new Date().toISOString() };
  writeJson(planFile(round), p);
  answer({ read: true, round: round.id, ...p });
}

// The rule files a repository writes for itself that can govern the changed paths: the
// CLAUDE.md at its root and in every directory above a changed file, and every file under
// .claude/rules — which paths each of those covers is its own header's to say.
function ruleFiles(repo, files) {
  const found = new Set();
  const within = (rel) => {
    const r = real(path.join(repo.top, rel));
    return r && inside(r, repo.top) ? r : null;
  };
  const keep = (rel) => {
    const r = within(rel);
    if (r && statSync(r).isFile()) found.add(rel);
  };
  // A link is followed where it stays inside the repository; a directory reached twice is
  // walked once.
  const seen = new Set();
  const walk = (rel) => {
    const r = within(rel);
    if (!r || seen.has(r) || !statSync(r).isDirectory()) return;
    seen.add(r);
    for (const name of readdirSync(r)) {
      const child = `${rel}/${name}`;
      const cr = within(child);
      if (!cr) continue;
      if (statSync(cr).isDirectory()) walk(child);
      else if (name.endsWith('.md')) keep(child);
    }
  };
  const dirs = new Set(['.']);
  // The directories a file lands in and, for a move, the ones it left: a rule there may
  // govern removing it as much as one here governs adding it.
  for (const f of files) {
    for (const at of [f.path, f.from].filter(Boolean)) {
      for (let dir = path.posix.dirname(at); dir !== '.' && dir !== '/'; dir = path.posix.dirname(dir)) dirs.add(dir);
    }
  }
  for (const dir of dirs) {
    const at = dir === '.' ? '' : `${dir}/`;
    keep(`${at}CLAUDE.md`);
    keep(`${at}.claude/CLAUDE.md`);
    walk(`${at}.claude/rules`);
  }
  // Tracked ones only, as the round's change is: a rule file nobody added is somebody's
  // own, and is handed to no finder and no engine. Each is asked of git by the path it
  // really has — a directory link walked to it is not in the index — spelled as the disk
  // spells it; the answer is matched in one Unicode form, git's on macOS being composed.
  const spelled = (abs) => { try { return realpathSync.native(abs); } catch { return null; } };
  const top = spelled(repo.top);
  const at = new Map([...found].map((rel) => {
    const r = spelled(path.join(repo.top, rel));
    return [rel, r && top ? path.relative(top, r) : null];
  }));
  const asked = [...new Set([...at.values()].filter(Boolean))];
  if (!asked.length) return [];
  const tracked = repo.git(['--literal-pathspecs', 'ls-files', '-z', '--', ...asked]);
  if (!tracked.ok) throw new Error(`git could not list the tracked rule files: ${tracked.err}`);
  const known = new Set(tracked.out.split('\0').filter(Boolean).map((f) => f.normalize('NFC')));
  return [...found].filter((rel) => known.has(at.get(rel)?.normalize('NFC'))).sort();
}

// --------------------------------------------------------------------------------- brief
// All a finder is handed: its angle in the catalog's words, how many candidates it may
// hand in, the ground the change covers and how to read each side of it, and the one
// command that takes its answer. Never a path into the store: the round's id and the
// script's own subcommands reach all of it.
function brief() {
  const round = openRound();
  const p = planOf(round);
  if (!p) cannot(`round ${round.id} has no plan yet — run plan first`);
  const id = opts['--task'];
  if (!id || !TASK_ID.test(id)) die('--task is required: a task of the plan');
  const t = plannedTasks(p).find((x) => x.task === id);
  if (!t) cannot(`${id} is not a task of round ${round.id}'s plan`);
  if (t.kind === 'codex') die(`${id} is the Codex pass — the codex subcommand runs it; a brief is a finder's`);
  // A brief read once the task handed in starts nothing: its time is already whole.
  if (!existsSync(path.join(round.dir, 'sources', `${id}.json`))) stampStart(round, id);
  const c = catalog();
  const { req } = round;
  answer({
    round: round.id,
    task: id,
    source: t.source,
    language: req.language,
    angle: angleOf(c, id),
    category: t.category,
    limit: t.limit,
    // Where the code is: the agent's own directory may be another checkout altogether.
    checkout: req.top,
    elsewhere: elsewhere(round),
    scope: {
      base: req.base.ref,
      merge_base: req.base.merge_base,
      snapshot: req.snapshot,
      narrow: req.narrow,
      // Numbered: a file is named to the script by its n, so no path is ever typed into a command.
      files: req.files.map((f) => ({
        n: f.n, path: f.path, from: f.from ?? null, status: f.status, added: f.added ?? null, removed: f.removed ?? null,
      })),
    },
    read: {
      diff: 'the subcommand diff — the whole change, or one file of it with --number <n>',
      head: 'the working tree as it stands — the files under checkout, read directly',
      base: 'the subcommand show --number <n> — a file of the change as it was before it',
    },
    inbox: `review-round.mjs inbox --round ${round.id} --task ${id}`,
    submit: `review-round.mjs add --round ${round.id} --source ${t.source} --task ${id} --inbox`,
  });
}

// ---------------------------------------------------------------------------------- diff
// The change as it stood when the round opened, whole or one file of it — read from the
// store rather than from git, so every finder reads the same change however long it takes.
function diff() {
  const round = openRound();
  if (round.req.mode !== 'round') die('diff belongs to --mode round — a pass has no change to show');
  const f = opts['--number'] !== undefined ? nth(round) : null;
  const text = readFileSync(path.join(round.dir, 'change.diff'), 'utf8');
  if (!f) { writeAll(1, text); process.exit(0); }
  // Every chunk of the file, and only its own: one turned into a link, or back, is a deletion
  // and a creation, while a copy made from it is another file.
  const chunks = diffChunks(text).filter((k) => k.path === f.path);
  if (!chunks.length) cannot(`file ${f.n}, ${f.path}, has no chunk in round ${round.id}'s diff`);
  writeAll(1, chunks.map((k) => k.text).join(''));
  process.exit(0);
}

// The file of the round's change the brief numbers n.
function nth(round) {
  const n = opts['--number'];
  if (!/^[1-9][0-9]*$/.test(n ?? '')) die('--number is a file\'s n in the brief: 1 or more');
  const f = round.req.files.find((x) => x.n === Number(n));
  if (!f) cannot(`round ${round.id}'s change has ${round.req.files.length} file(s), and no file ${n}`);
  return f;
}

// ---------------------------------------------------------------------------------- show
// A file as one side of the round holds it, printed byte for byte: the n-th file of the change
// as it was, or a group's coordinate on its own side. Nothing here takes a path, so nothing an
// agent types into a command carries one.
function show() {
  const round = openRound();
  const byUnit = opts['--unit'] !== undefined;
  if (byUnit === (opts['--number'] !== undefined)) die('show takes --number or --unit');
  const print = (at) => {
    if (at.missing) cannot(at.missing);
    writeAll(1, at.text);
    process.exit(0);
  };
  if (byUnit) {
    const u = queued(round, opts['--unit']);
    print(readAt(checkoutOf(round), round.req, u.file, u.side, true));
  }
  if (round.req.mode !== 'round') die('show --number belongs to --mode round — a pass has no change to number');
  const f = nth(round);
  if (!f.blob_base) cannot(`${f.path} has no side before the change: it was added by it, or is not a file`);
  print(readAt(checkoutOf(round), round.req, f.from ?? f.path, 'base', true));
}

// ----------------------------------------------------------------------------------- log
// A file's history, read in the round's checkout: an agent's own directory may be another
// checkout, and git run there answers for it. The n-th file of the change, up to HEAD and
// under its old name too where the change renamed it; or a group's coordinate, up to the
// tree its side is read on. Like `show`, nothing here takes a path.
function log() {
  const byUnit = opts['--unit'] !== undefined;
  if (byUnit === (opts['--number'] !== undefined)) die('log takes --number or --unit');
  const round = openRound();
  let files;
  let rev = 'HEAD';
  if (byUnit) {
    const u = queued(round, opts['--unit']);
    const tree = treeOf(round.req, u.side);
    if (tree.none) cannot(tree.none);
    files = [u.file];
    rev = tree.ref ?? rev;
  } else {
    if (round.req.mode !== 'round') die('log --number belongs to --mode round — a pass has no change to number');
    const f = nth(round);
    files = [...new Set([f.from, f.path].filter(Boolean))];
  }
  // A name is a name, never a pattern: `[1]` or `:(exclude)` in one would pick other files.
  const r = checkoutOf(round).git(['--literal-pathspecs', 'log', '--oneline', rev, '--', ...files]);
  if (!r.ok) cannot(`git could not read the history of ${files.join(', ')}: ${r.err}`);
  writeAll(1, r.out);
  process.exit(0);
}

// -------------------------------------------------------------------------------- status
// What the conductor records of a task whose agent did not answer as it should — never
// handed in, ran out of turns, could not run — and the model it ran on where that was not
// the one its definition names. Only a loss is recorded: a state never better than the
// one the store holds, so a finder that failed cannot be written up as one that covered.
function status() {
  const round = openRound();
  const id = opts['--task'];
  if (!id || !TASK_ID.test(id)) die('--task is required: a task id');
  const state = opts['--state'];
  if (state !== undefined && !['partial', 'unavailable'].includes(state)) die('--state records a loss: partial or unavailable');
  const model = opts['--model'];
  if (model !== undefined && !MODEL_ID.test(model)) die(`--model '${model}' is not a model name`);
  if (state === undefined && model === undefined) die('status records a --state, a --model, or both');
  const note = opts['--note'];
  if (note !== undefined && [...note].length > 500) die('--note is a sentence or two, not a document');
  const planned = plannedTasks(planOf(round)).find((x) => x.task === id);
  // Under the lock a hand-in takes: one adding to the task rewrites this same status.
  const release = TASK_ID.test(id) ? taskLock(round, id) : () => {};
  process.on('exit', release);
  const prior = statusOf(round.dir, id);
  if (!prior && !planned) cannot(`${id} is neither planned nor submitted in round ${round.id}`);
  // A model alone is a fact about an answer: before one, it would record a loss nobody meant.
  if (!prior && state === undefined) cannot(`${id} has not answered yet — record its model once it has`);
  const base = prior || { task: id, source: planned.source, state: 'unavailable', candidates: 0, rejected: 0, notes: [] };
  const next = {
    ...base,
    state: state === undefined ? base.state : (prior ? worse(prior.state, state) : state),
    notes: [...(base.notes || []), ...(note ? [note] : [])],
    // The task ended when it first answered or its loss was first recorded: a later model or
    // note says more about that end, and never moves it.
    at: base.at ?? new Date().toISOString(),
  };
  // The loss itself, apart from the state: a later hand-in recounts the state and never
  // rises above it.
  if (state !== undefined) next.recorded = base.recorded ? worse(base.recorded, state) : state;
  if (model !== undefined) next.model = model;
  writeJson(path.join(round.dir, 'sources', `${id}.status.json`), next);
  answer({ accepted: true, task: id, source: next.source, state: next.state, model: next.model });
}

// ----------------------------------------------------------------------------------- add
function add() {
  const round = openRound();
  const source = opts['--source'];
  if (!source || !SOURCE_ID.test(source)) die('--source is required: lowercase letters, digits, ":" and "-"');
  const task = opts['--task'] || source.replace(/:/g, '-');
  if (!TASK_ID.test(task)) die(`--task '${task}' is not a task id: lowercase letters, digits and "-"`);
  const planned = admits(round, task, source, true);
  // In a round only the Codex pass hands in for Codex: anything else under its source
  // would be read as Codex's review of the change.
  if (round.req.mode === 'round' && passSources().has(source)) {
    refuse([{ at: '', message: `source '${source}' is the Codex pass — it hands in through the codex subcommand, never through add` }], { task });
  }
  const value = submission(round, INBOX.task(task));
  handedIn({ accepted: true, task, source, ...store(round, task, source, value, planned, { append: true }) });
}

// Whether the round still takes an answer from this task, and the plan's entry for it.
function admits(round, task, source, append = false) {
  const p = planOf(round);
  const planned = plannedTasks(p).find((x) => x.task === task);
  if (planned && planned.source !== source) {
    refuse([{ at: '', message: `task '${task}' belongs to source '${planned.source}' in this round's plan, not to '${source}'` }], { task });
  }
  // A source the plan gave tasks hands in under those tasks: another name would escape the
  // limit its rung bought.
  if (!planned && plannedTasks(p).some((x) => x.source === source)) {
    refuse([{ at: '', message: `source '${source}' hands in under its planned tasks (${plannedTasks(p).filter((x) => x.source === source).map((x) => x.task).join(', ')}), not '${task}'` }], { task });
  }
  // Grouping closes collection: a candidate arriving after `units` would sit in no group,
  // and the result reads groups — it would vanish without anybody having dropped it.
  if (existsSync(path.join(round.dir, 'units.json'))) {
    refuse([{ at: '', message: `round ${round.id} is already grouped — this submission came too late to be stored` }], { task });
  }
  // A task whose loss the conductor recorded, and a round whose result is built, are
  // closed: an answer arriving now would sit where no group and no result reads it.
  const recorded = statusOf(round.dir, task);
  if (recorded && !existsSync(path.join(round.dir, 'sources', `${task}.json`))) {
    refuse([{ at: '', message: `task '${task}' was recorded as ${recorded.state} — this submission came too late to be stored` }], { task });
  }
  if (existsSync(path.join(round.dir, 'result.json'))) {
    refuse([{ at: '', message: `round ${round.id} has its result — this submission came too late to be stored` }], { task });
  }
  // One task, one submission — save through `add`, where a later one adds to it: the Codex
  // pass asks this before it is paid for. Added to, it stays one source's.
  const held = path.join(round.dir, 'sources', `${task}.json`);
  if (existsSync(held)) {
    if (!append) refuse([{ at: '', message: `task '${task}' already holds a submission — hand this carrier in under a --task of its own` }], { task });
    let by = null;
    try { by = readJson(held).source; } catch (e) { cannot(`the earlier submission of task '${task}' did not read: ${e.message}`); }
    if (by !== source) refuse([{ at: '', message: `task '${task}' holds a submission of source '${by}' — hand this one in under a --task of its own` }], { task });
  }
  return planned;
}

// A task's answer, checked and kept: the schema, the plan's limit, every anchor against the
// tree the round reads, then the submission and the task's status — both claimed, never
// written over. `extra` rides into the status: the model and level an engine ran at, the runs
// that gave it no answer, the notes it earned on the way in, and each way it says it covered
// less than the change.
// With `extra.append` — `add`'s — a task's later submission adds to its earlier one instead:
// an agent whose first hand-in carried part of what it found, a command refused on the way,
// loses nothing by handing in the rest. A candidate already held, every field the same, is
// not stored twice, and the plan's limit counts every candidate the task handed in.
function store(round, task, source, value, planned, extra = {}, repo = checkoutOf(round)) {
  const errors = validate(load, 'candidates.json', null, value);
  if (errors.length) refuse(errors, { task });
  const file = path.join(round.dir, 'sources', `${task}.json`);
  // Two hand-ins of one task meeting would each add to the same earlier one, and the later
  // write would drop what the other stored.
  const release = extra.append ? taskLock(round, task) : () => {};
  try {
    return storeHeld(round, task, source, value, planned, extra, repo, file);
  } finally { release(); }
}

// One task's hand-ins, one at a time: a lock its holder made, waited on for a few seconds and
// taken over only from a holder whose process is gone.
function taskLock(round, task) {
  const lock = path.join(round.dir, 'sources', `${task}.lock`);
  const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
  const deadline = Date.now() + 10_000;
  for (;;) {
    if (claimJson(lock, { pid: process.pid })) break;
    let held = null;
    try { held = readJson(lock); } catch { held = null; }
    if (held && Number.isInteger(held.pid) && !alive(held.pid)) { rmSync(lock, { force: true }); continue; }
    if (Date.now() > deadline) refuse([{ at: '', message: `task '${task}' is taking another hand-in — hand this one in again` }], { task });
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100);
  }
  return () => { try { if (readJson(lock).pid === process.pid) rmSync(lock, { force: true }); } catch { /* gone */ } };
}

// The notes the store writes from the anchors themselves, recounted on every hand-in.
const MISSED_ALL = 'every anchor this source gave misses the snapshot — it reviewed something other than this change';
const DROPPED = ' candidate(s) anchored outside the snapshot were dropped';
const anchorNote = (n) => n === MISSED_ALL || (n.startsWith('run-warning: ') && n.endsWith(DROPPED));

function storeHeld(round, task, source, value, planned, extra, repo, file) {
  let prior = null;
  if (extra.append && existsSync(file)) {
    try { prior = readJson(file); } catch (e) { cannot(`the earlier submission of task '${task}' did not read: ${e.message}`); }
  }
  // Asked again under the lock: another source's first hand-in may have landed since.
  if (prior && prior.source !== source) {
    refuse([{ at: '', message: `task '${task}' holds a submission of source '${prior.source}' — hand this one in under a --task of its own` }], { task });
  }
  const priorKept = prior?.candidates ?? [];
  const priorRejected = prior?.rejected ?? [];
  // A path written from the checkout's root, or with a `./` in it, is the same file under
  // its plain relative name, whoever wrote it. And a finding a planned task hands in carries
  // no verdict of its own finder's: only a check that never saw its argument stands.
  const named = (c) => {
    const f = path.isAbsolute(c.file) && inside(c.file, repo.top) ? path.relative(repo.top, c.file) : path.posix.normalize(c.file);
    const { verdict, ...rest } = c;
    return { ...(planned ? rest : c), file: relOk(f) ? f : c.file };
  };
  // Every field the submitter wrote, in one order: a candidate handed in again with its
  // severity or its scenario changed is a candidate of its own, never dropped as a repeat.
  const key = (c) => {
    const { id, source: s, unreachable, ...own } = c;
    return JSON.stringify(Object.keys(own).sort().map((k) => [k, own[k]]));
  };
  const seen = new Set(priorKept.map(key));
  const fresh = [];
  value.candidates.map(named).forEach((c, i) => {
    if (extra.append && seen.has(key(c))) return;
    seen.add(key(c));
    fresh.push({ c, i });
  });
  const repeated = value.candidates.length - fresh.length;
  const total = priorKept.length + priorRejected.length + fresh.length;
  if (planned && total > planned.limit) {
    const before = priorKept.length + priorRejected.length;
    refuse([{ at: '/candidates', message: prior
      ? `brings task '${task}' to ${total}, and it takes at most ${planned.limit} — hand in no more than ${Math.max(planned.limit - before, 0)} beyond the ${before} it handed in`
      : `holds ${value.candidates.length}, and task '${task}' takes at most ${planned.limit} — hand in the ${planned.limit} most severe` }], { task });
  }
  const kept = [];
  const rejected = [];
  const unreachable = [];
  for (const { c, i } of fresh) {
    const at = readAt(repo, round.req, c.file, c.side);
    const reason = at.missing
      || (c.line > lineCount(at.text) ? `${c.file} has ${lineCount(at.text)} line(s) on the ${c.side} side, and the anchor is line ${c.line}` : null);
    // A reviewing source's coordinate the snapshot does not carry is a claim about some
    // other tree, and it leaves. A carrier's, and any in a pass, is only one this round
    // cannot read: it stays, marked, neither verified nor refuted here.
    if (reason && reviews(round.req, source)) { rejected.push({ index: i, file: c.file, line: c.line, reason }); continue; }
    const kept1 = { id: `${task}.${priorKept.length + kept.length + 1}`, source, ...c };
    if (reason) { kept1.unreachable = reason; unreachable.push({ id: kept1.id, reason }); }
    kept.push(kept1);
  }
  const allKept = [...priorKept, ...kept];
  const allRejected = [...priorRejected, ...rejected];
  const notes = [...(extra.notes || [])];
  let state = 'covered';
  if (allRejected.length && !allKept.length) {
    state = 'partial';
    notes.push(MISSED_ALL);
  } else if (allRejected.length) {
    notes.push(`run-warning: ${allRejected.length}${DROPPED}`);
  }
  if (extra.less?.length) {
    state = 'partial';
    notes.push(...extra.less);
  }
  if (prior) {
    writeJson(file, { ...prior, candidates: allKept, rejected: allRejected, added_at: [...(prior.added_at || []), new Date().toISOString()] });
    // The state the answers earn, recounted, never above a loss the conductor recorded.
    const had = statusOf(round.dir, task) || { task, source, notes: [] };
    state = had.recorded ? worse(had.recorded, state) : state;
    writeJson(path.join(round.dir, 'sources', `${task}.status.json`), {
      ...had, state, candidates: allKept.length, rejected: allRejected.length,
      notes: [...new Set([...(had.notes || []).filter((n) => !anchorNote(n)), ...notes])],
    });
  } else {
    const claimed = claimJson(file, {
      task, source, submitted_at: new Date().toISOString(), candidates: kept, rejected,
    });
    if (!claimed) {
      refuse([{ at: '', message: `task '${task}' already holds a submission — hand this carrier in under a --task of its own` }], { task });
    }
    // Claimed, not written over: a loss the conductor recorded while this ran stands.
    claimJson(path.join(round.dir, 'sources', `${task}.status.json`), {
      task, source, state, candidates: kept.length, rejected: rejected.length, notes,
      ...(extra.model ? { model: extra.model } : {}), ...(extra.effort ? { effort: extra.effort } : {}),
      ...(extra.unanswered ? { unanswered: extra.unanswered } : {}),
      at: new Date().toISOString(),
    });
  }
  return { stored: kept.length, ...(prior ? { held: allKept.length, repeated } : {}), rejected, unreachable, state, notes };
}

// --------------------------------------------------------------------------------- codex
// Codex as one source of a round. Its model and that model's ladder come from Codex's own
// catalog, never from memory; the level from the rung, unless the round was opened with a
// model or a level of its own. The change travels on stdin with all the pass needs — a
// path to it, the probe showed, lets a low level answer without reading anything — and the
// answer comes back in a strict schema derived from the candidates' own. A watchdog ends the
// process whatever happens, and the task gets a status either way; what Codex hands in meets
// the same checks a finder's does, one candidate at a time. A model that gave no answer, a
// refusal by its provider among the reasons, hands the pass on to the next one the catalog
// lists, the request unchanged; the status names every one of them.
function codexSchema(limit) {
  const cand = load('candidates.json').$defs.candidate;
  const fields = Object.keys(cand.properties).filter((k) => k !== 'verdict');
  // Types and enums only: a string's length is said in the prompt and checked per
  // candidate on the way in, where one that runs long costs that candidate alone.
  const plain = (spec) => (spec.enum ? { type: spec.type, enum: spec.enum } : { type: spec.type });
  return {
    type: 'object',
    additionalProperties: false,
    required: ['candidates', 'read_all', 'unread'],
    properties: {
      candidates: {
        type: 'array',
        maxItems: limit,
        items: {
          type: 'object',
          additionalProperties: false,
          required: fields,
          properties: Object.fromEntries(fields.map((k) => [k, plain(cand.properties[k])])),
        },
      },
      read_all: { type: 'boolean' },
      unread: { type: 'string' },
    },
  };
}

// The pass reads inside a permission profile of Codex's own, set on this call alone: the
// tree, its git directories, this round and the plugin its commands run, the tools those
// commands need and the directories the caller named — every other path is refused by the
// sandbox, whatever the prompt says. Read-only by construction: no entry grants a write.
const PROFILE = 'hcb_dev_review';
const onPath = (tool) => {
  for (const d of (process.env.PATH || '').split(path.delimiter)) {
    if (!path.isAbsolute(d)) continue;
    const f = path.join(d, tool);
    try { accessSync(f, constants.X_OK); if (statSync(f).isFile()) return f; } catch { /* not here */ }
  }
  return null;
};
// A tool runs from its install prefix — the parent of its `bin`, where its libraries sit —
// found both where PATH names it and where a link from there leads: the sandbox checks the
// path a program is started by as well as the file it is. Every directory of the prefix but
// `var`, where a package manager keeps services' data, and `local`, a prefix of its own
// under `/usr` that PATH names apart where a tool lives there; narrowed to the program's own
// directory where the prefix is too wide, and left out where that is too. Each is judged
// where it leads, never by the name a link gives it.
const toolRoots = (bin) => [...new Set([bin, real(bin)].filter(Boolean))].flatMap((at) => {
  const dir = path.dirname(at);
  const prefix = path.basename(dir) === 'bin' ? path.dirname(dir) : null;
  if (prefix && !tooWide(prefix)) {
    try {
      return readdirSync(prefix, { withFileTypes: true })
        .filter((e) => (e.isDirectory() || e.isSymbolicLink()) && e.name !== 'var' && e.name !== 'local')
        .map((e) => real(path.join(prefix, e.name))).filter((p) => p && !tooWide(p));
    } catch { /* unreadable: the program's own directory below */ }
  }
  const own = real(dir);
  return own && !tooWide(own) ? [own] : [];
});
// Lines of a file, unread where it is not there.
const linesOf = (file) => { try { return readFileSync(file, 'utf8').split('\n'); } catch { return []; } };
function confinement(round, repo) {
  const { top } = round.req;
  if (tooWide(top)) return { refused: `the tree ${top} is, or holds, a root no pass may read whole (${FORBIDDEN_SAID})` };
  const roots = [top];
  const gitDirs = repo.git(['rev-parse', '--git-dir', '--git-common-dir']);
  const dirs = gitDirs.ok ? gitDirs.out.split('\n').filter(Boolean).map((l) => path.resolve(top, l)) : [];
  roots.push(...dirs.map(real));
  // Objects a clone borrows from another repository (--shared, --reference) are read there,
  // and that one may borrow in turn — as deep as git follows, five links. Only an object
  // store is opened: a line naming any other directory is not one git could use.
  const store = (p) => { const r = real(p); return r && path.basename(r) === 'objects' ? r : null; };
  // An entry of the variable git C-quotes where it holds the separator.
  const unquote = (v) => (v.startsWith('"') ? v.slice(1, -1).replace(/\\(.)/g, '$1') : v);
  const envStores = (process.env.GIT_ALTERNATE_OBJECT_DIRECTORIES || '').match(/"(?:[^"\\]|\\.)*"|[^:"]+/g) || [];
  const primary = process.env.GIT_OBJECT_DIRECTORY ? [path.resolve(top, process.env.GIT_OBJECT_DIRECTORY)] : [];
  let stores = [...dirs.map((d) => store(path.join(d, 'objects'))), ...primary.map((p) => real(p)), ...envStores.map((v) => unquote(v)).filter((v) => path.isAbsolute(v)).map(store)].filter(Boolean);
  for (let depth = 0; depth < 5 && stores.length; depth += 1) {
    const next = [];
    for (const objects of stores) {
      for (const l of linesOf(path.join(objects, 'info', 'alternates'))) {
        const s2 = l.trim() && !l.startsWith('#') ? store(path.resolve(objects, unquote(l.trim()))) : null;
        if (s2 && !roots.includes(s2)) { roots.push(s2); next.push(s2); }
      }
    }
    stores = next;
  }
  // An index kept outside the git directory is read wherever it was put.
  if (process.env.GIT_INDEX_FILE) roots.push(real(path.resolve(top, process.env.GIT_INDEX_FILE)));
  roots.push(round.dir, real(PLUGIN));
  roots.push(...toolRoots(process.execPath));
  for (const t of ['codex', 'git', 'rg']) { const b = onPath(t); if (b) roots.push(...toolRoots(b)); }
  // git reads its configuration — and whatever that includes — before it answers anything.
  // NUL-separated pairs of origin and name: a path git would quote arrives as it is.
  const origins = repo.git(['config', '--list', '--show-origin', '--name-only', '-z']);
  if (origins.ok) {
    const fields = origins.out.split('\0');
    for (let i = 0; i + 1 < fields.length; i += 2) {
      if (fields[i].startsWith('file:')) roots.push(real(path.resolve(top, fields[i].slice(5))));
    }
  }
  // A file an include names is opened whether or not it sets anything, so it is read by
  // the include, relative to the file that holds it, never only by what it set.
  const includes = repo.git(['config', '--show-origin', '-z', '--get-regexp', '^include(if\\..*)?\\.path$']);
  if (includes.ok) {
    const fields = includes.out.split('\0');
    for (let i = 0; i + 1 < fields.length; i += 2) {
      if (!fields[i].startsWith('file:')) continue;
      const from = path.resolve(top, fields[i].slice(5));
      const value = fields[i + 1].slice(fields[i + 1].indexOf('\n') + 1);
      const named = value.startsWith('~/') ? path.join(homedir(), value.slice(2)) : value;
      if (named) roots.push(real(path.resolve(path.dirname(from), named)));
    }
  }
  for (const key of ['core.excludesFile', 'core.attributesFile']) {
    const v = repo.git(['config', '--path', '--get', key]);
    if (v.ok && v.out.trim()) roots.push(real(path.resolve(top, v.out.trim())));
  }
  roots.push(real(path.join(process.env.XDG_CONFIG_HOME || path.join(homedir(), '.config'), 'git')));
  if (process.platform === 'darwin') {
    // OpenSSL's configuration, which node reads as it starts; the developer tools behind
    // the system's git shim.
    roots.push(real('/System/Library/OpenSSL'));
    if (real(onPath('git') ?? '') === '/usr/bin/git') {
      const dev = spawnSync('xcode-select', ['-p'], { encoding: 'utf8', timeout: 10_000 });
      if (dev.status === 0) roots.push(real(dev.stdout.trim()));
    }
  }
  for (const d of round.req.read_dirs || []) {
    if (tooWide(d)) return { refused: `--read-dir ${d} is, or holds, a root no pass may read whole (${FORBIDDEN_SAID})` };
    roots.push(real(d));
  }
  const kept = [];
  for (const r of [...new Set(roots.filter((r) => r && !tooWide(r)))].sort((a, b) => a.length - b.length)) {
    if (!kept.some((k) => inside(r, k))) kept.push(r);
  }
  // A TOML basic string: JSON's escapes are TOML's, save DEL, which TOML wants escaped.
  const toml = (s) => JSON.stringify(s).replace(/\u007f/g, '\\u007f');
  const table = `{${[':minimal', ...kept].map((p) => `${toml(p)}="read"`).join(', ')}}`;
  // An MCP server's tools run outside the sandbox, so every one Codex would start is switched
  // off for this call, by name: an empty table merges and removes none.
  const servers = spawnSync('codex', ['mcp', 'list', '--json'], {
    cwd: top, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024, timeout: CATALOG_MS, killSignal: 'SIGKILL',
  });
  let listed = [];
  try { listed = JSON.parse(servers.stdout || ''); } catch { listed = []; }
  if (!Array.isArray(listed)) listed = [];
  const key = (n) => (/^[A-Za-z0-9_-]+$/.test(n) ? n : toml(n));
  // A server a Codex plugin declares has no entry in the configuration, and a bare `enabled`
  // would create one with no transport, which Codex refuses whole — so the switch gives it a
  // transport of the type it has: a `command` on a server that has a `url` is refused too. A
  // stdio server keeps its own command; an HTTP one gets an address never dialled, as its own
  // may carry credentials. Every server listed takes the switch, one shown off already too:
  // a layer keyed on the pass's model or level could turn it back on.
  const off = listed.filter((x) => typeof x?.name === 'string').flatMap((x) => {
    const t = x.transport || {};
    const own = t.type === 'stdio' && typeof t.command === 'string' ? `command=${toml(t.command)}`
      : t.type === 'streamable_http' ? 'url="http://127.0.0.1:9/"' : null;
    return ['-c', `mcp_servers.${key(x.name)}.enabled=false`, ...(own ? ['-c', `mcp_servers.${key(x.name)}.${own}`] : [])];
  });
  // The ChatGPT apps connector offers tools no `mcp list` names, run outside the sandbox too.
  // Its switch only where this CLI knows the feature: Codex refuses a `features` key it lacks.
  const features = spawnSync('codex', ['features', 'list'], {
    cwd: top, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024, timeout: CATALOG_MS, killSignal: 'SIGKILL',
  });
  // Unread, whether the connector is on stays unknown: the pass does not run.
  if (features.status !== 0) return { refused: `the codex CLI could not list its features, which say whether the apps connector it would offer can be switched off (${features.error ? features.error.message : `exit ${features.status}`})` };
  const apps = /^apps\s/m.test(features.stdout || '');
  return {
    roots: kept,
    flags: [
      '-c', 'approval_policy="never"', '-c', `default_permissions="${PROFILE}"`,
      '-c', `permissions.${PROFILE}.filesystem=${table}`, '-c', `permissions.${PROFILE}.network.enabled=false`,
      ...off,
      ...(apps ? ['-c', 'features.apps=false'] : []),
    ],
  };
}

// Whether a prompt input still offers the model an MCP tool — the apps connector's among them,
// which no server listing names. Read in two places, closed by default like unconfined():
// - its structure: any object whose `name` starts `mcp__` — a tool or a namespace defined;
// - the text of its developer messages: every `<tools>…</tools>` block, read whole, of header
//   lines ending `tool namespaces:` and `- <name>: <what it does>` entries, where Codex lists
//   the tools it defers. A user message is not read — a repository's AGENTS.md lands there —
//   nor a tool's description, which may show such a block as an example.
// That layout is the Codex CLI's output as 0.179.0 renders it, and it always carries one such
// block; a line or a tag it does not fit — a closing tag no block opened among them —, or no
// block at all, refuses, so a CLI that changes the
// layout stops the pass rather than lets it through. Null where nothing is offered.
function mcpOffered(rendered) {
  const named = new Set();
  const strings = [];
  const walk = (v, own) => {
    if (typeof v === 'string') { if (own) strings.push(v); }
    else if (Array.isArray(v)) v.forEach((x) => walk(x, own));
    else if (v && typeof v === 'object') {
      if (typeof v.name === 'string' && v.name.startsWith('mcp__')) named.add(v.name);
      const mine = own || (v.type === 'message' && v.role === 'developer');
      Object.values(v).forEach((x) => walk(x, mine));
    }
  };
  try { walk(JSON.parse(rendered), false); } catch { return 'it rendered no prompt input to read its tools from'; }
  const text = strings.join('\n');
  const opened = [...text.matchAll(/<tools\b[^>]*>/g)].map((m) => m[0]);
  const blocks = [...text.matchAll(/<tools>([\s\S]*?)<\/tools>/g)];
  const unread = 'it lists the tools it offers in a form this check cannot read whole';
  const closed = (text.match(/<\/tools\s*>/g) || []).length;
  if (!blocks.length || blocks.length !== opened.length || blocks.length !== closed || opened.some((o) => o !== '<tools>')) return unread;
  for (const [, body] of blocks) {
    for (const line of body.split('\n')) {
      if (!line.trim() || /^[^\n-][^\n]*tool namespaces:$/.test(line.trim())) continue;
      const entry = /^- ([A-Za-z0-9_.-]+):(?: |$)/.exec(line);
      if (!entry) return `${unread}: ${line.trim().slice(0, 120)}`;
      if (entry[1].startsWith('mcp__')) named.add(entry[1]);
    }
  }
  return named.size ? `it would offer the model the MCP tool(s) ${[...named].join(', ')}, which run outside the sandbox` : null;
}

// Whether Codex will run the pass inside that profile, asked of Codex itself before any
// model runs: the policy it renders for a session, read from the strings of its prompt
// input, and the MCP servers it would start. Another layer of its configuration may have
// widened the policy, and a CLI too old for profiles renders none — either way the pass does
// not run. Closed by default: every filesystem policy in the input — a repository's own
// AGENTS.md lands there too — must be one this reads whole and finds within the profile, so
// a form it does not know refuses rather than passes. Null where it is confined.
const unxml = (v) => v.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
function unconfined(rendered, roots) {
  const strings = [];
  const walk = (v) => {
    if (typeof v === 'string') strings.push(v);
    else if (v && typeof v === 'object') Object.values(v).forEach(walk);
  };
  try { walk(JSON.parse(rendered)); } catch { return 'it rendered no prompt input to read the policy from'; }
  const text = strings.join('\n');
  const opened = [...text.matchAll(/<file_system\b[^>]*>/g)].map((m) => m[0]);
  const blocks = [...text.matchAll(/<file_system type="restricted">([\s\S]*?)<\/file_system>/g)];
  if (!opened.length) return 'it rendered no filesystem policy';
  const other = opened.find((o) => o !== '<file_system type="restricted">');
  if (other) return `it renders the filesystem policy ${other}`;
  if (blocks.length !== opened.length) return 'it renders a filesystem policy this check cannot read whole';
  const allowed = new Set(roots);
  // Codex adds an entry of its own, a helper under its home's tmp.
  const own = process.env.CODEX_HOME || path.join(homedir(), '.codex');
  const ownTmp = [own, real(own)].filter(Boolean).map((d) => path.join(d, 'tmp'));
  const ENTRY = /<entry((?:\s+[a-z_]+="[^"]*")*)>([\s\S]*?)<\/entry>/g;
  let minimal = false;
  for (const [, body] of blocks) {
    if (body.replace(ENTRY, '').trim()) return `it renders a filesystem policy this check cannot read whole: ${body.replace(ENTRY, '').trim().slice(0, 120)}`;
    for (const [, attrs, inner] of body.matchAll(ENTRY)) {
      const attr = Object.fromEntries([...attrs.matchAll(/([a-z_]+)="([^"]*)"/g)].map((m) => [m[1], m[2]]));
      const special = /^<special>([\s\S]*?)<\/special>$/.exec(inner.trim());
      const at = /^<path>([\s\S]*?)<\/path>$/.exec(inner.trim());
      const what = special ? unxml(special[1]) : at ? unxml(at[1]) : inner.trim().slice(0, 120);
      const extra = Object.keys(attr).find((k) => k !== 'access' && !(k === 'escalatable' && attr[k] === 'false'));
      if (extra) return `it renders an entry for ${what} with ${extra}="${attr[extra]}"`;
      if (!special && !at) return `it renders an entry this check cannot read: ${what}`;
      // A deny narrows whatever it names; only a read is measured against the profile.
      if (attr.access === 'deny' || attr.access === 'none') continue;
      if (attr.access !== 'read') return `it grants ${attr.access ?? 'unnamed access'} on ${what}`;
      if (special && what === ':minimal') { minimal = true; continue; }
      if (special) return `it grants read on ${what}`;
      const r = real(what) ?? what;
      if (!(allowed.has(what) || allowed.has(r) || ownTmp.some((t) => inside(what, t) || inside(r, t)))) return `it grants read on ${what}, which this pass did not ask for`;
    }
  }
  return minimal ? null : 'its filesystem policy lacks the platform paths (:minimal) the profile asked for';
}

function codexPrompt(round, text, limit, rules, inline) {
  const { req } = round;
  const mb = req.base.merge_base;
  const cand = load('candidates.json').$defs.candidate.properties;
  // The diff travels whole where it fits the budget; past it, a file is named for Codex to
  // read from the round itself — the same frozen diff, renames and all — so a change larger
  // than a model's context is still reviewed.
  const shown = [];
  const named = new Set();
  let used = 0;
  const number = new Map(req.files.map((f) => [f.path, f.n]));
  for (const k of diffChunks(readFileSync(path.join(round.dir, 'change.diff'), 'utf8'))) {
    const size = Buffer.byteLength(k.text);
    if (used + size <= inline) { shown.push(k.text); used += size; } else named.add(k.path);
  }
  // The node this runs on, named whole: the sandbox opens its prefix, not whatever node PATH finds.
  const script = `${sq(process.execPath)} ${sq(SCRIPT)}`;
  const dirs = req.read_dirs || [];
  return [
    text,
    '',
    `The change: from ${req.base.ref} (merge base ${mb}) to the working tree as it stands — ${req.files.length} file(s), each with its n: ${req.files.map((f) => `${f.n} ${f.path}`).join(', ')}.`,
    `One file of the change is \`${script} diff --round ${round.id} --number <n>\`, and the code it had before the change \`${script} show --round ${round.id} --number <n>\`; the code as it is now is the working tree.`,
    req.narrow ? `The caller narrowed the review: ${req.narrow}` : null,
    rules.length ? `The repository's own rules for these paths: ${rules.join(', ')}.` : null,
    '',
    `Where to read: the working tree ${req.top} and this round's files through the two commands above${dirs.length ? `; beyond them, the directories the caller named: ${dirs.join(', ')}` : ''}. The sandbox refuses every other path. Never search from ${FORBIDDEN_SAID} — no find, grep -r, rg or ls -R there, whatever you look for. Name a process by its pid alone, never with pkill -f or pgrep -f.`,
    '',
    `Hand in at most ${limit} candidates, the most severe first, as the output schema describes:`,
    `- file: the path from the repository root, at most ${cand.file.maxLength} characters; line: the line the defect is at, counted from 1 — in the file as it is now for side "head", at the merge base for side "base", a line the change removed, under the path it had there;`,
    `- summary: the defect in one sentence, at most ${cand.summary.maxLength} characters; failure_scenario: the input or state and what then goes wrong, or for a cleanup its concrete cost, at most ${cand.failure_scenario.maxLength} characters — both written in the language tagged ${req.language};`,
    '- severity: Critical for security, data loss or corruption, a crash, broken core behaviour; Important for a real logic bug, a wrong result in a plausible case, a leak, a missing error path on a likely path, a broken contract; Minor for anything lighter, cleanup included;',
    `- category: ${cand.category.enum.join(', ')}.`,
    'Where a secret is the defect, name where it sits, never its value: what you write travels on into reports and trackers.',
    'With nothing to report, hand in an empty list.',
    'read_all: true when you read all you needed; false where something was out of reach — a command refused, a file you could not open — and then unread says what, in a sentence. unread is an empty string when read_all is true.',
    '',
    named.size ? `The diff below leaves out ${named.size} file(s) for its size — read each by its n: ${[...named].map((p) => number.get(p)).join(', ')}.` : null,
    shown.length ? 'The diff:' : null,
    shown.length ? shown.join('') : null,
  ].filter((l) => l !== null).join('\n');
}

// What names an ending a refusal: the words of a provider that turned a request down under its
// own rules. It names the ending in the report and decides nothing — a pass with no answer goes
// on to the next model whatever ended it, and one worded otherwise reads as no answer, its
// words quoted. `exec --json` hands on the message alone, with no code (codex-cli 0.179.0,
// exec/src/exec_events.rs).
const REFUSED = [
  /\bflagged (?:for|as) /i, /\breason: content_filter\b/, /\bcontent policy\b/i,
  /\bmisalignment policy violation\b/i, /\binference hook (?:blocked|denied)\b/i,
];
// A line of the log that is an event of the CLI's own, or null.
const eventOf = (line) => { try { const e = JSON.parse(line); return typeof e?.type === 'string' ? e : null; } catch { return null; } };
// The CLI's last word in what a run printed: `message`, the one its turn failed with, or the
// last error it reported where no turn's end followed; `done`, a turn completed; `failed`, it
// did not, or its last word was that error and no work followed. Only a line that is an event of the CLI's own is read — what the pass's commands
// printed travels inside one, as a string — so a repository holding a refusal's text is never
// taken for one. An error in a form this does not know is a word all the same, never the one
// before it; and a reconnection the pass went on working after is behind it.
function lastWord(printed) {
  const said = (v) => (typeof v?.message === 'string' && v.message.trim() ? v.message : `an error with no message: ${JSON.stringify(v)}`);
  let error = null;
  let failed = false;
  let worked = false;
  for (const e of printed.trim().split('\n').map(eventOf).filter(Boolean).reverse()) {
    if (e.type === 'turn.completed') return { done: true, message: null };
    if (e.type === 'turn.failed') return { failed: true, message: said(e.error) };
    if (e.type.startsWith('item.')) worked = true;
    if (e.type === 'error' && error === null && !(worked && said(e).startsWith('Reconnecting... '))) {
      error = said(e);
      failed = !worked;
    }
  }
  return { failed, message: error };
}

// The pass itself, off the event loop's back: a process that outlives its watchdog is asked
// to stop first — a CLI's own wrapper passes that on to the engine behind it — and killed
// only where it still stands.
function runPass(args, { cwd, input, timeout, fd }) {
  return new Promise((resolve) => {
    const child = spawn('codex', args, { cwd, stdio: ['pipe', fd, fd] });
    let timedOut = false;
    let hard = null;
    const soft = setTimeout(() => {
      timedOut = true;
      child.kill('SIGTERM');
      hard = setTimeout(() => child.kill('SIGKILL'), TERM_GRACE_MS);
    }, timeout);
    // `started`: a process there was, whatever became of it — a spawn that failed ran nothing.
    const done = (r) => { clearTimeout(soft); clearTimeout(hard); resolve({ ...r, timedOut, started: child.pid !== undefined }); };
    child.on('error', (error) => done({ error, status: null, signal: null }));
    child.on('close', (status, signal) => done({ status, signal }));
    // A CLI that exits before reading its prompt closes the pipe under the write.
    child.stdin.on('error', () => {});
    child.stdin.end(input);
  });
}

async function codex() {
  const round = openRound();
  if (round.req.mode !== 'round') die('codex belongs to --mode round — a pass has no change to hand it');
  const limitS = opts['--timeout-s'];
  // Zero would be no watchdog at all, and past a day a timer overflows into firing at once.
  if (limitS !== undefined && (!/^[1-9][0-9]*$/.test(limitS) || Number(limitS) > 86_400)) {
    die('--timeout-s must be a whole number of seconds, from 1 to 86400');
  }
  const p = planOf(round);
  const planned = plannedTasks(p).find((x) => x.kind === 'codex');
  if (!planned) cannot(`round ${round.id}'s plan holds no codex task — open the round with codex among its --sources`);
  const { task, source } = planned;
  admits(round, task, source);
  const c = catalog();
  const settings = c.rungs[round.req.rung].codex;
  const asked = round.req.codex || {};
  // The watchdog of the rung, or of the rung whose own level the round was opened with,
  // whichever is longer: a heavier level named on a lighter rung takes its time with it.
  const minutes = Math.max(settings.minutes, ...Object.values(c.rungs)
    .filter((r) => r.codex && r.codex.effort === (asked.effort ?? settings.effort)).map((r) => r.codex.minutes));
  const ms = (limitS !== undefined ? Number(limitS) : minutes * 60) * 1000;
  // One pass per round: a conductor resuming the round finds the pass still running and
  // waits for its task rather than paying for a second. A holder whose process is gone, or
  // whose watchdog would have ended it by now, holds nothing.
  const lock = path.join(round.dir, 'codex.lock');
  const claim = () => claimJson(lock, {
    pid: process.pid, until: new Date(Date.now() + PRE_RUN_CALLS * CATALOG_MS + ms + TERM_GRACE_MS + LOCK_GRACE_MS).toISOString(),
  });
  if (!claim()) {
    let held = null;
    try { held = readJson(lock); } catch { held = null; }
    const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
    const running = { read: true, task, source, running: true, pid: held?.pid };
    if (held && Number.isInteger(held.pid) && held.pid > 0 && Date.parse(held.until) > Date.now() && alive(held.pid)) answer(running);
    rmSync(lock, { force: true });
    if (!claim()) answer(running);
  }
  // Under the lock, the round is asked again: a pass that ended while this waited for it
  // has answered, and a second would be paid for nothing.
  admits(round, task, source);
  // Released by its holder alone: a lock another call took over is that call's.
  process.on('exit', () => {
    try { if (readJson(lock).pid === process.pid) rmSync(lock, { force: true }); } catch { /* gone already */ }
  });
  stampStart(round, task);
  // The model and level of the last run that started, and every run that gave no answer, in
  // order. Whatever ends the pass says both.
  let last = {};
  const unanswered = [];
  let on = null; // the model being run, a run that never started among them
  // A loss the round records, never a crash: the conductor reads the store, not this answer.
  const lose = (reason, ran = last) => {
    const fields = { notes: [reason], ...ran, ...(unanswered.length ? { unanswered } : {}) };
    claimJson(path.join(round.dir, 'sources', `${task}.status.json`), {
      task, source, state: 'unavailable', candidates: 0, rejected: 0, ...fields, at: new Date().toISOString(),
    });
    answer({ read: true, task, source, state: 'unavailable', ...fields });
  };
  // What a call printed, as a note carries it: its last lines, with nothing that ends a line.
  const oneLine = (v) => v.trim().replace(/[\u0000-\u001f\u007f]/g, ' ');
  const tail = (printed, n) => oneLine(printed.trim().split('\n').slice(-n).join(' ')).slice(-600);
  // Words quoted for what they say are kept from their beginning.
  const quote = (v) => { const q = oneLine(v); return q.length > 600 ? `${q.slice(0, 600)}…` : q; };
  // Run in the background, its answer read by nobody: a checkout gone since the round
  // opened is the task's loss in the store, never a refusal its conductor waits out.
  const repo = checkoutAt(round) ?? lose(goneCheckout(round));

  // Whatever stops the pass once it holds the task ends as the task's loss — never as a
  // silence the conductor would wait out its hour on.
  try {
    // Confined, or not run at all: a pass Codex would not hold to its profile is a loss,
    // never a pass run with the whole disk to read.
    const box = confinement(round, repo);
    if (box.refused) lose(`the pass was not run: ${box.refused}`);
    // Asked with the flags of the very run it vouches for — its model and level among them,
    // a configuration layer may key on either — right before that run. What it answers is
    // why the run may not start, or nothing.
    const confirm = (model, effort) => {
      const flags = [...box.flags, '-c', `model=${JSON.stringify(model)}`, '-c', `model_reasoning_effort=${effort}`];
      const ask = (args) => spawnSync('codex', [...args, ...flags], {
        cwd: repo.top, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: CATALOG_MS, killSignal: 'SIGKILL',
      });
      const said = (r) => `${r.error ? r.error.message : `exit ${r.status}`}): ${tail(`${r.stdout || ''}\n${r.stderr || ''}`, 3)}`;
      const pre = ask(['debug', 'prompt-input']);
      if (pre.error?.code === 'ENOENT') lose('the codex CLI is not on PATH');
      let loose = pre.status === 0 ? unconfined(pre.stdout || '', box.roots) : `it could not render its prompt input (${said(pre)}`;
      if (!loose) {
        const mcp = ask(['mcp', 'list', '--json']);
        let listed = null;
        try { listed = JSON.parse(mcp.stdout || ''); } catch { listed = null; }
        if (mcp.status !== 0 || !Array.isArray(listed)) loose = `it could not list the MCP servers it would start (${said(mcp)}`;
        else {
          const on = listed.filter((x) => x?.enabled !== false).map((x) => x?.name);
          if (on.length) loose = `it would start the MCP server(s) ${on.join(', ')}, whose tools run outside the sandbox`;
        }
      }
      if (!loose) loose = mcpOffered(pre.stdout || '');
      return loose ? `the codex CLI did not confirm the pass is confined to the tree — ${loose}; no pass runs unconfined` : null;
    };

    // A caller who named the model and the level has said what to run; the catalog is
    // read for whatever is left to choose, for the model's window where it knows it, and
    // for the models to go on to where one gave no answer.
    let models = null;
    let unreadable = null;
    const readCatalog = () => {
      const cat = spawnSync('codex', ['debug', 'models'], {
        cwd: repo.top, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: CATALOG_MS, killSignal: 'SIGKILL',
      });
      if (cat.error?.code === 'ENOENT') lose('the codex CLI is not on PATH');
      try { models = JSON.parse(cat.stdout || '').models; } catch { models = null; }
      if (!Array.isArray(models)) models = null;
      const why = cat.error ? cat.error.message : `exit ${cat.status}`;
      if (!models) unreadable = `the model catalog is unreadable (${why}): ${tail(`${cat.stdout || ''}\n${cat.stderr || ''}`, 3)}`;
    };
    if (!(asked.model && asked.effort)) {
      readCatalog();
      if (unreadable && !asked.model) lose(unreadable);
    }
    // The models to review with, `priority` ascending from the newest frontier model; a
    // model's ladder; and the level it runs at — the round's, else the rung's, the model's
    // highest where its ladder stops short.
    const listed = () => (models || []).filter((m) => m.visibility === 'list').sort((a, b) => a.priority - b.priority);
    const ladderOf = (entry) => (entry ? (entry.supported_reasoning_levels || []).map((l) => l.effort) : null);
    const levelOn = (ladder) => asked.effort ?? (!ladder || ladder.includes(settings.effort) ? settings.effort : ladder[ladder.length - 1]);
    // What a pass may run on: a model with a ladder, and on it the level the round was opened
    // with. The round's own model comes first where it named one; where none offers the level,
    // the first with a ladder is named in the loss.
    const fit = (m) => ladderOf(m).length && (!asked.effort || ladderOf(m).includes(asked.effort));
    const first = asked.model ?? (listed().find(fit) ?? listed().find((m) => ladderOf(m).length))?.slug;
    if (!first) lose('the codex catalog lists no model to review with');
    const entry = models?.find((m) => m.slug === first) ?? null;
    const ladder = ladderOf(entry);
    if (ladder && !ladder.length) lose(`${first} has no reasoning ladder in the codex catalog`, { model: first, effort: null });
    if (asked.effort && ladder && !ladder.includes(asked.effort)) {
      lose(`${asked.effort}, the level the round was opened with, is not one ${first} offers — it has: ${ladder.join(' ')}`, { model: first, effort: asked.effort });
    }

    const out = path.join(round.dir, 'codex.answer.json');
    const schema = path.join(round.dir, 'codex.schema.json');
    const log = path.join(round.dir, 'codex.log');
    writeJson(schema, codexSchema(planned.limit));
    const rules = ruleFiles(repo, round.req.files);
    // Every run shares one watchdog, counted from the first run's start.
    let deadline = null;
    // One run of the pass on one model, in what the watchdog has left. Inside the profile
    // `confirm` checked — `-s` would replace it with a sandbox that reads the whole disk — with
    // no approval and no rule to let a command out of it; sessionless, on the model and
    // level named here; the rest of the user's own Codex config — its provider, its auth —
    // stands. `-` takes the prompt from stdin, which is
    // also what stops the CLI waiting on a terminal that is not there. What it prints goes
    // to the round's log, never through this process's memory.
    // Answers `stopped`, why the run never started, or how it ended.
    const attempt = async (model, found, effort) => {
      const again = unanswered.length > 0;
      rmSync(out, { force: true });
      // A share of the model's window where the catalog gives one, at four bytes a token.
      const inline = Number.isInteger(found?.context_window) ? found.context_window * 4 * INLINE_SHARE : INLINE_KB * 1024;
      const prompt = codexPrompt(round, angleOf(c, task), planned.limit, rules, inline);
      const refused = confirm(model, effort);
      if (refused) return { stopped: refused };
      // What the watchdog allows is read once the checks are done: a later run's spend from it.
      const now = Date.now();
      deadline ??= now + ms;
      const timeout = deadline - now;
      if (again && timeout < RERUN_MIN_MS) return { stopped: 'the sandbox checks left no time to review in' };
      // Its events rather than its prose: the CLI's own word on how the run ended is then one
      // nothing the pass read or ran can be taken for.
      const args = ['exec', '--json', '--ephemeral', '--ignore-rules', '-C', repo.top, '-m', model, ...box.flags,
        '-c', `model_reasoning_effort=${effort}`, '--output-schema', schema, '-o', out, '-'];
      // The lock holds for this run's own watchdog, counted from now: what ran before it —
      // the catalog, the sandbox's checks — may have eaten into what it was claimed for.
      // A lock another call took over while this one checked is that call's pass: this one
      // stops, as it would have had it found the lock held.
      let held = null;
      try { held = readJson(lock); } catch { held = null; }
      if (held && held.pid !== process.pid) answer({ read: true, task, source, running: true, pid: held.pid });
      writeJson(lock, { pid: process.pid, until: new Date(Date.now() + timeout + TERM_GRACE_MS + LOCK_GRACE_MS).toISOString() });
      // What the pass ran with, beside its log: the profile to read, the call to repeat.
      writeJson(path.join(round.dir, 'codex.argv'), ['codex', ...args]);
      // A later run appends to the log, and is read from where it began.
      const from = again && existsSync(log) ? statSync(log).size : 0;
      const fd = openSync(log, again ? 'a' : 'w');
      let r;
      try {
        r = await runPass(args, { cwd: repo.top, input: prompt, timeout, fd });
      } finally {
        closeSync(fd);
      }
      if (!r.started) return { stopped: `it could not be started: ${r.error?.message}` };
      let left = '';
      try { left = readFileSync(out, 'utf8').trim(); } catch { left = ''; }
      let value = null;
      let parsed = false;
      try { value = JSON.parse(left); parsed = true; } catch { value = null; }
      const whole = Array.isArray(value?.candidates);
      if (!whole) value = null;
      const span = timeout < 120_000 ? `${Math.round(timeout / 1000)} s` : `${Math.round(timeout / 60_000)} min`;
      const how = [r.status === null ? null : `exit ${r.status}`, r.signal ? `signal ${r.signal}` : null, r.error ? r.error.message : null].filter(Boolean).join(', ');
      // The run's own part of the log, its two ends: a long one is not read whole.
      const at = openSync(log, 'r');
      const read = (begin, end) => {
        const buf = Buffer.alloc(Math.max(0, end - begin));
        readSync(at, buf, 0, buf.length, begin);
        return buf.toString('utf8');
      };
      let head;
      let printed;
      let windowed;
      try {
        const size = fstatSync(at).size;
        head = read(from, Math.min(size, from + LOG_END));
        windowed = size - from > LOG_END;
        printed = windowed ? read(size - LOG_END, size) : head;
      } finally {
        closeSync(at);
      }
      const word = lastWord(printed);
      // Whatever stands in the answer's file, a turn that failed gave none, nor did a CLI that
      // ended badly by itself: only the watchdog cuts one short behind an answer.
      if (word.failed || (!r.timedOut && r.status !== 0)) value = null;
      // What it left in the answer's place, where the CLI has no word on it, may be a model's
      // own refusal. Else its last lines that are no event: one may hold what the pass read,
      // which is no reason and stays out of a note. The first may be an event's end, where the
      // window opened inside one.
      const plain = () => tail(printed.split('\n').slice(windowed ? 1 : 0).filter((l) => !l.startsWith('{')).join('\n'), 5);
      const own = word.message !== null ? quote(word.message)
        : parsed && !whole ? `it answered with no list of candidates: ${quote(left)}`
          : left && !whole ? `it answered with no JSON: ${quote(left)}` : null;
      const byRules = word.message !== null && REFUSED.some((x) => x.test(word.message));
      const said = own ?? (plain() || (word.done && !whole ? 'its turn completed with no answer' : 'the CLI did not say why'));
      return {
        value,
        span,
        timedOut: r.timedOut,
        // A CLI that stopped by itself before it opened a session never got to the model. The
        // session's own events say it was open, its first one or, behind much other output, a
        // later one.
        reached: r.signal !== null || `${head}\n${printed}`.split('\n').some((l) => /^(?:thread|turn|item)\./.test(eventOf(l)?.type ?? '')),
        ending: byRules ? 'refused' : r.timedOut ? 'timed out' : 'no answer',
        how,
        said: r.timedOut && !byRules ? `no answer within ${span}${own === null ? '' : `; the CLI had said last: ${own}`}` : said,
      };
    };

    // The pass itself: one model after another, from the first down the catalog's own order,
    // until one answers. What stops it short is what the next model would meet all the same —
    // a CLI that never opened a session, a sandbox not confirmed — or nothing left to go on
    // with: the models, or the time.
    const tried = new Set();
    let next = { slug: first, found: entry };
    let run;
    for (;;) {
      const { slug, found } = next;
      const effort = levelOn(ladderOf(found));
      tried.add(slug);
      on = slug;
      run = await attempt(slug, found, effort);
      if (run.stopped) {
        if (unanswered.length) lose(`the pass was not run on ${slug}: ${run.stopped}`);
        lose(run.stopped, { model: slug, effort });
      }
      last = { model: slug, effort };
      if (run.value) break;
      unanswered.push({ ...last, ending: run.ending, how: run.how, said: run.said });
      if (run.timedOut) lose('the watchdog ended the pass');
      if (!run.reached) lose('the codex CLI stopped before it opened a session, as it would on any model');
      if (tried.size === MAX_RUNS) lose(`none of the ${MAX_RUNS} models a pass may run on gave an answer`);
      // Asked again once the catalog is read, which may take a minute of it.
      const inTime = () => { if (deadline - Date.now() < RERUN_MIN_MS) lose('the watchdog had no time left for another model'); };
      inTime();
      if (!models && !unreadable) { readCatalog(); inTime(); }
      if (unreadable) lose(`no other model to go on to: ${unreadable}`);
      const m = listed().find((x) => !tried.has(x.slug) && fit(x));
      if (!m) lose(`the codex catalog lists no other model to go on to${asked.effort ? ` at ${asked.effort}` : ''}`);
      next = { slug: m.slug, found: m };
    }
    const notes = [];
    if (unanswered.length) notes.push(`run-warning: the review is ${last.model}'s — no answer came from ${unanswered.map((x) => x.model).join(', ')}`);
    const { value } = run;

    // Each candidate meets the candidates' own schema on its own, and carries no verdict:
    // what Codex says of its own finding is never a check that stands. An answer written before
    // the watchdog fired is an answer.
    if (run.timedOut) notes.push(`run-warning: the watchdog ended codex after ${run.span}, once its answer was written`);
    const less = [];
    const fits = [];
    const misfits = [];
    value.candidates.forEach((cand, i) => {
      if (cand && typeof cand === 'object') delete cand.verdict;
      const errs = validate(load, 'candidates.json', '/$defs/candidate', cand);
      if (errs.length) misfits.push(`#${i + 1}${errs[0].at} ${errs[0].message}`);
      else fits.push(cand);
    });
    if (misfits.length) {
      const dropped = `${misfits.length} candidate(s) outside the candidate schema were dropped: ${misfits.slice(0, 3).join('; ')}`;
      if (fits.length) notes.push(`run-warning: ${dropped}`);
      else less.push(`every candidate it gave was unusable — ${dropped}`);
    }
    // The most severe first, then the limit's worth: the order they came in is no promise.
    fits.sort((a, b) => RANK[a.severity] - RANK[b.severity]);
    if (fits.length > planned.limit) {
      notes.push(`run-warning: ${fits.length - planned.limit} candidate(s) past the limit of ${planned.limit} were dropped, the least severe`);
    }
    // Its own word on what it read, as a flag: anything but a true is less than the change.
    // The words beside it go to the note, bounded like any text another process wrote.
    if (value.read_all === false) less.push(`it read less than the change: ${text(value.unread) || 'it said so, and not what'}`);
    else if (value.read_all !== true) less.push('it did not say whether it read all it needed');
    // The round may have moved on while the pass ran — grouped, closed, its loss recorded.
    admits(round, task, source);
    const kept = { candidates: fits.slice(0, planned.limit) };
    const ran = { ...last, ...(unanswered.length ? { unanswered } : {}) };
    answer({ accepted: true, task, source, ...ran, watchdog_s: ms / 1000, ...store(round, task, source, kept, planned, { ...ran, notes, less }, repo) });
  } catch (e) {
    lose(`the pass could not run${unanswered.length ? ` on ${on}` : ''}: ${e.message}`);
  }
}

// --------------------------------------------------------------------------------- merge
function merged(round) {
  const candidates = [];
  const rejected = [];
  const handed = new Map();
  for (const f of sourceFiles(round.dir)) {
    const s = readJson(path.join(round.dir, 'sources', f));
    candidates.push(...s.candidates);
    rejected.push(...s.rejected.map((r) => ({ task: s.task, ...r })));
    handed.set(s.task, s);
  }
  return { candidates, rejected, handed };
}

function merge() {
  const round = openRound();
  const only = opts['--task'];
  if (only !== undefined && !TASK_ID.test(only)) die(`--task '${only}' is not a task id`);
  const { candidates, rejected } = merged(round);
  const of = (x) => only === undefined || x.id?.startsWith(`${only}.`) || x.task === only;
  answer({
    read: true,
    round: round.id,
    grouped: existsSync(path.join(round.dir, 'units.json')),
    queued: existsSync(path.join(round.dir, 'queue.json')),
    candidates: candidates.filter(of),
    rejected: rejected.filter(of),
    tasks: statuses(round.dir).filter(of),
  });
}

// --------------------------------------------------------------------------------- units
// The caller's grouping, held to one rule: every candidate it was handed is in exactly
// one group. A candidate left out of every group would leave the round without anybody
// having decided it should.
function units() {
  const round = openRound();
  // `--append` groups only what arrived after the first grouping — a hand-in that landed
  // while it was made — and numbers the new groups after the old ones, so a queue and
  // verdicts built on those still attach to the claims they checked.
  const append = opts['--append'] === true;
  const uf = path.join(round.dir, 'units.json');
  if (append && !existsSync(uf)) cannot(`round ${round.id} has no groups to add to — run units without --append first`);
  if (!existsSync(uf)) stillRunning(round, 'a grouping');
  const prior = append ? readJson(uf).units : [];
  const taken = new Set(prior.flatMap((u) => u.members));
  const value = submission(round, INBOX.units());
  const candidates = merged(round).candidates.filter((c) => !taken.has(c.id));
  const byId = new Map(candidates.map((c) => [c.id, c]));
  const reachable = candidates.filter((c) => !c.unreachable).map((c) => c.id);
  const errors = [];
  if (!value || typeof value !== 'object' || !Array.isArray(value.units)) {
    refuse([{ at: '/units', message: 'must be an array of {"members": [...], "lead": "..."}' }]);
  }
  const seen = new Map();
  value.units.forEach((u, i) => {
    const at = `/units/${i}`;
    if (!u || typeof u !== 'object' || Array.isArray(u)) { errors.push({ at, message: 'must be an object' }); return; }
    const extra = Object.keys(u).filter((k) => k !== 'members' && k !== 'lead');
    if (extra.length) errors.push({ at, message: `has fields this does not take: ${extra.join(', ')}` });
    if (!Array.isArray(u.members) || !u.members.length) { errors.push({ at: `${at}/members`, message: 'must list at least one candidate id' }); return; }
    for (const m of u.members) {
      if (taken.has(m)) errors.push({ at: `${at}/members`, message: `'${m}' is already grouped by an earlier units call` });
      else if (!byId.has(m)) errors.push({ at: `${at}/members`, message: `'${m}' is not a candidate of this round` });
      else if (byId.get(m).unreachable) errors.push({ at: `${at}/members`, message: `'${m}' is unreachable and stands alone; leave it out` });
      else if (seen.has(m)) errors.push({ at: `${at}/members`, message: `'${m}' is already in unit ${seen.get(m) + 1}` });
      else seen.set(m, i);
    }
    if (!u.members.includes(u.lead)) errors.push({ at: `${at}/lead`, message: 'must be one of the members' });
  });
  for (const id of reachable) if (!seen.has(id)) errors.push({ at: '/units', message: `'${id}' is not in any unit — every candidate belongs to exactly one` });
  if (errors.length) refuse(errors);

  const built = value.units.map((u, i) => {
    const lead = byId.get(u.lead);
    const members = u.members.map((m) => byId.get(m));
    // Only the lead's own verdict can stand for the group: the group is checked by the
    // lead's claim, and another member's verdict answered a different one.
    const carried = lead.verdict ? [lead.verdict] : [];
    return {
      unit: `U${prior.length + i + 1}`, lead: lead.id, members: u.members,
      file: lead.file, line: lead.line, side: lead.side,
      summary: lead.summary, failure_scenario: lead.failure_scenario, category: lead.category,
      // The most severe any member was rated: two reviewers seeing one defect at two
      // weights have not settled on the lighter one.
      severity: members.map((m) => m.severity).sort((a, b) => RANK[a] - RANK[b])[0],
      found_by: [...new Set(members.map((m) => m.source))],
      carried,
    };
  });
  // A candidate no tree here can read stays a row of its own, never folded into a group.
  for (const c of candidates.filter((x) => x.unreachable)) {
    built.push({
      unit: `U${prior.length + built.length + 1}`, lead: c.id, members: [c.id], file: c.file, line: c.line, side: c.side,
      summary: c.summary, failure_scenario: c.failure_scenario, category: c.category, severity: c.severity,
      found_by: [c.source], carried: c.verdict ? [c.verdict] : [], unreachable: c.unreachable,
    });
  }
  writeJson(uf, { units: [...prior, ...built] });
  // A new grouping renumbers the groups, so a queue and verdicts built on the old one
  // would attach to claims they never checked.
  if (!append) {
    rmSync(path.join(round.dir, 'queue.json'), { force: true });
    rmSync(path.join(round.dir, 'verdicts'), { recursive: true, force: true });
  }
  handedIn({
    accepted: true,
    appended: append,
    units: built.map((u) => ({ unit: u.unit, lead: u.lead, members: u.members, severity: u.severity, found_by: u.found_by, unreachable: u.unreachable })),
  });
}

// --------------------------------------------------------------------------------- queue
function queue() {
  const round = openRound();
  const f = path.join(round.dir, 'units.json');
  if (!existsSync(f)) cannot(`round ${round.id} has no units yet — run units first`);
  const qf = path.join(round.dir, 'queue.json');
  // Digits or no flag at all: `Number` reads `Infinity` and `1e3` as numbers, and the
  // sentinel for "no budget" is the flag's absence rather than a word a caller can pass.
  if (opts['--budget'] !== undefined && !/^[0-9]+$/.test(opts['--budget'])) die('--budget must be a whole number');
  // A round's budget is its rung's, from the plan, where the caller names none.
  const p = planOf(round);
  let budget = Infinity;
  if (opts['--budget'] !== undefined) budget = Number(opts['--budget']);
  else if (p) budget = p.budget;
  // A round run without agents checks nothing: its queue only lets carried verdicts stand.
  if (p?.depth) budget = 0;
  const all = readJson(f).units;
  const repo = all.some((u) => u.carried.length) ? checkoutOf(round) : null;
  // A queue starts verification over: a verdict left from an earlier queue answered a
  // check this one has not asked for, and would count as done.
  rmSync(path.join(round.dir, 'verdicts'), { recursive: true, force: true });
  mkdirSync(path.join(round.dir, 'verdicts'), { recursive: true, mode: 0o700 });

  const reused = [];
  const open = [];
  const minor = [];
  const unreachable = [];
  for (const u of all) {
    if (u.unreachable) { unreachable.push(u.unit); continue; }
    // A carried verdict stands while every file it read is byte-for-byte what it read, each
    // quote where it says, and every file it found absent still is — and only where the
    // finding's own file is among what it read, since a verdict that never read it cannot
    // tell that file changed, a fix included. `refuted` never stands: it released work, and a
    // change to anything it read may have put the defect back.
    const stands = (e) => !entryFault(repo, round.req, e) && (e.absent || blobAt(repo, round.req, e.path, e.side) === e.blob);
    const standing = u.carried.find((v) => (v.verdict === 'confirmed' || v.verdict === 'unproven')
      && readsOwn(v.evidence, u) && v.evidence.every(stands));
    if (standing) {
      writeJson(path.join(round.dir, 'verdicts', `${u.unit}.json`), { ...standing, unit: u.unit, reused: true });
      reused.push(u.unit);
    // A round checks what would hold a change back: a Minor goes to the report unchecked, once
    // no carried verdict stood for it. A pass rules every finding it was handed.
    } else if (round.req.mode === 'round' && u.severity === 'Minor') minor.push(u.unit);
    else open.push(u);
  }
  // Of one weight, the round's own findings are checked before a caller's carried ones:
  // the budget is the change's first.
  const carriedOnly = (u) => u.found_by.every((x) => !reviews(round.req, x));
  open.sort((a, b) => RANK[a.severity] - RANK[b.severity] || carriedOnly(a) - carriedOnly(b));
  const critical = open.filter((u) => u.severity === 'Critical');
  let order = open.map((u) => u.unit);
  let cut = [];
  let stop = false;
  let reason = null;
  if (p?.depth) {
    cut = order;
    order = [];
  } else if (critical.length > budget) {
    // Every Critical is checked before a budget applies at all; where they alone do not
    // fit, none of them is ruled unverified — the caller stops and says so.
    stop = true;
    reason = `${critical.length} Critical group(s) do not fit a budget of ${budget}`;
    cut = order;
    order = [];
  } else if (order.length > budget) {
    cut = order.slice(budget);
    order = order.slice(0, budget);
  }
  // When the call began, with what it queued: a wait takes its groups and counts from it,
  // and the result times the checks by it.
  const q = { queue: order, reused, budget_cut: cut, minor, unreachable, calls: [{ at: new Date().toISOString(), units: order }] };
  writeJson(qf, q);
  answer({ read: true, round: round.id, queue: order, reused, budget_cut: cut, minor, unreachable, stop, reason, budget: Number.isFinite(budget) ? budget : null });
}

// ---------------------------------------------------------------------------------- task
// What a verifier is handed, and all it is handed: the claim, where, and what would show
// it. Who found it, how sure they were and how severe they called it stay out — a check
// that reads the argument grades the argument.
function queued(round, unit) {
  if (!unit || !UNIT_ID.test(unit)) die('--unit is required: a group id such as U3');
  const qf = path.join(round.dir, 'queue.json');
  if (!existsSync(qf)) cannot(`round ${round.id} has no queue yet — run queue first`);
  const q = readJson(qf);
  if (!q.queue.includes(unit)) cannot(`${unit} is not queued for verification in round ${round.id}`);
  return readJson(path.join(round.dir, 'units.json')).units.find((u) => u.unit === unit);
}

function task() {
  const round = openRound();
  const u = queued(round, opts['--unit']);
  const tree = treeOf(round.req, u.side);
  const readWith = tree.ref
    ? `the coordinate through the subcommand show, any other file as git show '${tree.ref}:<path>' run in checkout — this ${round.req.mode === 'round' ? 'base-side code is read at the merge base' : 'pass reads that commit'}, not the working tree`
    : 'the working tree as it stands — the files under checkout, read directly';
  answer({
    round: round.id,
    unit: u.unit,
    claim: u.summary,
    coordinate: { file: u.file, line: u.line, side: u.side },
    show: u.failure_scenario,
    category: u.category,
    checkout: round.req.top,
    elsewhere: elsewhere(round),
    read_with: readWith,
    language: round.req.language,
    inbox: `review-round.mjs inbox --round ${round.id} --unit ${u.unit}`,
    submit: `review-round.mjs verdict --round ${round.id} --unit ${u.unit} --inbox`,
  });
}

// ------------------------------------------------------------------------------- verdict
function verdict() {
  const round = openRound();
  const u = queued(round, opts['--unit']);
  const value = submission(round, INBOX.unit(u.unit));
  const errors = validate(load, 'verdict.json', null, value);
  if (errors.length) refuse(errors, { unit: u.unit });
  const repo = checkoutOf(round);
  const evidence = [];
  const missing = [];
  value.evidence.forEach((e, i) => {
    const side = e.side || 'head';
    // A file a verdict rests on not existing is read as surely as one that does, and a
    // later pass lets the verdict stand only while it still does not.
    const fault = entryFault(repo, round.req, { ...e, side });
    if (fault) missing.push({ at: `/evidence/${i}/${fault.field}`, message: fault.message });
    else if (e.absent) evidence.push({ path: e.path, side, absent: true });
    else evidence.push({ path: e.path, side, lines: e.lines, quote: e.quote, blob: blobAt(repo, round.req, e.path, side) });
  });
  if (missing.length) refuse(missing, { unit: u.unit });
  // One that never read the claim's own coordinate says nothing about the claim, and could
  // never stand in a later pass either.
  if (!readsOwn(evidence, u)) {
    refuse([{ at: '/evidence', message: `never reads ${u.file} on the ${u.side} side — the claim's own coordinate goes in the evidence, first` }], { unit: u.unit });
  }
  // The revision a verdict names is the one it read: the commit the round opened on,
  // marked `+wt` where anything it read on the working tree differs from that commit —
  // untracked, edited before the round opened, or edited since.
  let snapshot = round.req.snapshot;
  const onHead = evidence.filter((e) => e.side === 'head');
  if (!onHead.length && round.req.mode === 'round') {
    // Read at the merge base and nowhere else: that commit is the revision it read.
    snapshot = round.req.base.merge_base.slice(0, 7);
  } else if (treeOf(round.req, 'head').worktree) {
    const at = round.req.head.sha;
    const committed = blobsAt(repo, at, onHead.filter((e) => !e.absent).map((e) => e.path));
    // An absence differs from the commit wherever the commit has anything there, a directory
    // included.
    const moved = onHead.some((e) => (e.absent
      ? repo.git(['cat-file', '-e', `${at}:${e.path}`]).ok
      : committed.get(e.path) !== e.blob));
    snapshot = `${at.slice(0, 7)}${moved ? '+wt' : ''}`;
  }
  const stored = { unit: u.unit, verdict: value.verdict, snapshot, evidence };
  if (value.settle) stored.settle = value.settle;
  if (value.refuted_because) stored.refuted_because = value.refuted_because;
  stored.at = new Date().toISOString();
  const check = validate(load, 'verdict.json', '/$defs/stored', stored);
  if (check.length) cannot(`the stored verdict does not fit its own schema: ${JSON.stringify(check)}`);
  writeJson(path.join(round.dir, 'verdicts', `${u.unit}.json`), stored);
  handedIn({ accepted: true, unit: u.unit, verdict: value.verdict });
}

// ---------------------------------------------------------------------------------- wait
// One blocking call instead of a loop in the caller's hands: the caller would otherwise
// poll, and a harness refuses `sleep` chains while a model left to wait on its own
// reaches for exactly those. It answers when nothing is pending or the window is up,
// and "still pending" is an answer, not an error.
function wait() {
  const round = openRound();
  const what = opts['--for'];
  if (what !== 'tasks' && what !== 'verdicts') die("--for must be 'tasks' or 'verdicts'");
  const limit = opts['--timeout-s'] === undefined ? WAIT_CAP_S : Number(opts['--timeout-s']);
  if (!Number.isInteger(limit) || limit < 0 || limit > WAIT_CAP_S) die(`--timeout-s must be a whole number from 0 to ${WAIT_CAP_S}`);
  let expected;
  // How long since what is waited on began — the tasks since the plan, the checks since
  // the queue that asked for them: the ceiling on a wait counts from there, and a model has
  // no clock of its own. A queue that kept no time counts from the plan, or the round.
  const plan = planOf(round);
  let since = plan?.planned_at;
  if (what === 'tasks') {
    expected = (opts['--expect'] || '').split(',').filter(Boolean);
    // The plan's tasks where none are named.
    if (!expected.length) expected = (plan?.tasks || []).map((t) => t.task);
    if (!expected.length) die('--for tasks needs --expect, the tasks launched, or a plan');
    for (const t of expected) if (!TASK_ID.test(t)) die(`--expect: '${t}' is not a task id`);
    // A task a resumed round launched late counts from its own start, not the plan's: the
    // latest start among those still out, so none is given up on before its time.
    const starts = expected.filter((t) => !existsSync(path.join(round.dir, 'sources', `${t}.status.json`)))
      .map((t) => startedOf(round.dir, t)).filter((t) => typeof t === 'string' && Number.isFinite(Date.parse(t)))
      .sort((a, b) => Date.parse(a) - Date.parse(b));
    if (starts.length) since = starts.at(-1);
  } else {
    const qf = path.join(round.dir, 'queue.json');
    if (!existsSync(qf)) cannot(`round ${round.id} has no queue yet — run queue first`);
    // The groups the queue queued.
    const q = readJson(qf);
    expected = (opts['--expect'] || '').split(',').filter(Boolean);
    for (const u of expected) if (!UNIT_ID.test(u)) die(`--expect: '${u}' is not a group id`);
    // `latest` and `started_at` are what a queue written before calls were kept holds.
    if (!expected.length) expected = q.calls?.at(-1)?.units ?? q.latest ?? q.queue;
    since = q.calls?.at(-1)?.at ?? q.started_at ?? since ?? round.req.created_at;
  }
  const started = Date.parse(since ?? '');
  // Presence alone answers: a file lands whole (writeJson renames it into place), so
  // nothing here needs to parse what another process is writing.
  const pending = () => expected.filter((x) => !existsSync(what === 'tasks'
    ? path.join(round.dir, 'sources', `${x}.status.json`)
    : path.join(round.dir, 'verdicts', `${x}.json`)));
  const t0 = Date.now();
  const tick = () => {
    const left = pending();
    const waited = Math.round((Date.now() - t0) / 1000);
    if (!left.length || Date.now() - t0 >= limit * 1000) {
      answer({
        read: true, round: round.id, for: what, complete: left.length === 0, pending: left, waited_s: waited,
        since_start_s: Number.isNaN(started) ? null : Math.round((Date.now() - started) / 1000),
      });
    }
    setTimeout(tick, 1000);
  };
  tick();
}

// ------------------------------------------------------------------------------- answered
// The models that answered each finder, in order, as Claude Code's own record of the round's
// session has them: what an agent was launched on is a request, which a setting or Claude
// Code's own fallback may change, and a model's word on itself is no source. The record's place
// is documented (code.claude.com/docs/en/claude-directory.md), its lines are not: whatever does
// not read as expected leaves a task out, never the result. An agent is a task's where its
// first prompt is the conductor's, `round <id>, task <task>`, and nothing but the model's name
// is taken from its record, of what it said before the task's last hand-in: a model it was moved to
// for its closing line reviewed nothing. `result` keeps the answer in the round with its own, so that one
// built twice answers the same.
const PROMPT_HEAD = 256 * 1024;
const MODELS = 'models.json';
function answeredBy(round, handed) {
  try { return readJson(path.join(round.dir, MODELS)) ?? {}; } catch { /* not read yet */ }
  const found = Object.create(null);
  try {
    const { session } = round.req;
    if (typeof session !== 'string' || !SESSION_ID.test(session)) return found;
    const own = process.env.CLAUDE_CONFIG_DIR || (homedir() && path.join(homedir(), '.claude'));
    if (!own) return found;
    const projects = path.join(own, 'projects');
    // The session's own directories alone are opened, one under each project it ran in; which
    // projects those are is asked by name.
    const files = readdirSync(projects).map((d) => path.join(projects, d, session, 'subagents')).filter((d) => existsSync(d))
      .flatMap((dir) => readdirSync(dir).filter((n) => n.endsWith('.jsonl')).map((n) => path.join(dir, n)));
    const rowOf = (line) => { try { return JSON.parse(line); } catch { return null; } };
    const agents = [];
    for (const file of files) {
      try {
        const fd = openSync(file, 'r');
        let head;
        try {
          const buf = Buffer.alloc(PROMPT_HEAD);
          head = buf.toString('utf8', 0, readSync(fd, buf, 0, buf.length, 0));
        } finally { closeSync(fd); }
        let asked = null;
        for (const line of head.split('\n')) if ((asked = rowOf(line))?.type === 'user') break;
        const content = asked?.message?.content;
        const prompt = (typeof content === 'string' ? content : content?.[0]?.text) ?? '';
        const task = /^round (r-[0-9a-f]{8}), task ([a-z][a-z0-9-]{0,39})$/.exec(prompt.trim());
        const sent = task?.[1] === round.id ? handed.get(task[2]) : null;
        if (!sent) continue;
        const until = Date.parse(sent.added_at?.at(-1) ?? sent.submitted_at);
        const at = Date.parse(asked.timestamp);
        if (at > until) continue;
        const models = statSync(file).size > READ_CAP ? [] : readFileSync(file, 'utf8').split('\n').map(rowOf)
          .filter((x) => x?.type === 'assistant' && Date.parse(x.timestamp) <= until).map((x) => x.message?.model)
          .filter((m) => typeof m === 'string' && MODEL_ID.test(m));
        agents.push({ task: task[2], at, models });
      } catch { /* a record that does not read leaves its task out */ }
    }
    // One launched again is one task still: its agents in the order they began. Where the last
    // of them names no model, or one began at a time unknown, who answered is not known.
    for (const a of agents.sort((x, y) => x.at - y.at)) {
      if (!a.models.length) { delete found[a.task]; continue; }
      for (const m of a.models) if ((found[a.task] ??= []).at(-1) !== m) found[a.task].push(m);
    }
    for (const a of agents) if (Number.isNaN(a.at)) delete found[a.task];
  } catch { /* unread: the rows say so */ }
  return found;
}

// -------------------------------------------------------------------------------- result
function result() {
  const round = openRound();
  const { req } = round;
  const uf = path.join(round.dir, 'units.json');
  const qf = path.join(round.dir, 'queue.json');
  // Asked before the store is read, so a task answering in between finds no result built
  // from what came before it.
  if (!existsSync(path.join(round.dir, 'result.json'))) stillRunning(round, 'a result');
  const { candidates, handed } = merged(round);
  // Candidates nobody grouped would leave an empty result that reads as a clean review.
  if (!existsSync(uf) && candidates.length) cannot(`round ${round.id} holds ${candidates.length} candidate(s) and no groups — run units first`);
  const all = existsSync(uf) ? readJson(uf).units : [];
  // A submission accepted while `units` ran belongs to no group, and the result reads
  // groups: it would leave the round with nobody having dropped it.
  const grouped = new Set(all.flatMap((u) => u.members));
  const ungrouped = candidates.filter((c) => !grouped.has(c.id)).map((c) => c.id);
  if (ungrouped.length) {
    cannot(`round ${round.id} holds candidate(s) no group does (${ungrouped.join(', ')}) — they arrived while units ran; group again`);
  }
  const p = planOf(round);
  const q = existsSync(qf) ? readJson(qf) : null;
  const warnings = [...(req.warnings || [])];

  // Counts come from what each task handed in, states from its status: a loss recorded
  // beside a submission changes how covered the task is, not what it found.
  const answers = statuses(round.dir);
  // How long it ran, read from the store alone, so a result built twice answers the same. A
  // time the store does not hold, or holds unreadably, is null — never a refusal.
  const when = (t) => (typeof t === 'string' && Number.isFinite(Date.parse(t)) ? t : null);
  const toSecs = (ms) => (Number.isFinite(ms) && ms >= 0 ? Math.round(ms / 1000) : null);
  const secs = (from, to) => toSecs(Date.parse(when(to) ?? '') - Date.parse(when(from) ?? ''));
  const byTime = (times) => times.map(when).filter(Boolean).sort((a, b) => Date.parse(a) - Date.parse(b));
  const earliest = (times) => byTime(times)[0] ?? null;
  const latest = (times) => byTime(times).at(-1) ?? null;
  // A task began at its stamp, or with the plan where it handed in and left none; one that did
  // neither never ran. It ended when it handed in — a loss recorded after that rewrites its
  // status, not when it answered — or, where it never did, when its loss was recorded.
  // It ended with its last hand-in, where it handed in more than once.
  const endOf = (s) => (s ? when(handed.get(s.task)?.added_at?.at(-1) ?? handed.get(s.task)?.submitted_at) ?? when(s.at) : null);
  // Every task the plan launched or the store heard from, each read once.
  const ran = [...new Set([...plannedTasks(p).map((t) => t.task), ...answers.map((s) => s.task)])].map((task) => {
    const s = answers.find((x) => x.task === task);
    const start = when(startedOf(round.dir, task)) ?? (handed.has(task) ? when(p?.planned_at) : null);
    return { task, source: s?.source ?? plannedTasks(p).find((t) => t.task === task).source, start, end: endOf(s) };
  }).filter((t) => t.start !== null);
  // From the first start to the last end of the tasks that ran: they run side by side. One
  // that began and never answered leaves the span unknown, not shorter.
  const spanOf = (tasks) => (!tasks.length || tasks.some((t) => t.end === null)
    ? null : secs(earliest(tasks.map((t) => t.start)), latest(tasks.map((t) => t.end))));
  const coverage = [];
  let recorded = {};
  if (req.mode === 'round') {
    const bySource = new Map();
    const rowOf = (source) => {
      if (!bySource.has(source)) bySource.set(source, { source, state: null, tasks: 0, candidates: 0, rejected: 0, notes: [], missing: [], models: [], switched: [], unrecorded: [] });
      return bySource.get(source);
    };
    // The Codex pass states one model and level for its row, and every run before that gave no
    // answer. A finder's model is the one its record says answered last, every model named
    // where more than one did; with no record, the one the conductor launched it again on.
    const passes = new Set(plannedTasks(p).filter((t) => t.kind === 'codex').map((t) => t.task));
    if (!p?.depth && answers.some((s) => !passes.has(s.task) && reviews(req, s.source) && handed.has(s.task))) recorded = answeredBy(round, handed);
    for (const s of answers) {
      // A carrier the caller handed in — its noticed candidates — is no reviewer, and takes
      // no row: its findings are in the result, its coverage is nobody's.
      if (!reviews(req, s.source)) continue;
      const row = rowOf(s.source);
      row.state = row.state === null ? s.state : worse(row.state, s.state);
      row.tasks += 1;
      row.candidates += handed.get(s.task)?.candidates.length ?? 0;
      row.rejected += handed.get(s.task)?.rejected.length ?? 0;
      row.notes.push(...(s.notes || []));
      if (passes.has(s.task)) {
        Object.assign(row, { model: s.model ?? null, effort: s.effort ?? null, unanswered: s.unanswered });
        continue;
      }
      // One that handed nothing in reviewed nothing, whatever it ran on.
      if (!handed.has(s.task)) continue;
      const by = Array.isArray(recorded[s.task]) ? recorded[s.task] : [];
      if (by.length) row.models.push(by.at(-1));
      else if (s.model) row.models.push(`${s.task}: ${s.model}`);
      else row.unrecorded.push(s.task);
      if (by.length > 1) row.switched.push({ task: s.task, models: by });
    }
    // A task the plan launched that never answered, and a source the round was opened
    // for that nothing answered for, are reviewers missing — never rows left out, since
    // silence would read as nothing to report.
    const answered = new Set(answers.map((s) => s.task));
    for (const t of plannedTasks(p)) if (!answered.has(t.task)) rowOf(t.source).missing.push(t.task);
    for (const source of req.sources || []) rowOf(source);
    // A source is as covered as its least covered task; one whose finders the conductor
    // ran itself, with no agents to hand them to, is no better than depth. A codex task is
    // a process, not an agent, and runs the same either way.
    const finders = new Set(plannedTasks(p).filter((t) => t.kind !== 'codex').map((t) => t.source));
    for (const row of bySource.values()) {
      let state = row.state ?? 'unavailable';
      if (!row.tasks && !row.missing.length) row.notes.push('no task of this source submitted anything');
      if (row.missing.length) {
        row.notes.push(`planned task(s) with no answer: ${row.missing.join(', ')}`);
        state = worse(state, 'partial');
      }
      // Without a plan nothing says which tasks a source owed, so what it handed in measures
      // nothing of what it covered.
      if (!p) {
        row.notes.push('the round was never planned — which tasks this source owed is unknown');
        state = worse(state, 'partial');
      }
      if (p?.depth && finders.has(row.source)) state = worse(state, 'depth');
      const line = { source: row.source, state, tasks: row.tasks, candidates: row.candidates, rejected: row.rejected, notes: row.notes };
      const model = row.model ?? (row.models.length ? [...new Set(row.models)].join(', ') : null);
      if (model) line.model = model;
      if (row.effort) line.effort = row.effort;
      if (row.unanswered?.length) line.unanswered = row.unanswered;
      if (row.switched.length) line.switched = row.switched;
      if (row.unrecorded.length) line.unrecorded = row.unrecorded;
      line.time_s = spanOf(ran.filter((t) => t.source === row.source));
      coverage.push(line);
    }
  }

  const findings = [];
  const refuted = [];
  const drifted = new Set();
  // A renamed file's old name is gone from the tree the finders read, as a deleted one is.
  const headBlob = new Map((req.files || []).flatMap((f) => [
    ...(f.status === 'R' ? [[f.from, null]] : []), [f.path, f.blob_head]]));
  const verdicts = new Map(all.map((u) => [u.unit, verdictOf(round.dir, u.unit)]));
  // What each verdict read on the working tree, where the round's drift is judged: the
  // files a fresh check read, the ones a reused verdict read having been judged when it stood.
  const onHead = new Map([...verdicts].map(([unit, v]) => [unit,
    req.mode === 'round' && v && !v.reused ? v.evidence.filter((e) => e.side === 'head') : []]));
  // What the finders read of a file: nothing to judge where it was untracked or ignored at
  // init, never theirs to read; its blob at init where the diff lists it; otherwise the merge
  // base's — a file the diff does not list stood as the merge base has it, or was not there.
  const untracked = new Set(req.untracked || []);
  const elsewhere = [...onHead.values()].flat().filter((e) => !e.absent).map((e) => e.path)
    .filter((f) => !headBlob.has(f) && !untracked.has(f));
  let checkout = null;
  const repo = () => (checkout ??= checkoutOf(round));
  const atBase = elsewhere.length ? blobsAt(repo(), req.base.merge_base, elsewhere) : new Map();
  const openedWith = (file) => {
    if (untracked.has(file)) return undefined;
    if (headBlob.has(file)) return headBlob.get(file);
    if (atBase.has(file)) return atBase.get(file);
    return repo().git(['check-ignore', '-q', '--', file]).ok ? undefined : null;
  };
  // Whether anything stood at a path a verdict found absent: a file the diff kept or brought
  // there or under it, an untracked one, or what the merge base held there that the diff
  // left in place — a directory's files included.
  const heldAtInit = (file) => {
    if (headBlob.has(file)) return headBlob.get(file) !== null;
    const under = `${file}/`;
    if (untracked.has(file) || [...untracked].some((f) => f.startsWith(under))) return true;
    if ((req.files || []).some((f) => f.path.startsWith(under) && f.blob_head !== null)) return true;
    const listed = repo().git(['--literal-pathspecs', 'ls-tree', '-r', '-z', '--name-only', req.base.merge_base, '--', file]);
    return listed.out.split('\0').filter(Boolean).some((f) => !(headBlob.has(f) && headBlob.get(f) === null));
  };
  for (const u of all) {
    const row = {
      unit: u.unit, file: u.file, line: u.line, side: u.side, summary: u.summary,
      failure_scenario: u.failure_scenario, severity: u.severity, category: u.category, found_by: u.found_by,
    };
    const v = verdicts.get(u.unit);
    if (u.unreachable) { findings.push({ ...row, verified: 'not measured', reason: 'unreachable' }); continue; }
    if (!v) {
      // A group the budget cut, or a Minor a round leaves unchecked, is named so in the queue;
      // one queued and never answered is the check's failure.
      let reason = 'none ran';
      if (p?.depth) reason = 'depth';
      else if (q && q.budget_cut.includes(u.unit)) reason = 'budget';
      else if (q && (q.minor || []).includes(u.unit)) reason = 'minor';
      else if (q && q.queue.includes(u.unit)) reason = 'failed';
      findings.push({ ...row, verified: 'not measured', reason });
      continue;
    }
    for (const e of onHead.get(u.unit)) {
      if (e.absent) {
        if (heldAtInit(e.path)) drifted.add(e.path);
        continue;
      }
      const was = openedWith(e.path);
      if (was !== undefined && was !== e.blob) drifted.add(e.path);
    }
    if (v.verdict === 'refuted') {
      refuted.push({ unit: u.unit, file: u.file, line: u.line, summary: u.summary, refuted_because: v.refuted_because, snapshot: v.snapshot });
      continue;
    }
    const f = { ...row, verified: v.verdict, snapshot: v.snapshot, evidence: v.evidence };
    if (v.settle) f.settle = v.settle;
    if (v.reused) f.reused = true;
    findings.push(f);
  }
  if (drifted.size) {
    warnings.push(`coverage-warning: the working tree changed while the round ran (${[...drifted].join(', ')}) — verdicts read a tree the finders did not`);
  }
  findings.sort((a, b) => RANK[a.severity] - RANK[b.severity]);
  // Each queue call's checks ran from the call to the last verdict it asked for, and calls
  // that overlap count once. A verdict let stand from before the round was no check of this
  // one; a group queued and never answered leaves the checks' time unknown, not shorter.
  const checkedAt = (unit) => {
    const v = verdicts.get(unit);
    return v && !v.reused ? when(v.at) : null;
  };
  const calls = callsOf(q).filter((c) => c.units.length);
  const checked = calls.every((c) => c.units.every(checkedAt));
  let checking = null;
  if (calls.length && checked) {
    const spans = calls.map((c) => [Date.parse(c.at), Date.parse(latest(c.units.map(checkedAt)))])
      .sort((a, b) => a[0] - b[0]);
    let [from, to] = spans[0];
    let ms = 0;
    for (const [a, b] of spans.slice(1)) {
      if (a > to) { ms += to - from; [from, to] = [a, b]; } else to = Math.max(to, b);
    }
    ms += to - from;
    checking = toSecs(ms);
  }
  // The round ends at the last thing its store records, not when a result is asked for —
  // unknown where a task it started or a group it queued never answered, since the wait on
  // them left no record.
  const unanswered = ran.some((t) => t.end === null) || !checked;
  const ended = unanswered ? null
    : latest([...answers.map(endOf), ...all.map((u) => checkedAt(u.unit)), ...callsOf(q).map((c) => c.at)]);
  const timing = {
    opened_at: when(req.created_at),
    ended_at: ended,
    wall_s: secs(req.created_at, ended),
    check_s: checking,
  };
  const out = {
    round: round.id, mode: req.mode, snapshot: req.snapshot,
    base: req.mode === 'round' ? req.base.ref : null,
    tree: req.mode === 'pass' ? (req.tree.ref || 'worktree') : null,
    files: req.mode === 'round' ? req.files.length : 0,
    rung: req.rung || null, language: req.language,
    coverage, findings, refuted, warnings, timing,
  };
  const check = validate(load, 'result.json', null, out);
  if (check.length) cannot(`the result does not fit its schema: ${JSON.stringify(check)}`);
  claimJson(path.join(round.dir, MODELS), recorded);
  writeJson(path.join(round.dir, 'result.json'), out);
  answer(out);
}

// Exit 1 says a submission was refused and invites sending it again; a store file that
// cannot be read is not that, so whatever escapes leaves as exit 3 with an answer.
process.on('uncaughtException', (e) => cannot(`${cmd} could not be answered: ${e.message}`));
({ init, plan, brief, diff, show, log, add, inbox, codex, status, merge, units, queue, task, verdict, wait, result })[cmd]();
