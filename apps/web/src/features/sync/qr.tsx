import { useMemo } from 'react';
import { encode } from 'uqr';

/** Always black on white: scanners need the contrast, in dark mode too. */
export function Qr({ text }: { text: string }) {
  const { size, path } = useMemo(() => {
    const { data, size } = encode(text, { ecc: 'M', border: 0 });
    return { size, path: data.flatMap((row, y) => row.flatMap((on, x) => (on ? `M${x} ${y}h1v1h-1z` : []))).join('') };
  }, [text]);
  return (
    <svg viewBox={`0 0 ${size} ${size}`} aria-hidden className="block w-full" shapeRendering="crispEdges">
      <path d={path} fill="#111" />
    </svg>
  );
}
