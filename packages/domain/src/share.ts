// Encode a plan into a URL-safe share string and back. Grades, notes, timetable and tasks are never included.
import { isOldAttempt } from './units';
import { z } from 'zod';
import { emptyPlan, newModule, planModuleSchema, planSchema, slotSchema, internshipSchema, combinationSchema, type Plan } from './schema';

const FORMAT = 1;
/** Longest share string accepted, and the most the decompressed JSON may grow to. */
export const MAX_SHARE_CHARS = 60_000;
export const MAX_SHARE_BYTES = 400_000;

const sharedModule = planModuleSchema
  .pick({
    code: true,
    title: true,
    units: true,
    sem: true,
    category: true,
    grading: true,
    suEligible: true,
    specialisation: true,
    exchange: true,
    winter: true,
    hostCourse: true,
    hostExtras: true,
    minor: true,
    minorSlot: true,
    split: true,
    programmes: true,
  })
  .partial()
  .required({ code: true, units: true, sem: true });

const payloadSchema = z.object({
  v: z.literal(FORMAT),
  name: planSchema.shape.name,
  matricYear: planSchema.shape.matricYear,
  durationYears: planSchema.shape.durationYears,
  degreeId: z.string().max(200).nullable(),
  combination: combinationSchema.nullable(),
  currentSem: planSchema.shape.currentSem,
  exchangeSems: planSchema.shape.exchangeSems,
  exchangeHosts: planSchema.shape.exchangeHosts,
  internships: z.array(internshipSchema.pick({ sem: true, name: true, code: true, period: true })).max(50),
  modules: z.array(sharedModule).max(1000),
  slots: z.array(slotSchema.omit({ id: true })).max(500),
});
type Payload = z.infer<typeof payloadSchema>;

export type SharedPlanResult = { ok: true; plan: Plan } | { ok: false; error: string };

export const SHARE_ERROR = 'This link is not a valid plan.';

function toPayload(plan: Plan): Payload {
  return {
    v: FORMAT,
    name: plan.name,
    matricYear: plan.matricYear,
    durationYears: plan.durationYears,
    degreeId: plan.degreeId,
    combination: plan.combination
      ? {
          secondDegree: plan.combination.secondDegree,
          secondMajors: plan.combination.secondMajors,
          minors: plan.combination.minors,
          ...(plan.combination.specialisations?.length ? { specialisations: plan.combination.specialisations } : {}),
          totalUnits: plan.combination.totalUnits,
          ...(plan.combination.nusCollege ? { nusCollege: true } : {}),
          ...(plan.combination.residentialCollege
            ? {
                residentialCollege: plan.combination.residentialCollege,
                utcp: plan.combination.utcp,
                utcpEngagement: plan.combination.utcpEngagement,
                utcpAcaciaApc: plan.combination.utcpAcaciaApc,
              }
            : {}),
        }
      : null,
    currentSem: plan.currentSem,
    exchangeSems: plan.exchangeSems,
    exchangeHosts: plan.exchangeHosts,
    internships: plan.internships.map(({ sem, name, code, period }) => ({ sem, name, code, period })),
    // Grades are left out, so a failed attempt at a course taken again would look like the same course twice.
    modules: plan.modules
      .filter((m) => !isOldAttempt(plan, m))
      .map((m) => ({
        code: m.code,
        title: m.title,
        units: m.units,
        sem: m.sem,
        category: m.category,
        grading: m.grading,
        suEligible: m.suEligible,
        specialisation: m.specialisation,
        exchange: m.exchange,
        ...(m.winter ? { winter: true } : {}),
        hostCourse: m.hostCourse,
        // Names only: the link leaves host credits out.
        ...(m.hostExtras ? { hostExtras: m.hostExtras.map((e) => ({ name: e.name, credits: null })) } : {}),
        minor: m.minor,
        minorSlot: m.minorSlot,
        split: m.split,
        ...(m.programmes.length ? { programmes: m.programmes } : {}),
      })),
    slots: plan.slots.map(({ id: _id, ...rest }) => rest),
  };
}

const toBase64Url = (bytes: Uint8Array) => {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

const fromBase64Url = (text: string) => {
  const bin = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
};

async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream, limit: number): Promise<Uint8Array> {
  const writer = stream.writable.getWriter();
  // Errors surface on the read side; don't leave the write promise unhandled
  void writer
    .write(bytes as never)
    .then(() => writer.close())
    .catch(() => undefined);
  const reader = stream.readable.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > limit) {
      await reader.cancel();
      throw new Error('too large');
    }
    chunks.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.length;
  }
  return out;
}

/** A compact, URL-safe string for a read-only copy of the plan. Grades and personal notes are left out. */
export async function encodePlanForShare(plan: Plan): Promise<string> {
  const json = new TextEncoder().encode(JSON.stringify(toPayload(plan)));
  const packed = await pipe(json, new CompressionStream('deflate-raw'), MAX_SHARE_BYTES);
  return toBase64Url(packed);
}

/** Rebuild a plan from a share string. Never throws: bad, oversized or tampered input gives `{ ok: false }`. */
export async function decodeSharedPlan(text: string): Promise<SharedPlanResult> {
  const fail: SharedPlanResult = { ok: false, error: SHARE_ERROR };
  try {
    const data = text.trim();
    if (!data || data.length > MAX_SHARE_CHARS || !/^[A-Za-z0-9_-]+$/.test(data)) return fail;
    const json = await pipe(fromBase64Url(data), new DecompressionStream('deflate-raw'), MAX_SHARE_BYTES);
    const parsed = payloadSchema.safeParse(JSON.parse(new TextDecoder().decode(json)));
    if (!parsed.success) return fail;
    const p = parsed.data;
    const candidate = emptyPlan({
      id: 'shared',
      name: p.name,
      matricYear: p.matricYear,
      durationYears: p.durationYears,
      degreeId: p.degreeId,
      combination: p.combination,
      currentSem: p.currentSem,
      exchangeSems: p.exchangeSems,
      exchangeHosts: p.exchangeHosts,
      hideGpa: true,
      internships: p.internships.map((i, n) => ({ ...i, id: `i${n}`, credit: '', notes: '' })),
      modules: p.modules.map((m, n) => newModule({ ...m, id: `m${n}` })),
      slots: p.slots.map((s, n) => ({ ...s, id: `s${n}` })),
    });
    const plan = planSchema.safeParse(candidate);
    return plan.success ? { ok: true, plan: plan.data } : fail;
  } catch {
    return fail;
  }
}
