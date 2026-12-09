import type { Plan } from '@plannerpromax/domain';
import { db } from './db';

export async function exportPlanFile(plan: Plan): Promise<void> {
  const blob = new Blob([JSON.stringify(plan, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const safeName = plan.name.replace(/[^\w-]+/g, '-').replace(/^-|-$/g, '') || 'plan';
  a.href = url;
  a.download = `plannerpromax-${safeName}-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  await db.meta.put({ key: 'lastExportAt', value: new Date().toISOString() });
}

export async function readJsonFile(file: File): Promise<unknown> {
  if (file.size > 5_000_000) throw new Error('That file is larger than 5 MB, so it is probably not a plan backup.');
  try {
    return JSON.parse(await file.text());
  } catch {
    throw new Error('That file is not valid JSON.');
  }
}
