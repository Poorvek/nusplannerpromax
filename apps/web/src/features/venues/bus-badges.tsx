import { busColours } from './venues';

/** The buses at a stop, in the colours on their signs. */
export function BusBadges({ buses }: { buses: string[] }) {
  return (
    <span className="flex max-w-[55%] flex-wrap justify-end gap-1">
      <span className="sr-only">Buses</span>
      {buses.map((b) => {
        const [background, color] = busColours(b);
        return (
          <span key={b} style={{ background, color }} className="rounded px-1.5 py-0.5 text-[11px] font-bold leading-none">
            {b}
          </span>
        );
      })}
    </span>
  );
}
