import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useRef } from 'react';
import { busColours, type BusStop } from './venues';

const CREDIT = '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors';

const PIN =
  '<svg viewBox="0 0 24 32" width="30" height="40" aria-hidden="true"><path d="M12 0C5.4 0 0 5.3 0 11.9 0 20.8 12 32 12 32s12-11.2 12-20.1C24 5.3 18.6 0 12 0z" fill="var(--color-accent)" stroke="#fff" stroke-width="1.5"/><circle cx="12" cy="12" r="4.5" fill="#fff"/></svg>';

/** The first view takes in stops this close to the room. */
const NEAR_METRES = 300;

const el = (tag: string, className: string, text = '') => Object.assign(document.createElement(tag), { className, textContent: text });
function badges(buses: string[]) {
  const box = el('div', 'flex w-24 flex-wrap gap-0.5');
  for (const bus of buses) {
    const b = el('span', 'rounded-[3px] px-1 py-0.5 text-[10px] font-bold leading-none', bus);
    [b.style.background, b.style.color] = busColours(bus);
    box.append(b);
  }
  return box;
}

/** A street map with the room's pin and every bus stop. Loaded only when a room is opened. `stop` names the one to point out. */
export default function VenueMap({ at, label, stops, stop }: { at: [number, number]; label: string; stops: BusStop[]; stop: string | null }) {
  const ref = useRef<HTMLDivElement>(null);
  const markers = useRef(new Map<string, L.Marker>());
  const [lat, lng] = at;
  useEffect(() => {
    const touch = window.matchMedia?.('(hover: none)').matches ?? false;
    // On touch screens one finger scrolls the page past the map; two fingers move and zoom it.
    const map = L.map(ref.current!, { minZoom: 13, maxZoom: 19, scrollWheelZoom: false, dragging: !touch });
    const near = stops.filter((s) => s.metres <= NEAR_METRES).slice(0, 2);
    map.fitBounds(L.latLngBounds([[lat, lng], ...near.map((s) => s.at)]), { padding: [50, 50], maxZoom: 17 });
    map.attributionControl.setPrefix(false);
    // OpenStreetMap asks to be told which site its maps are on. This sends the site's address, never the page.
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: CREDIT, referrerPolicy: 'strict-origin-when-cross-origin' }).addTo(map);
    // It has no dark map, so its colours are flipped.
    if (document.documentElement.classList.contains('dark')) map.getPane('tilePane')!.style.filter = 'invert(1) hue-rotate(180deg) brightness(.9) contrast(.9)';
    markers.current = new Map(
      stops.map((s, i) => {
        const icon = el('div', 'relative size-6');
        const dot = el('span', 'absolute inset-1.5 rounded-full border-2 border-white bg-[#0078b4] shadow');
        const side = badges(s.buses);
        // Stops across the road from each other: the western one's buses go on its left, so the two don't overlap.
        const left = stops.some((o, j) => j !== i && map.distance(o.at, s.at) < 120 && (o.at[1] > s.at[1] || (o.at[1] === s.at[1] && j > i)));
        side.classList.add('absolute', 'top-1', ...(left ? ['right-6', 'justify-end'] : ['left-6']));
        icon.append(dot, side);
        const popup = el('div', 'flex flex-col gap-1.5');
        popup.append(el('b', 'text-[13px]', s.name), badges(s.buses));
        const marker = L.marker(s.at, { icon: L.divIcon({ html: icon, className: '', iconSize: [24, 24] }), title: s.name, alt: `Bus stop: ${s.name}` });
        return [s.name, marker.bindPopup(popup, { minWidth: 100 }).addTo(map)];
      }),
    );
    L.marker([lat, lng], {
      icon: L.divIcon({ html: PIN, className: '', iconSize: [30, 40], iconAnchor: [15, 40] }),
      keyboard: false,
      interactive: false,
      zIndexOffset: 1000,
    }).addTo(map);
    // The sheet slides in, so the map learns its size once it has settled.
    const resized = new ResizeObserver(() => map.invalidateSize());
    resized.observe(ref.current!);
    return () => {
      resized.disconnect();
      map.remove();
    };
  }, [lat, lng, stops]);
  useEffect(() => {
    if (!stop) return;
    markers.current.get(stop)?.openPopup();
    ref.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [stop]);
  // `isolate` keeps the map's own layers under the sheet's close button.
  return <div ref={ref} role="region" aria-label={`Map of ${label}`} className="isolate h-72 w-full shrink-0 overflow-hidden rounded-xl border border-line bg-canvas" />;
}
