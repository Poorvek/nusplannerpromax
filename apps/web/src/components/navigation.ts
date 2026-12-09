import { CalendarDays, ClipboardCheck, Globe2, LayoutDashboard, LayoutGrid } from 'lucide-react';

/** The five top-level destinations. `short` is used where space is tight (the mobile tab bar). */
export const destinations = [
  { to: '/', label: 'Overview', short: 'Overview', icon: LayoutDashboard },
  { to: '/plan', label: 'Plan', short: 'Plan', icon: LayoutGrid },
  { to: '/requirements', label: 'Requirements', short: 'Degree', icon: ClipboardCheck },
  { to: '/exchange', label: 'Exchange and internships', short: 'Exchange', icon: Globe2 },
  { to: '/timeline', label: 'Timeline', short: 'Timeline', icon: CalendarDays },
] as const;
