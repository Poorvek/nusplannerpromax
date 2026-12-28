import { ClipboardCheck, Compass, Globe2, Home, LayoutGrid, Settings } from 'lucide-react';

/** The five top-level destinations. `short` is used where space is tight (the dock). */
export const destinations = [
  { to: '/', label: 'Home', short: 'Home', icon: Home },
  { to: '/plan', label: 'Plan', short: 'Plan', icon: LayoutGrid },
  { to: '/requirements', label: 'Degree', short: 'Degree', icon: ClipboardCheck },
  { to: '/exchange', label: 'Exchange and internships', short: 'Exchange', icon: Globe2 },
  { to: '/explore', label: 'Explore', short: 'Explore', icon: Compass },
] as const;

/** The dock and the compact menu also hold Settings, at the end. The sidebar lists it separately, lower down. */
export const dockPages = [...destinations, { to: '/settings', label: 'Settings and data', short: 'Settings', icon: Settings }] as const;
