import { FAILING_RESULTS, RESULT_GRADES, type ResultGrade } from './grades';
import { semesterId } from './semesters';

/**
 * Reads modules from a spreadsheet export (CSV or tab-separated, e.g. pasted from Excel or Google Sheets).
 * Needs a module code and a semester column; units and grade are optional. Header names are matched loosely.
 */

export interface CsvModuleRow {
  code: string;
  sem: string;
  units: number | null;
  grade: ResultGrade;
  title: string;
}

export interface CsvParseResult {
  rows: CsvModuleRow[];
  errors: string[];
}

const CODE = /^[A-Z]{2,4}\d{4}[A-Z]{0,3}$/;

function splitLine(line: string, sep: string): string[] {
  if (sep === '\t') return line.split('\t').map((c) => c.trim());
  const out: string[] = [];
  let cur = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (ch === '"') {
      if (quoted && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else quoted = !quoted;
    } else if (ch === sep && !quoted) {
      out.push(cur.trim());
      cur = '';
    } else cur += ch;
  }
  out.push(cur.trim());
  return out;
}

/** "Y1S1", "Y1 Sem 1", "Year 2 Semester 2", "Y3 ST", "Y1 Special Term" and similar. */
export function parseSemesterText(text: string): string | null {
  const t = text.trim().toUpperCase().replace(/\s+/g, ' ');
  const m = /^(?:Y|YEAR)\s?(\d{1,2})\s?(?:S|SEM|SEMESTER)?\s?(1|2|T|ST|SPECIAL TERM)$/.exec(t);
  if (!m) return null;
  const type = m[2] === '1' ? 1 : m[2] === '2' ? 2 : 3;
  return semesterId(Number(m[1]), type);
}

/** The column for the first name any header has, so "Module Title" is not taken for the code when there is a "Module Code". */
const find = (headers: string[], ...names: string[]) => {
  const name = names.find((n) => headers.some((h) => h.includes(n)));
  return name ? headers.findIndex((h) => h.includes(name)) : -1;
};

export function parseModuleCsv(text: string): CsvParseResult {
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  if (!lines.length) return { rows: [], errors: ['The file is empty.'] };
  const sep = lines[0]!.includes('\t') ? '\t' : lines[0]!.includes(';') && !lines[0]!.includes(',') ? ';' : ',';
  const headers = splitLine(lines[0]!, sep).map((h) => h.toLowerCase());
  const col = {
    code: find(headers, 'code', 'module', 'course'),
    sem: find(headers, 'sem', 'term'),
    units: find(headers, 'unit', 'mc', 'credit'),
    grade: find(headers, 'grade', 'result'),
    title: find(headers, 'title', 'name'),
  };
  if (col.code < 0 || col.sem < 0) return { rows: [], errors: ['Needs a header row with a module code column and a semester column.'] };

  const rows: CsvModuleRow[] = [];
  const errors: string[] = [];
  lines.slice(1).forEach((line, i) => {
    const cells = splitLine(line, sep);
    const n = i + 2;
    const code = (cells[col.code] ?? '').toUpperCase().replace(/\s+/g, '');
    if (!code) return;
    if (!CODE.test(code)) return void errors.push(`Row ${n}: “${code}” is not a module code.`);
    const sem = parseSemesterText(cells[col.sem] ?? '');
    if (!sem) return void errors.push(`Row ${n}: can't read the semester “${cells[col.sem] ?? ''}”. Use Y1S1, Y2S2 or similar.`);
    const unitsText = col.units >= 0 ? cells[col.units] : '';
    const units = unitsText ? Number(unitsText) : null;
    const rawGrade = col.grade >= 0 ? (cells[col.grade] ?? '').toUpperCase() : '';
    const grade = (RESULT_GRADES as readonly string[]).includes(rawGrade) ? (rawGrade as ResultGrade) : '';
    // The same course again is a second attempt only in another semester, with at most one attempt not failed.
    const others = rows.filter((r) => r.code === code);
    if (others.some((r) => r.sem === sem) || (!FAILING_RESULTS.has(grade) && others.some((r) => !FAILING_RESULTS.has(r.grade))))
      return void errors.push(`Row ${n}: ${code} appears twice; kept the first.`);
    if (rawGrade && !grade) errors.push(`Row ${n}: ignored the grade “${rawGrade}”.`);
    rows.push({
      code,
      sem,
      units: units !== null && Number.isFinite(units) && units >= 0 ? units : null,
      grade,
      title: col.title >= 0 && col.title !== col.code ? (cells[col.title] ?? '') : '',
    });
  });
  return { rows, errors };
}
