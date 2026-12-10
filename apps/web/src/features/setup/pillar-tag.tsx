import { pillarFor, requiredCategory, type CurriculumData, type ResolvedDegree } from '@plannerpromax/curriculum';
import { Badge } from '@/components/ui/badge';

/** Says which General Education pillar a course clears, e.g. "Clears Digital Literacy". */
export function PillarTag({ pillar }: { pillar: string | null }) {
  if (!pillar) return null;
  return <span className="ml-1.5 inline-flex whitespace-nowrap rounded-full bg-good-soft px-2 py-0.5 align-middle text-[11px] font-medium text-good">Clears {pillar}</span>;
}

/** Short names for the requirement a course counts towards. */
const SHORT: Record<string, string> = {
  CORE: 'Major',
  PE: 'Major elective',
  COMMON: 'Common curriculum',
  UE: 'Unrestricted elective',
  ID: 'Interdisciplinary',
  CD: 'Cross-disciplinary',
  ETH: 'Ethics',
};

/** What a course counts for in this degree: the pillar it clears, or its requirement. Green once ticked. */
export function RequirementTag({ data, degree, code, on }: { data: CurriculumData; degree: ResolvedDegree; code: string; on: boolean }) {
  const pillar = pillarFor(data, degree, code);
  const cat = requiredCategory(data, degree, code).category;
  const label = pillar ? `Clears ${pillar}` : (SHORT[cat] ?? degree.categories[cat]?.replace(/^GE · /, ''));
  if (!label) return null;
  return (
    <Badge tone={on && pillar ? 'good' : 'neutral'} className="whitespace-nowrap">
      {label}
    </Badge>
  );
}
