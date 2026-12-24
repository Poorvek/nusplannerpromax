import { courseInfo, resolveDegree, suggestedCategoryForDegree } from '@plannerpromax/curriculum';
import { exemptCourse, isFailed, FAILING_RESULTS, isPendingResult, fillOpenSpace, newModule, parseModuleCsv, type CsvParseResult, type PlanModule } from '@plannerpromax/domain';
import { FileSpreadsheet } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { useCurriculum } from '@/lib/curriculum';
import { usePlan } from '@/lib/plan-context';
import { plans } from '@/lib/plans';
import { newId } from '@/lib/utils';

/** Applies a recorded result, keeping the plan schema's grading rules. */
function applyGrade(m: PlanModule, grade: PlanModule['grade']) {
  if (!grade) return;
  if (grade === 'EXE') return exemptCourse(m);
  if (isPendingResult(grade) || grade === 'W') {
    m.grade = grade;
    m.final = grade === 'W';
    return;
  }
  m.final = true;
  // Exchange courses transfer as credit only: a pass is CS, a fail CU.
  if (m.exchange) {
    m.grading = 'EXCH';
    m.su = false;
    m.grade = grade === 'F' || grade === 'U' || grade === 'CU' ? 'CU' : 'CS';
    return;
  }
  if (grade === 'S' || grade === 'U') {
    m.grading = 'G';
    m.suEligible = true;
    m.su = true;
  } else if (grade === 'CS' || grade === 'CU') {
    m.grading = m.exchange ? 'EXCH' : 'CSU';
    m.su = false;
  } else {
    m.grading = 'G';
    m.su = false;
  }
  m.grade = grade;
}

export function SpreadsheetImport({ onMessage }: { onMessage: (m: string) => void }) {
  const { plan, semesters } = usePlan();
  const curriculum = useCurriculum();
  const [text, setText] = useState('');
  const [parsed, setParsed] = useState<CsvParseResult | null>(null);
  const valid = new Set(semesters.map((s) => s.id));
  const rows = parsed?.rows.filter((r) => valid.has(r.sem)) ?? [];
  const outOfRange = (parsed?.rows.length ?? 0) - rows.length;
  const existing = new Set(plan.modules.map((m) => m.code));
  const added = rows.filter((r) => !existing.has(r.code)).length;

  function read(value: string) {
    setText(value);
    setParsed(value.trim() ? parseModuleCsv(value) : null);
  }

  async function apply() {
    const data = curriculum.status === 'ready' ? curriculum.data : null;
    const degree = data && plan.degreeId ? resolveDegree(data, plan.degreeId, plan.matricYear) : null;
    await plans.update(plan.id, `Imported ${rows.length} courses from a spreadsheet`, (d) => {
      for (const r of rows) {
        // A failed course listed again in another semester is a second attempt.
        const same = d.modules.filter((x) => x.code === r.code);
        let m = same.find((x) => x.sem === r.sem) ?? same.find((x) => !isFailed(x) && !(x.final && FAILING_RESULTS.has(r.grade)));
        if (!m) {
          const info = data ? courseInfo(data, r.code, plan.matricYear) : undefined;
          m = newModule({
            id: newId(),
            code: r.code,
            sem: r.sem,
            title: r.title || info?.t || '',
            units: r.units ?? info?.u ?? 4,
            category: suggestedCategoryForDegree(data, degree, r.code),
          });
          d.modules.push(m);
          fillOpenSpace(d, m, semesters);
        } else {
          m.sem = r.sem;
          m.split = null;
          if (r.units !== null) m.units = r.units;
        }
        applyGrade(m, r.grade);
      }
    });
    onMessage(`Imported ${rows.length} courses (${added} new).`);
    read('');
  }

  return (
    <Card aria-labelledby="sheet-title" className="flex flex-col gap-3">
      <CardTitle id="sheet-title">Import from a spreadsheet</CardTitle>
      <p className="m-0 text-[13px] text-muted">Columns: course code and semester (e.g. Y1S1).</p>
      <p className="m-0 text-[13px] text-muted">Units and grade are optional.</p>
      <textarea
        value={text}
        onChange={(e) => read(e.target.value)}
        rows={5}
        aria-label="Paste spreadsheet rows"
        placeholder={'Code\tSemester\tGrade\nCS1010A\tY1S1\tA-\nIS1108\tY1S1\tB+'}
        className="w-full rounded-[9px] border border-line-strong bg-surface px-3 py-2 font-mono text-base sm:text-[13px]"
      />
      <div className="flex flex-wrap items-center gap-2">
        <Button asChild>
          <label className="cursor-pointer">
            <FileSpreadsheet aria-hidden /> Choose CSV file
            <input type="file" accept=".csv,.tsv,.txt,text/csv" className="sr-only" onChange={(e) => void e.target.files?.[0]?.text().then(read)} />
          </label>
        </Button>
        <Button variant="primary" disabled={!rows.length} onClick={() => void apply()}>
          Add {rows.length || ''} to this plan
        </Button>
      </div>
      {parsed && (
        <div className="text-[13px]" role="status">
          {rows.length > 0 && (
            <p className="m-0">
              {rows.length} courses: {added} new, {rows.length - added} updated.
            </p>
          )}
          {outOfRange > 0 && <p className="m-0 text-warn">{outOfRange} rows are outside this plan’s semesters and will be skipped.</p>}
          {parsed.errors.length > 0 && (
            <ul className="m-0 mt-1 list-disc pl-5 text-bad">
              {parsed.errors.slice(0, 6).map((e) => (
                <li key={e}>{e}</li>
              ))}
              {parsed.errors.length > 6 && <li>and {parsed.errors.length - 6} more</li>}
            </ul>
          )}
        </div>
      )}
    </Card>
  );
}
