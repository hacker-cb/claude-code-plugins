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
  const m = FORMAT_LINE.exec(body.split('\n', 2)[1] ?? '');
  return m ? Number(m[1]) : 1;
};

// The sections in order, each with the lines it holds (its opening line excluded) and where it
// starts and ends in the body's lines.
export const sectionsOf = (body) => {
  const lines = body.split('\n');
  const out = [];
  lines.forEach((line, i) => {
    const m = SECTION_LINE.exec(line);
    if (m) {
      if (out.length) out[out.length - 1].end = i;
      out.push({ name: m[1], start: i, end: lines.length });
    }
  });
  return { lines, sections: out };
};

// A code fence's opening line, its character run captured: three or more backticks or tildes, an
// info string after them — one with no backtick, after backticks. Any indentation opens one here,
// not only CommonMark's three spaces: a fence inside a list item stands further in, and an example
// shown there is still an example.
const FENCE = /^[ \t]*(`{3,}(?=[^`]*$)|~{3,})/;
// Columns of leading whitespace, a tab reaching the next multiple of four.
const indentOf = (line) => {
  let col = 0;
  for (const ch of line) {
    if (ch === ' ') col += 1;
    else if (ch === '\t') col += 4 - (col % 4);
    else break;
  }
  return col;
};

// Whether a comment carries a section marker as a ledger writes one: on a line of its own, outside
// code. A marker inside a fenced block — open to the end of the body where no fence closes it, as
// CommonMark has it — or indented four columns or more is shown, not written: an example in a
// comment, which counted would read as a ledger that lost its first line. The ledger's own reading
// (`sectionsOf`) takes every marker line, its text being one this plugin wrote.
export const sectionMarked = (body) => {
  let fence = null;
  for (const raw of body.split('\n')) {
    const line = raw.replace(/\r$/, '');
    if (fence !== null) {
      const t = line.trim();
      if (t.length >= fence.length && t === fence[0].repeat(t.length)) fence = null;
      continue;
    }
    const f = FENCE.exec(line);
    if (f) { fence = f[1]; continue; }
    if (indentOf(line) < 4 && SECTION_LINE.test(line)) return true;
  }
  return false;
};

// Where a journal section's index stands: the lines of it, by the rule above.
const indexOf = (lines, s) => {
  const at = new Set();
  for (let i = s.start + 1; i < s.end; i += 1) if (INDEX_ANY.test(lines[i])) at.add(i);
  // The first line's looser form only where no `archives:` line stands: otherwise an event that
  // comes first once older ones have moved out would be taken for the index and overwritten.
  const first = lines.findIndex((l, i) => i > s.start && i < s.end && l.trim() !== '');
  if (at.size === 0 && first !== -1 && INDEX_FIRST.test(lines[first])) at.add(first);
  return at;
};

// A section's entries: an item line and the lines that continue it, up to the next item or a
// blank line. Lines before the first item — a heading, a sentence — are no entry, and neither is
// the journal's index line.
const entriesOf = (lines, s) => {
  const entries = [];
  const index = s.name === 'journal' ? indexOf(lines, s) : new Set();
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
  if (!LEDGER_LINE.test(body.split('\n', 1)[0])) add('marker', 'the first line is not <!-- wave-ledger -->');
  const format = formatOf(body);
  if (format < FORMAT) add('format', `format ${format}, the current one being ${FORMAT}`);
  if (format > FORMAT) add('format', `format ${format}, newer than the ${FORMAT} this plugin writes — update the plugin`);
  const size = bytes(body);
  if (size > budget) add('budget', `${size} bytes against a budget of ${budget}`);
  const { lines, sections } = sectionsOf(body);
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
      for (const e of entriesOf(lines, s)) {
        const text = lines.slice(e.from, e.to).join('\n');
        if (bytes(text) > entryBytes) add('entry-size', `an entry of ${bytes(text)} bytes, line ${e.from + 1}`, s.name);
        if (/~~[^~]+~~/.test(text)) add('struck', `a struck entry, line ${e.from + 1} — one lifted leaves`, s.name);
      }
    }
    if (s.name === 'journal') {
      for (const e of entriesOf(lines, s)) {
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
  const { lines, sections } = sectionsOf(body);
  const s = sections.find((x) => x.name === 'journal');
  if (!s) return { lines, section: null, entries: [] };
  const entries = [];
  const index = indexOf(lines, s);
  for (let i = s.start + 1; i < s.end; i += 1) {
    if (lines[i].trim() !== '' && !index.has(i) && !HEADING.test(lines[i])) entries.push({ from: i, to: i + 1 });
  }
  return { lines, section: s, entries };
};

// The journal's index line naming exactly `numbers`, in the one form it is written in.
export const indexLine = (numbers) => `- archives: ${numbers.map((n) => `<!-- wave-journal-${n} -->`).join(' ')}`;

// The body with its archive index naming exactly `numbers`: the journal's index line rewritten
// where it stands, or put first in the journal where there was none.
export const withIndex = (body, numbers) => {
  const { lines, section } = journalOf(body);
  if (!section) return body;
  const index = indexLine(numbers);
  const at = [...indexOf(lines, section)].sort((x, y) => x - y)[0];
  if (at !== undefined) { lines[at] = index; return lines.join('\n'); }
  lines.splice(section.start + 1, 0, index);
  return lines.join('\n');
};

export { bytes };
