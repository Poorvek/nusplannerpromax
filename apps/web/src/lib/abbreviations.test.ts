import { describe, expect, it } from 'vitest';
import { abbreviations } from './abbreviations';

describe('abbreviations', () => {
  it('gives the initials students type', () => {
    expect(abbreviations('School of Computing')).toContain('soc');
    expect(abbreviations('Faculty of Arts and Social Sciences (CHS)')).toContain('fass');
    expect(abbreviations('College of Design and Engineering')).toContain('cde');
    expect(abbreviations('NUS Business School')).toContain('biz');
  });

  it('gives each part of a degree name its own', () => {
    const a = abbreviations('Bachelor of Computing — Business Artificial Intelligence Systems');
    expect(a).toContain('bais');
    expect(abbreviations('Computer Science')).toContain('cs');
  });
});
