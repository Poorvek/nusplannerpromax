const SMALL = new Set(['of', 'and', 'the', 'in', 'for', 'with', 'on', 'a', 'an']);

/** Common short names students use that initials alone don't give. */
const ALIASES: Record<string, string[]> = {
  'NUS Business School': ['biz', 'bba'],
  'Yong Loo Lin School of Medicine': ['med', 'medicine', 'yll'],
  'Faculty of Science': ['sci', 'science'],
  'Faculty of Dentistry': ['dent'],
  'Yong Siew Toh Conservatory of Music': ['ystcm', 'yst', 'music'],
  'Alice Lee Centre for Nursing Studies': ['nursing'],
};

/**
 * Abbreviations a student might type for a name, lower case.
 * "School of Computing" gives soc and sc. Each part of "Bachelor of Computing — Business AI Systems" gets its own.
 */
export function abbreviations(name: string): string[] {
  const out = new Set<string>();
  const parts = [name, ...name.split(/\s+[—–:-]\s+|[()]/)];
  for (const part of parts) {
    const words = part.match(/[A-Za-z][A-Za-z']*/g) ?? [];
    if (words.length < 2) continue;
    out.add(words.map((w) => w[0]).join('').toLowerCase());
    out.add(
      words
        .filter((w) => !SMALL.has(w.toLowerCase()))
        .map((w) => w[0])
        .join('')
        .toLowerCase(),
    );
  }
  for (const [full, short] of Object.entries(ALIASES)) if (name.includes(full)) short.forEach((s) => out.add(s));
  return [...out].filter((a) => a.length >= 2);
}
