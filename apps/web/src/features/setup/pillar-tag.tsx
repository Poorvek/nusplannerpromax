import { pillarFor, suggestedCategoryForDegree, type CurriculumData, type ResolvedDegree } from '@plannerpromax/curriculum';
import { Badge } from '@/components/ui/badge';

/** Short names for broad requirements a course only counts towards. */
const SHORT: Record<string, string> = {
  CORE: 'Major core',
  COMMON: 'Common curriculum',
  PE: 'Major elective',
  ID: 'Interdisciplinary',
  CD: 'Cross-disciplinary',
  UE: 'Unrestricted elective',
};

/** What a course does for this degree: "Clears Computing Ethics", "Clears Writing", or the broad requirement it counts towards. */
export function requirementLabel(data: CurriculumData, degree: ResolvedDegree, code: string): { text: string; clears: boolean } | null {
  const pillar = pillarFor(data, degree, code);
  if (pillar) return { text: `Clears ${pillar}`, clears: true };
  const cat = suggestedCategoryForDegree(data, degree, code);
  if (cat === 'ETH') return { text: `Clears ${degree.categories.ETH ?? 'Ethics'}`, clears: true };
  // A named common-curriculum course, such as Writing or Scientific Inquiry I.
  const group = degree.requiredCourses.find((g) => g.codes.includes(code));
  // Name the requirement only when it isn't just this course (Writing, with several options); otherwise it repeats the title.
  if (cat === 'COMMON' && group && group.codes.length > 1) return { text: `Clears ${group.name}`, clears: true };
  const short = SHORT[cat] ?? degree.categories[cat];
  return short ? { text: short, clears: false } : null;
}

/** What a course counts for in this degree. Green once ticked when it clears a named requirement. */
export function RequirementTag({ data, degree, code, on }: { data: CurriculumData; degree: ResolvedDegree; code: string; on: boolean }) {
  const label = requirementLabel(data, degree, code);
  if (!label) return null;
  return (
    <Badge tone={on && label.clears ? 'good' : 'neutral'} className="max-w-full sm:whitespace-nowrap">
      {label.text}
    </Badge>
  );
}
