// ledger-body.mjs — the shape of a wave ledger's text, read and rewritten without a forge.
//
// A ledger in the current format opens with its marker, carries its format on the next line, and
// is cut into sections each opened by `<!-- wave-section: <name> -->`, the names fixed whatever
// language the text is in (`references/wave-ledger.md`). Everything here is text in, text out:
// which comment holds it, and writing it back, are `ledger.mjs`'s.

export const FORMAT = 2;
// The three kinds of ledger: the two an epic keeps — its own on the umbrella, and one per wave on
// the wave's issue — and the master's record, one per repository on the issue labelled `master`
// (`references/master-record.md`); with the budget each is kept under unless the caller names
// another.
export const SECTIONS = {
  epic: ['header', 'verdicts', 'decisions', 'constraints', 'expectations', 'journal'],
  wave: ['header', 'batches', 'queue', 'expectations', 'answers', 'candidates', 'journal'],
  master: ['header', 'epics', 'orders', 'decisions', 'constraints', 'expectations', 'journal'],
};
export const BUDGETS = { epic: 65536, wave: 131072, master: 65536 };
const KINDS = Object.keys(SECTIONS);
const ALL = [...new Set(KINDS.flatMap((k) => SECTIONS[k]))];

const FORMAT_LINE = /^\s*<!--\s*wave-ledger-format:\s*(\d{1,4})\s*-->\s*$/;
const SECTION_LINE = /^\s*<!--\s*wave-section:\s*([a-z-]+)\s*-->\s*$/;
// The journal's index. Its first line: a label in any language and a colon, then archive markers,
// whatever follows them — or a word of letters and a colon where there are none yet. Anywhere else:
// `archives:` and the markers alone. `withIndex` writes it back in one form.
const MARKS = '(?:\\s*<!--\\s*wave-journal-\\d{1,6}\\s*-->)';
const INDEX_FIRST = new RegExp(`^\\s*(?:[-*+]|\\d+\\.)?\\s*(?:[^<\\n]*:${MARKS}+.*|\\p{L}+\\s*:\\s*)$`, 'u');
const INDEX_ANY = new RegExp(`^\\s*(?:[-*+]|\\d+\\.)?\\s*archives\\s*:${MARKS}*\\s*$`, 'i');
export const LEDGER_LINE = /^\s*<!--\s*wave-ledger\s*-->\s*$/;
const HEADING = /^\s*#{1,6}\s/;
// Any of this plugin's markers: text carrying one is never moved into an archive, where it would
// be read as a second archive or a second ledger.
export const MARKER = /<!--\s*wave-/;
// Every marker a ledger's own text may carry; any other `wave-` marker in it is somebody's slip.
const KNOWN = /^(wave-ledger|wave-ledger-format:\s*\d+|wave-section:\s*[a-z-]+|wave-journal-\d{1,6})$/;
// An entry of a list: a bullet or a number at the start of a line.
const ITEM = /^(?:[-*+]|\d+\.)\s/;

const bytes = (s) => Buffer.byteLength(s, 'utf8');

// Read off the second line, where the shape puts it; format 1 is every ledger without it.
export const formatOf = (body) => {
  const m = FORMAT_LINE.exec(outsideCode(body, { own: true }).split('\n', 2)[1] ?? '');
  return m ? Number(m[1]) : 1;
};

// The first line as a marker is read on it: a NUL where it stands in code.
export const firstLine = (body) => outsideCode(body).split('\n', 1)[0];

// Where each of the body's lines stands, by the CommonMark reading: `code` for every line a reader
// sees as code — an indented one, and one under a fence nobody closed, among them.
export const placesIn = (body) => placesOf(body.split('\n').map((l) => l.replace(/\r$/, '')));

// The sections in order, each with the lines it holds (its opening line excluded) and where it
// starts and ends in the body's lines. A marker shown inside code opens none: an example of a ledger
// quoted in one of its own entries is text of that entry (`placesOf`).
export const sectionsOf = (body) => {
  const lines = body.split('\n');
  const places = placesOf(lines.map((l) => l.replace(/\r$/, '')), { own: true });
  const out = [];
  lines.forEach((line, i) => {
    const m = places[i] === 'code' ? null : SECTION_LINE.exec(line);
    if (m) {
      if (out.length) out[out.length - 1].end = i;
      out.push({ name: m[1], start: i, end: lines.length });
    }
  });
  return { lines, sections: out, places };
};

// A section marker alone on its line, the whitespace around it spaces and tabs.
const MARK_LINE = /^[ \t]*<!--\s*wave-section:\s*[a-z-]+\s*-->[ \t]*$/;
// A list item's opening, up to where its content starts.
const OPENS_ITEM = /^[ \t]*(?:[-*+]|\d{1,9}[.)])(?:[ \t]+|$)/;
// A code fence opening, its character run captured: three or more backticks or tildes, an info
// string after them — one with no backtick, after backticks.
const FENCE = /^(`{3,}(?=[^`]*$)|~{3,})/;
// Columns a run of leading text takes, a tab reaching the next multiple of four.
const columns = (s) => {
  let col = 0;
  for (const ch of s) col += ch === '\t' ? 4 - (col % 4) : 1;
  return col;
};
const indentOf = (line) => columns(/^[ \t]*/.exec(line)[0]);

// Where each line stands: `code` inside a fenced block, or four columns of indent past the list
// item it stands in; `comment` inside an HTML comment running over several lines; `text` anywhere
// else. A fence closes on its own run indented as a fence may be, with the list item it opened in,
// or with the block quote; one nobody closed runs to the end, as CommonMark has it, and none opens
// inside an HTML comment. Every marker of this plugin is read off the lines outside code alone: one
// shown inside code is an example, never the thing it shows.
//
// A ledger's own text (`own`) is read as this plugin wrote it: a fence that closes is an example
// shown in an entry, but a line indented four columns is the line it always was, and a fence nobody
// closed is a slip in the text — neither hides a section, a format line or an index behind it.
const placesOf = (lines, { own = false } = {}) => {
  // The longest closing run standing at each line or below it, per fence character: a fence whose
  // run no later line matches cannot close, and in a ledger's own text never opens.
  const reach = { '`': new Array(lines.length + 1).fill(0), '~': new Array(lines.length + 1).fill(0) };
  if (own) {
    for (let i = lines.length - 1; i >= 0; i -= 1) {
      for (const c of '`~') reach[c][i] = reach[c][i + 1];
      const m = /^(`{3,}|~{3,})[ \t]*$/.exec(lines[i].replace(/^(?:[ \t]*>)*[ \t]*/, ''));
      if (m) reach[m[1][0]][i] = Math.max(reach[m[1][0]][i], m[1].length);
    }
  }
  const shut = new Set();
  let fence = null;
  let comment = null;
  // The block quotes the line before stood in, and the content columns of the list items, innermost
  // last, inside the innermost of them.
  let depth = 0;
  let items = [];
  const out = [];
  for (let i = 0; i <= lines.length; i += 1) {
    if (i === lines.length) {
      // A fence nobody closed in a ledger's own text: read again from it as a line of text.
      if (!own || fence === null) break;
      ({ at: i, items, depth } = fence.from);
      items = [...items];
      shut.add(i);
      out.length = i;
      fence = null;
      comment = null;
    }
    const whole = lines[i];
    // Inside a fence the quotes it opened in are stripped and no more: a `>` past them is its text.
    let line = whole;
    let quotes = 0;
    for (let m; (fence === null || quotes < fence.depth) && (m = QUOTE.exec(line)); quotes += 1) line = line.slice(m[0].length);
    const ind = indentOf(line);
    if (fence !== null) {
      if (quotes === fence.depth && (/^[ \t]*$/.test(line) || ind >= fence.item)) {
        const t = line.replace(/^[ \t]+|[ \t]+$/g, '');
        if (ind - fence.item < 4 && t.length >= fence.run.length && t === fence.run[0].repeat(t.length)) fence = null;
        out.push('code');
        continue;
      }
      // A line standing left of the item's content, or outside the quote, ends the fence inside it.
      fence = null;
      line = whole;
      quotes = 0;
      for (let m; (m = QUOTE.exec(line)); quotes += 1) line = line.slice(m[0].length);
    }
    // An HTML comment ends with the block quote it opened in.
    if (comment !== null && quotes < comment) comment = null;
    if (comment !== null) { if (line.includes('-->')) comment = null; out.push('comment'); continue; }
    if (quotes !== depth) { items = []; depth = quotes; }
    if (/^[ \t]*$/.test(line)) { out.push('text'); continue; }
    const at = indentOf(line);
    while (items.length && items[items.length - 1] > at) items.pop();
    const margin = items.length ? items[items.length - 1] : 0;
    // Indented code, past the content it stands in: no list item or fence opens there.
    if (at - margin >= 4) { out.push(own ? 'text' : 'code'); continue; }
    const from = { at: i, items: [...items], depth };
    const it = OPENS_ITEM.exec(line);
    if (it) items.push(columns(it[0]));
    const head = it ? it[0] : '';
    const pad = /^[ \t]*/.exec(line.slice(head.length))[0];
    let text = line.slice(head.length + pad.length);
    // A block quote opening on the item's own line: its lines carry their `>` past the item's margin.
    if (it && QUOTE.test(text)) {
      for (let m; (m = QUOTE.exec(text)); quotes += 1) text = text.slice(m[0].length);
      depth = quotes;
      items = [];
      text = text.replace(/^[ \t]*/, '');
    }
    const f = shut.has(i) ? null : FENCE.exec(text);
    if (f && !(own && reach[f[1][0]][i + 1] < f[1].length)) {
      fence = { run: f[1], item: items.length ? items[items.length - 1] : 0, depth: quotes, from };
      out.push('code');
      continue;
    }
    if (text.startsWith('<!--') && !text.includes('-->')) comment = quotes;
    out.push('text');
  }
  return out;
};
// A block quote's mark at a line's start: up to three spaces, `>`, and the space after it.
const QUOTE = /^ {0,3}>[ \t]?/;

// The body with every line inside code replaced by one NUL, and every inline code span by one NUL
// per line it covers, its line breaks kept: what a marker is searched for in, so a hand-written one
// spread over several lines is still found outside code, and none is pieced together across a block
// that stood between its halves. A ledger's own text loses its spans too: its markers are written as
// lines or as the index's comments, never between backticks.
export const outsideCode = (body, { own = false } = {}) => {
  const parts = body.split(/(\r\n|\r|\n)/);
  const lines = parts.filter((_, i) => i % 2 === 0);
  const places = placesOf(lines, { own });
  const kept = withoutSpans(lines, places);
  return parts.map((p, i) => (i % 2 === 0 ? (places[i / 2] === 'code' ? '\u0000' : kept[i / 2]) : p)).join('');
};

// A line that starts a block of its own, so no code span reaches into it from the line above: a
// list item, an ATX heading, a block quote, an HTML block, a thematic break or a setext underline.
const OPENS_BLOCK = /^(?:[ \t]*(?:[-*+]|\d{1,9}[.)])(?:[ \t]|$)| {0,3}(?:#{1,6}(?:[ \t]|$)|>|(?:=+|-+)[ \t]*$|([-*_])(?:[ \t]*\1){2,}[ \t]*$))/;
// An HTML block's opening line: raw HTML, where a backtick is no code span.
const HTML_BLOCK = /^[ \t]*<!--/;

// The lines with every inline code span blanked, by the CommonMark reading: a run of backticks opens
// one and the next run of exactly its length closes it, on its line or across the soft breaks of one
// paragraph; an escaped backtick opens none, and an HTML comment starting first holds its backticks
// as its own text. A run nothing closes is literal backticks. Each paragraph — lines of text in a
// row, none opening a block — is read on its own; a line of code, of an HTML comment, or a blank one
// ends it. Where the reading is unsure it leaves the text standing: a marker left visible is a false
// stop somebody sees, where one hidden would be a ledger nobody finds.
const withoutSpans = (lines, places) => {
  const out = [...lines];
  let from = null;
  const flush = (to) => {
    if (from === null) return;
    const read = spansOut(lines.slice(from, to).join('\n')).split('\n');
    for (let k = from; k < to; k += 1) out[k] = read[k - from];
    from = null;
  };
  lines.forEach((line, i) => {
    const scanned = places[i] === 'text' && !/^[ \t]*$/.test(line) && !HTML_BLOCK.test(line);
    if (!scanned || OPENS_BLOCK.test(line)) flush(i);
    if (scanned && from === null) from = i;
  });
  flush(lines.length);
  return out;
};

// One paragraph's text with its code spans blanked, each to one NUL per line it covers.
const spansOut = (s) => {
  let out = '';
  let k = 0;
  while (k < s.length) {
    const c = s[k];
    if (c === '\\' && /[!-/:-@[-`{-~]/.test(s[k + 1] ?? '')) { out += s.slice(k, k + 2); k += 2; continue; }
    if (s.startsWith('<!--', k)) {
      const end = s.startsWith('<!-->', k) ? k + 5 : (s.startsWith('<!--->', k) ? k + 6 : s.indexOf('-->', k + 4) + 3);
      if (end >= 3) { out += s.slice(k, end); k = end; continue; }
    }
    if (c !== '`') { out += c; k += 1; continue; }
    const run = /^`+/.exec(s.slice(k))[0].length;
    const close = new RegExp(`(?<!\`)\`{${run}}(?!\`)`, 'g');
    close.lastIndex = k + run;
    const m = close.exec(s);
    if (m === null) { out += s.slice(k, k + run); k += run; continue; }
    out += s.slice(k, m.index + run).replace(/[^\n]+/g, '\u0000');
    k = m.index + run;
  }
  return out;
};

// How a comment carries section markers: `line` where one stands as a ledger writes it — alone on
// its line, outside code; `code` where every one is shown inside code, as an example in a comment
// is; `null` where none stands. One inside an HTML comment of several lines is neither.
export const sectionMarked = (body) => {
  const lines = body.split(/\r\n|\r|\n/);
  const places = placesOf(lines);
  let shown = false;
  for (const [i, line] of lines.entries()) {
    if (!MARK_LINE.test(line)) continue;
    if (places[i] === 'text') return 'line';
    if (places[i] === 'code') shown = true;
  }
  return shown ? 'code' : null;
};

// Where a journal section's index stands: the lines of it, by the rule above.
const indexOf = (lines, s, places) => {
  const at = new Set();
  for (let i = s.start + 1; i < s.end; i += 1) if (places[i] !== 'code' && INDEX_ANY.test(lines[i])) at.add(i);
  // The first line's looser form only where no `archives:` line stands: otherwise an event that
  // comes first once older ones have moved out would be taken for the index and overwritten.
  const first = lines.findIndex((l, i) => i > s.start && i < s.end && l.trim() !== '');
  if (at.size === 0 && first !== -1 && places[first] !== 'code' && INDEX_FIRST.test(lines[first])) at.add(first);
  return at;
};

// A section's entries: an item line and the lines that continue it, up to the next item or a
// blank line. Lines before the first item — a heading, a sentence — are no entry, and neither is
// the journal's index line.
const entriesOf = (lines, s, places) => {
  const entries = [];
  const index = s.name === 'journal' ? indexOf(lines, s, places) : new Set();
  let cur = null;
  for (let i = s.start + 1; i < s.end; i += 1) {
    const line = lines[i];
    if (index.has(i)) cur = null;
    else if (ITEM.test(line)) { cur = { from: i, to: i + 1 }; entries.push(cur); }
    else if (line.trim() === '') cur = null;
    else if (cur) cur.to = i + 1;
  }
  return entries;
};

// What the text itself says is wrong with it — advisory: what blocks a chip is `faults`, read off
// the issue, and none of this is.
export const lint = (body, { budget, entryBytes = 700, journalBytes = 300 }) => {
  const found = [];
  const add = (rule, detail, section = null) => found.push({ rule, section, detail });
  if (!LEDGER_LINE.test(firstLine(body))) add('marker', 'the first line is not <!-- wave-ledger -->');
  const format = formatOf(body);
  if (format < FORMAT) add('format', `format ${format}, the current one being ${FORMAT}`);
  if (format > FORMAT) add('format', `format ${format}, newer than the ${FORMAT} this plugin writes — update the plugin`);
  const size = bytes(body);
  if (size > budget) add('budget', `${size} bytes against a budget of ${budget}`);
  const { lines, sections, places } = sectionsOf(body);
  const names = sections.map((s) => s.name);
  const kind = kindOf(body);
  if (format >= FORMAT) {
    if (kind === null) add('kind', 'its sections make it no one kind — the epic\'s ledger, a wave\'s, the master\'s record — or more than one');
    else for (const n of SECTIONS[kind]) if (!names.includes(n)) add('section-missing', `no ${n} section in the ${kind}'s ledger`, n);
  }
  for (const n of new Set(names)) {
    if (!ALL.includes(n)) add('section-unknown', `a section named ${n}`, n);
    if (names.filter((x) => x === n).length > 1) add('section-twice', `${n} opens more than once`, n);
  }
  for (const m of body.matchAll(/<!--\s*(wave-[^>]*?)\s*-->/g)) {
    if (!KNOWN.test(m[1])) add('marker-unknown', `<!-- ${m[1]} --> is no ledger marker`);
  }
  for (const s of sections) {
    if (s.name === 'decisions' || s.name === 'constraints') {
      for (let i = s.start + 1; i < s.end; i += 1) {
        if (HEADING.test(lines[i])) add('subsection', `a heading inside ${s.name}: ${lines[i].slice(0, 60)}`, s.name);
      }
      for (const e of entriesOf(lines, s, places)) {
        const text = lines.slice(e.from, e.to).join('\n');
        if (bytes(text) > entryBytes) add('entry-size', `an entry of ${bytes(text)} bytes, line ${e.from + 1}`, s.name);
        if (/~~[^~]+~~/.test(text)) add('struck', `a struck entry, line ${e.from + 1} — one lifted leaves`, s.name);
      }
    }
    if (s.name === 'journal') {
      for (const e of entriesOf(lines, s, places)) {
        const text = lines.slice(e.from, e.to).join('\n');
        if (e.to - e.from > 1 || bytes(text) > journalBytes) {
          add('journal-entry', `an entry of ${e.to - e.from} lines and ${bytes(text)} bytes, line ${e.from + 1}`, 'journal');
        }
      }
    }
  }
  return found;
};

// The sections no other kind carries — the epic's `verdicts`, a wave's `batches`, the master's
// `epics` and `orders` — and the kinds a text's sections mark by them.
const only = (k) => SECTIONS[k].filter((n) => KINDS.every((j) => j === k || !SECTIONS[j].includes(n)));
const markedBy = (names) => KINDS.filter((k) => only(k).some((n) => names.includes(n)));

// Which kind of ledger a text is, read off the sections it carries. A kind is told first by its
// marks, and holds only where nothing of another kind's stands beside them: a text marked by two
// kinds, or carrying a section its kind lacks, is `null`. Where it carries no marks, the epic's
// ledger and a wave's are told apart as they were before the master's record existed — by a
// section one of the two has and the other lacks, `null` where it carries none of either's own or
// some of both — so a text without `epics` or `orders` reads exactly as it did.
export const kindOf = (body) => {
  const names = [...new Set(sectionsOf(body).sections.map((s) => s.name))];
  const marked = markedBy(names);
  if (marked.length > 1) return null;
  if (marked.length === 1) {
    const [k] = marked;
    return names.some((n) => ALL.includes(n) && !SECTIONS[k].includes(n)) ? null : k;
  }
  const own = (k, other) => SECTIONS[k].some((n) => names.includes(n) && !SECTIONS[other].includes(n));
  const epic = own('epic', 'wave');
  const wave = own('wave', 'epic');
  if (epic === wave) return null;
  return epic ? 'epic' : 'wave';
};

// The kinds a text could be taken for: its kind where it has one; else the kinds its marks point
// at — the master's record alone where its own stand, since no epic's or wave's ledger ever
// carries them and the project's state is the one a stray section must not hand away — and every
// kind where it carries none.
export const kindsOf = (body) => {
  const k = kindOf(body);
  if (k !== null) return [k];
  const marked = markedBy([...new Set(sectionsOf(body).sections.map((s) => s.name))]);
  if (marked.includes('master')) return ['master'];
  return marked.length ? marked : KINDS;
};

// The journal's lines, oldest first: a line per event, whatever marks it, the index line, headings
// and blank lines aside. A journal moves out a line at a time, so nothing is lost to a shape it
// did not have.
export const journalOf = (body) => {
  const { lines, sections, places } = sectionsOf(body);
  const s = sections.find((x) => x.name === 'journal');
  if (!s) return { lines, section: null, entries: [], places };
  const entries = [];
  const index = indexOf(lines, s, places);
  for (let i = s.start + 1; i < s.end; i += 1) {
    if (lines[i].trim() !== '' && !index.has(i) && !HEADING.test(lines[i])) entries.push({ from: i, to: i + 1 });
  }
  return { lines, section: s, entries, places };
};

// The journal's index line naming exactly `numbers`, in the one form it is written in.
export const indexLine = (numbers) => `- archives: ${numbers.map((n) => `<!-- wave-journal-${n} -->`).join(' ')}`;

// The body with its archive index naming exactly `numbers`: the journal's index line rewritten
// where it stands, or put first in the journal where there was none.
export const withIndex = (body, numbers) => {
  const { lines, section, places } = journalOf(body);
  if (!section) return body;
  const index = indexLine(numbers);
  const at = [...indexOf(lines, section, places)].sort((x, y) => x - y)[0];
  if (at !== undefined) { lines[at] = index; return lines.join('\n'); }
  lines.splice(section.start + 1, 0, index);
  return lines.join('\n');
};

export { bytes };
