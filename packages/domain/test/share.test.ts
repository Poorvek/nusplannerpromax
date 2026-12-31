import { describe, expect, it } from 'vitest';
import { decodeSharedPlan, encodePlanForShare, MAX_SHARE_CHARS } from '../src';
import { mod, plan } from './fixtures';

const sample = () =>
  plan({
    name: 'With exchange',
    exchangeSems: ['Y3S1'],
    exchangeHosts: { Y3S1: 'NTU' },
    modules: [
      mod({
        code: 'CS1010',
        title: 'Programming',
        units: 4,
        sem: 'Y1S1',
        grade: 'A',
        final: true,
        predicted: 'A',
        note: 'private note',
        category: 'Core',
        programmes: ['Minor: Economics'],
      }),
      mod({ code: 'CS2030', units: 4, sem: 'Y1S2', su: true, suEligible: true, grade: 'S', final: true }),
    ],
    slots: [{ id: 'x', sem: 'Y2S1', units: 4, category: 'UE', label: 'Free elective', detail: '', programme: '', codes: [], kind: 'elective' }],
    timetable: { Y1S1: { modules: { CS1010: { Lecture: '1' } } } },
    tasks: [{ id: 't', title: 'secret task', date: '2026-01-01', sem: null, done: false }],
  });

describe('share link', () => {
  it('round-trips courses, exchange and slots as a URL-safe string', async () => {
    const text = await encodePlanForShare(sample());
    expect(text).toMatch(/^[A-Za-z0-9_-]+$/);
    const res = await decodeSharedPlan(text);
    if (!res.ok) throw new Error(res.error);
    expect(res.plan.name).toBe('With exchange');
    expect(res.plan.modules.map((m) => [m.code, m.sem, m.units])).toEqual([
      ['CS1010', 'Y1S1', 4],
      ['CS2030', 'Y1S2', 4],
    ]);
    expect(res.plan.modules[0]!.programmes).toEqual(['Minor: Economics']);
    expect(res.plan.exchangeHosts).toEqual({ Y3S1: 'NTU' });
    expect(res.plan.slots).toHaveLength(1);
  });

  it('leaves out grades, notes, S/U choices, timetable and tasks', async () => {
    const text = await encodePlanForShare(sample());
    const res = await decodeSharedPlan(text);
    if (!res.ok) throw new Error(res.error);
    for (const m of res.plan.modules) expect(m).toMatchObject({ grade: '', predicted: '', final: false, su: false, note: '' });
    expect(res.plan.tasks).toEqual([]);
    expect(res.plan.timetable).toEqual({});
    // the raw bytes must not carry them either
    const raw = Buffer.from(text.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
    expect(raw.toString('latin1')).not.toContain('secret task');
  });

  it('rejects garbage, oversize and tampered input', async () => {
    for (const bad of ['', 'not a link!', 'AAAA', 'x'.repeat(MAX_SHARE_CHARS + 1)]) expect((await decodeSharedPlan(bad)).ok).toBe(false);
    const text = await encodePlanForShare(sample());
    expect((await decodeSharedPlan(text.slice(0, 20))).ok).toBe(false);
  });

  it('rejects a decompression bomb', async () => {
    const stream = new CompressionStream('deflate-raw');
    const w = stream.writable.getWriter();
    void w.write(new Uint8Array(5_000_000)).then(() => w.close());
    const bytes = new Uint8Array(await new Response(stream.readable).arrayBuffer());
    const text = Buffer.from(bytes).toString('base64url');
    expect(text.length).toBeLessThan(MAX_SHARE_CHARS);
    expect((await decodeSharedPlan(text)).ok).toBe(false);
  });

  it('rejects a payload that breaks plan rules', async () => {
    const bad = plan({ modules: [mod({ code: 'CS1010', sem: 'Y1S1' }), mod({ code: 'CS1010', sem: 'Y1S2' })] });
    expect((await decodeSharedPlan(await encodePlanForShare(bad))).ok).toBe(false);
  });
});

describe('NUS College in a share link', () => {
  const combination = { secondDegree: null, secondMajors: [], minors: [], totalUnits: null };

  it('travels with the plan', async () => {
    const res = await decodeSharedPlan(await encodePlanForShare(plan({ degreeId: 'soc-cs', combination: { ...combination, nusCollege: true } })));
    expect(res.ok && res.plan.combination?.nusCollege).toBe(true);
  });

  it('is absent from a link made without it', async () => {
    const res = await decodeSharedPlan(await encodePlanForShare(plan({ degreeId: 'soc-cs', combination })));
    expect(res.ok && res.plan.combination).toEqual(combination);
  });
});

it('round-trips the RC pathway, APC route and engagement confirmation', async () => {
  const p = sample();
  p.combination = { secondDegree: null, secondMajors: [], minors: [], totalUnits: null, residentialCollege: 'acacia', utcp: true, utcpAcaciaApc: true, utcpEngagement: true };
  const decoded = await decodeSharedPlan(await encodePlanForShare(p));
  if (!decoded.ok) throw new Error(decoded.error);
  expect(decoded.plan.combination).toEqual(p.combination);
});
