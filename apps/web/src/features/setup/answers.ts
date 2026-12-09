import type { SetupAnswers } from '@plannermax/curriculum';
import { currentAcademicYearStart } from '@plannermax/nusmods';

/** Setup answers plus the fields only the wizard needs. */
export interface WizardState extends SetupAnswers {
  name: string;
  facultyId: string;
  exchangeHosts: Record<string, string>;
  /** Faculty chosen for an optional second degree, so its degree list can be filtered. */
  secondFacultyId: string;
}

export function initialAnswers(): WizardState {
  return {
    name: 'My plan',
    matricYear: currentAcademicYearStart(),
    facultyId: '',
    degreeId: '',
    secondFacultyId: '',
    combination: { secondDegree: null, secondMajors: [], minors: [], totalUnits: null },
    currentSem: 'Y1S1',
    exchangeSems: [],
    exchangeHosts: {},
    internships: [],
    history: [],
    prefer: [],
    pinned: {},
  };
}

export type Update = (change: (draft: WizardState) => void) => void;
