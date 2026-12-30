export interface IcsEvent {
  uid: string;
  title: string;
  /** All-day: yyyy-mm-dd, both inclusive. Timed: instants. */
  start: string | Date;
  end: string | Date;
  /** For a weekly event: how many weeks it spans, and the ones it skips. */
  repeat?: { count: number; except: Date[] };
  place?: string;
  note?: string;
}

const compact = (iso: string) => iso.replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
const utc = (d: Date) => compact(d.toISOString());
const nextDay = (iso: string) => new Date(Date.parse(`${iso}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
const esc = (t: string) => t.replace(/[\\,;]/g, (c) => `\\${c}`).replace(/\n/g, '\\n');

/** One .ics calendar file. */
export function toIcs(events: readonly IcsEvent[], calendarName: string, now: Date): string {
  const body = events.map((e) =>
    [
      'BEGIN:VEVENT',
      `UID:${e.uid}@plannerpromax`,
      `DTSTAMP:${utc(now)}`,
      typeof e.start === 'string' ? `DTSTART;VALUE=DATE:${compact(e.start)}` : `DTSTART:${utc(e.start)}`,
      typeof e.end === 'string' ? `DTEND;VALUE=DATE:${compact(nextDay(e.end))}` : `DTEND:${utc(e.end)}`,
      ...(e.repeat ? [`RRULE:FREQ=WEEKLY;COUNT=${e.repeat.count}`, ...e.repeat.except.map((d) => `EXDATE:${utc(d)}`)] : []),
      `SUMMARY:${esc(e.title)}`,
      ...(e.place ? [`LOCATION:${esc(e.place)}`] : []),
      ...(e.note ? [`DESCRIPTION:${esc(e.note)}`] : []),
      'END:VEVENT',
    ].join('\r\n'),
  );
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//PlannerProMax//EN', `X-WR-CALNAME:${esc(calendarName)}`, ...body, 'END:VCALENDAR'].join('\r\n');
}

/** Downloads a file made on this device. */
export function saveFile(file: Blob, name: string) {
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const saveIcs = (ics: string, name: string) => saveFile(new Blob([ics], { type: 'text/calendar' }), `${name}.ics`);
