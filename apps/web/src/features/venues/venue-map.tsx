import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useRef } from 'react';

/** OneMap asks for this credit on every map. */
const CREDIT =
  '<img src="https://www.onemap.gov.sg/web-assets/images/logo/om_logo.png" alt="" style="display:inline;height:14px;width:14px;vertical-align:text-bottom"> <a href="https://www.onemap.gov.sg/" target="_blank" rel="noopener noreferrer">OneMap</a> &copy; contributors | <a href="https://www.sla.gov.sg/" target="_blank" rel="noopener noreferrer">Singapore Land Authority</a>';

const PIN =
  '<svg viewBox="0 0 24 32" width="30" height="40" aria-hidden="true"><path d="M12 0C5.4 0 0 5.3 0 11.9 0 20.8 12 32 12 32s12-11.2 12-20.1C24 5.3 18.6 0 12 0z" fill="var(--color-accent)" stroke="#fff" stroke-width="1.5"/><circle cx="12" cy="12" r="4.5" fill="#fff"/></svg>';

/** A small street map with one pin. Loaded only when a room is opened. */
export default function VenueMap({ at, label }: { at: [number, number]; label: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [lat, lng] = at;
  useEffect(() => {
    const touch = window.matchMedia?.('(hover: none)').matches ?? false;
    // On touch screens one finger scrolls the page past the map; two fingers zoom it.
    const map = L.map(ref.current!, { center: [lat, lng], zoom: 17, minZoom: 13, maxZoom: 19, scrollWheelZoom: false, dragging: !touch });
    map.attributionControl.setPrefix(false);
    const style = document.documentElement.classList.contains('dark') ? 'Night' : 'Default';
    L.tileLayer(`https://www.onemap.gov.sg/maps/tiles/${style}/{z}/{x}/{y}.png`, { detectRetina: true, minZoom: 13, maxZoom: 19, attribution: CREDIT }).addTo(map);
    L.marker([lat, lng], { icon: L.divIcon({ html: PIN, className: '', iconSize: [30, 40], iconAnchor: [15, 40] }), keyboard: false, interactive: false }).addTo(map);
    // The sheet slides in, so the map learns its size once it has settled.
    const resized = new ResizeObserver(() => map.invalidateSize());
    resized.observe(ref.current!);
    return () => {
      resized.disconnect();
      map.remove();
    };
  }, [lat, lng]);
  // `isolate` keeps the map's own layers under the sheet's close button.
  return <div ref={ref} role="region" aria-label={`Map of ${label}`} className="isolate h-56 w-full overflow-hidden rounded-xl border border-line bg-canvas" />;
}
