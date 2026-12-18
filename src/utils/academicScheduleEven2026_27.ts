import { ReminderItem } from '../types';

export type AcademicEventCategory = 'MILESTONE' | 'MEETING_AUDIT' | 'HOLIDAY';
export type AcademicYearTag = 'II_YEAR' | 'III_YEAR' | 'IV_YEAR_PG';

export interface CombinedAcademicDateEntry {
  id: string;
  date: string; // YYYY-MM-DD
  endDate?: string; // YYYY-MM-DD (inclusive end date for multi-day periods)
  title: string;
  category: AcademicEventCategory;
  yearTags: AcademicYearTag[];
  yearScopeLabel: string;
  isRegularSaturdayHoliday?: boolean;
  mergedFromCount: number;
  notes: string;
}

export const RAW_THREE_SCHEDULE_COUNT = 131; // 47 (II Yr) + 47 (III Yr) + 37 (IV Yr & II PG)

export const ACADEMIC_YEAR_LABELS: Record<AcademicYearTag, string> = {
  II_YEAR: 'II Year B.E/B.Tech',
  III_YEAR: 'III Year B.E/B.Tech',
  IV_YEAR_PG: 'IV Year B.E/B.Tech & II M.E/M.Tech/MBA'
};

export const ACADEMIC_CATEGORY_LABELS: Record<AcademicEventCategory, string> = {
  MILESTONE: 'Milestones & Exams',
  MEETING_AUDIT: 'Meetings & Audits',
  HOLIDAY: 'Holidays'
};

/**
 * Combined, deduplicated Even Semester 2026–2027 Academic Schedule for
 * Sasurie College of Engineering (Autonomous) across all 3 official schedules:
 *  - II Year B.E / B.Tech (IV Sem)
 *  - III Year B.E / B.Tech (VI Sem)
 *  - IV Year B.E / B.Tech & II Year M.E / M.Tech / MBA
 *
 * All cross-schedule duplicates (holidays, shared exams, audits, meetings) and
 * exact same-date entries are merged into 57 non-repeating date entries.
 */
export const COMBINED_EVEN_SEM_2026_27_DATES: CombinedAcademicDateEntry[] = [
  // ======================== DECEMBER 2026 ========================
  {
    id: 'REM_ACAD_2627_20261202_20261205_REG_IV',
    date: '2026-12-02',
    endDate: '2026-12-05',
    title: 'Course Registration (IV Yr & II M.E/MBA)',
    category: 'MILESTONE',
    yearTags: ['IV_YEAR_PG'],
    yearScopeLabel: 'IV Year B.E/B.Tech & II M.E/M.Tech/MBA',
    mergedFromCount: 1,
    notes: 'Sasurie Even Sem 2026–27 · Course Registration for Final Year UG & II Year PG (02.12.2026 – 05.12.2026).'
  },
  {
    id: 'REM_ACAD_2627_20261212_HOL_SAT',
    date: '2026-12-12',
    title: 'College Holiday (2nd Saturday)',
    category: 'HOLIDAY',
    yearTags: ['II_YEAR', 'III_YEAR', 'IV_YEAR_PG'],
    yearScopeLabel: 'All Years (II, III, IV UG & II PG)',
    isRegularSaturdayHoliday: true,
    mergedFromCount: 3,
    notes: 'Sasurie Even Sem 2026–27 Holiday · 12.12.2026 (Saturday) across II, III, IV B.E/B.Tech & II M.E/M.Tech/MBA.'
  },
  {
    id: 'REM_ACAD_2627_20261221_COMMENCE_IV',
    date: '2026-12-21',
    title: 'Commencement of Classes (IV Yr & II M.E/MBA)',
    category: 'MILESTONE',
    yearTags: ['IV_YEAR_PG'],
    yearScopeLabel: 'IV Year B.E/B.Tech & II M.E/M.Tech/MBA',
    mergedFromCount: 1,
    notes: 'Sasurie Even Sem 2026–27 · Commencement of Classes for IV Year B.E/B.Tech & II Year M.E/M.Tech/MBA (21.12.2026).'
  },
  {
    id: 'REM_ACAD_2627_20261222_20261223_CCM1_IV',
    date: '2026-12-22',
    endDate: '2026-12-23',
    title: 'Class Committee Meeting I (IV Yr & II M.E/MBA)',
    category: 'MEETING_AUDIT',
    yearTags: ['IV_YEAR_PG'],
    yearScopeLabel: 'IV Year B.E/B.Tech & II M.E/M.Tech/MBA',
    mergedFromCount: 1,
    notes: 'Sasurie Even Sem 2026–27 · Class Committee Meeting Round I for IV Year UG & II Year PG (22.12.2026 – 23.12.2026).'
  },
  {
    id: 'REM_ACAD_2627_20261225_CHRISTMAS',
    date: '2026-12-25',
    title: 'Christmas Holiday',
    category: 'HOLIDAY',
    yearTags: ['II_YEAR', 'III_YEAR', 'IV_YEAR_PG'],
    yearScopeLabel: 'All Years (II, III, IV UG & II PG)',
    mergedFromCount: 3,
    notes: 'Sasurie Even Sem 2026–27 Holiday · Christmas (25.12.2026, Friday) across all years.'
  },
  {
    id: 'REM_ACAD_2627_20261226_HOL_SAT',
    date: '2026-12-26',
    title: 'College Holiday (4th Saturday)',
    category: 'HOLIDAY',
    yearTags: ['II_YEAR', 'III_YEAR', 'IV_YEAR_PG'],
    yearScopeLabel: 'All Years (II, III, IV UG & II PG)',
    isRegularSaturdayHoliday: true,
    mergedFromCount: 3,
    notes: 'Sasurie Even Sem 2026–27 Holiday · 26.12.2026 (4th Saturday) across all years.'
  },
  {
    id: 'REM_ACAD_2627_20261228_COMMENCE_II',
    date: '2026-12-28',
    title: 'Commencement of Regular Classes (II Year)',
    category: 'MILESTONE',
    yearTags: ['II_YEAR'],
    yearScopeLabel: 'II Year B.E/B.Tech',
    mergedFromCount: 1,
    notes: 'Sasurie Even Sem 2026–27 · Commencement of Regular Classes for II Year B.E/B.Tech (28.12.2026).'
  },
  {
    id: 'REM_ACAD_2627_20261228_20261231_REG_II',
    date: '2026-12-28',
    endDate: '2026-12-31',
    title: 'Course Registration – IV Sem (II Year)',
    category: 'MILESTONE',
    yearTags: ['II_YEAR'],
    yearScopeLabel: 'II Year B.E/B.Tech',
    mergedFromCount: 1,
    notes: 'Sasurie Even Sem 2026–27 · IV Semester Course Registration for II Year B.E/B.Tech (28.12.2026 – 31.12.2026).'
  },

  // ======================== JANUARY 2027 ========================
  {
    id: 'REM_ACAD_2627_20270101_NEW_YEAR',
    date: '2027-01-01',
    title: 'New Year Holiday',
    category: 'HOLIDAY',
    yearTags: ['II_YEAR', 'III_YEAR', 'IV_YEAR_PG'],
    yearScopeLabel: 'All Years (II, III, IV UG & II PG)',
    mergedFromCount: 3,
    notes: 'Sasurie Even Sem 2026–27 Holiday · New Year (01.01.2027, Friday) across all years.'
  },
  {
    id: 'REM_ACAD_2627_20270102_HOL_SAT',
    date: '2027-01-02',
    title: 'College Holiday (Saturday)',
    category: 'HOLIDAY',
    yearTags: ['II_YEAR', 'III_YEAR', 'IV_YEAR_PG'],
    yearScopeLabel: 'All Years (II, III, IV UG & II PG)',
    isRegularSaturdayHoliday: true,
    mergedFromCount: 3,
    notes: 'Sasurie Even Sem 2026–27 Holiday · 02.01.2027 (Saturday) across all years.'
  },
  {
    id: 'REM_ACAD_2627_20270104_COMMENCE_III',
    date: '2027-01-04',
    title: 'Commencement of Regular Classes (III Year)',
    category: 'MILESTONE',
    yearTags: ['III_YEAR'],
    yearScopeLabel: 'III Year B.E/B.Tech',
    mergedFromCount: 1,
    notes: 'Sasurie Even Sem 2026–27 · Commencement of Regular Classes for III Year B.E/B.Tech (04.01.2027).'
  },
  {
    id: 'REM_ACAD_2627_20270104_20270106_COORD_PROJ1',
    date: '2027-01-04',
    endDate: '2027-01-06',
    title: 'Course Coordinators Mtg I (II & III Yr) + Project Review I (IV Yr & PG)',
    category: 'MEETING_AUDIT',
    yearTags: ['II_YEAR', 'III_YEAR', 'IV_YEAR_PG'],
    yearScopeLabel: 'All Years (II, III, IV UG & II PG)',
    mergedFromCount: 3,
    notes: 'Combined dates (04.01.2027 – 06.01.2027): Course Coordinators Meeting Round I (II & III Year) & Project Work/Internship Review I (IV Year & II M.E/M.Tech/MBA).'
  },
  {
    id: 'REM_ACAD_2627_20270104_20270107_REG_III',
    date: '2027-01-04',
    endDate: '2027-01-07',
    title: 'Course Registration – VI Sem (III Year)',
    category: 'MILESTONE',
    yearTags: ['III_YEAR'],
    yearScopeLabel: 'III Year B.E/B.Tech',
    mergedFromCount: 1,
    notes: 'Sasurie Even Sem 2026–27 · VI Semester Course Registration for III Year B.E/B.Tech (04.01.2027 – 07.01.2027).'
  },
  {
    id: 'REM_ACAD_2627_20270104_20270109_BLOCK_TEACHING',
    date: '2027-01-04',
    endDate: '2027-01-09',
    title: 'Block Teaching – MNC, MCC, OCC, TS (II & III Year)',
    category: 'MILESTONE',
    yearTags: ['II_YEAR', 'III_YEAR'],
    yearScopeLabel: 'II & III Year B.E/B.Tech',
    mergedFromCount: 2,
    notes: 'Sasurie Even Sem 2026–27 · Block Teaching (MNC, MCC, OCC, TS, etc.) for II & III Year B.E/B.Tech (04.01.2027 – 09.01.2027).'
  },
  {
    id: 'REM_ACAD_2627_20270113_20270117_PONGAL',
    date: '2027-01-13',
    endDate: '2027-01-17',
    title: 'Pongal Holidays',
    category: 'HOLIDAY',
    yearTags: ['II_YEAR', 'III_YEAR', 'IV_YEAR_PG'],
    yearScopeLabel: 'All Years (II, III, IV UG & II PG)',
    mergedFromCount: 3,
    notes: 'Sasurie Even Sem 2026–27 Holiday · Pongal Holidays (13.01.2027 – 17.01.2027, Wed–Sun) across all years.'
  },
  {
    id: 'REM_ACAD_2627_20270121_20270123_CCM2_IV',
    date: '2027-01-21',
    endDate: '2027-01-23',
    title: 'Class Committee Meeting II (IV Yr & II M.E/MBA)',
    category: 'MEETING_AUDIT',
    yearTags: ['IV_YEAR_PG'],
    yearScopeLabel: 'IV Year B.E/B.Tech & II M.E/M.Tech/MBA',
    mergedFromCount: 1,
    notes: 'Sasurie Even Sem 2026–27 · Class Committee Meeting Round II for IV Year UG & II Year PG (21.01.2027 – 23.01.2027).'
  },
  {
    id: 'REM_ACAD_2627_20270122_THAIPUSAM',
    date: '2027-01-22',
    title: 'Thaipusam Holiday',
    category: 'HOLIDAY',
    yearTags: ['II_YEAR', 'III_YEAR', 'IV_YEAR_PG'],
    yearScopeLabel: 'All Years (II, III, IV UG & II PG)',
    mergedFromCount: 3,
    notes: 'Sasurie Even Sem 2026–27 Holiday · Thaipusam (22.01.2027, Friday) across all years.'
  },
  {
    id: 'REM_ACAD_2627_20270125_20270129_CCM1_II_III',
    date: '2027-01-25',
    endDate: '2027-01-29',
    title: 'Class Committee Meeting I (II & III Year)',
    category: 'MEETING_AUDIT',
    yearTags: ['II_YEAR', 'III_YEAR'],
    yearScopeLabel: 'II & III Year B.E/B.Tech',
    mergedFromCount: 2,
    notes: 'Sasurie Even Sem 2026–27 · Class Committee Meeting Round I for II & III Year B.E/B.Tech (25.01.2027 – 29.01.2027).'
  },
  {
    id: 'REM_ACAD_2627_20270126_REPUBLIC_DAY',
    date: '2027-01-26',
    title: 'Republic Day Holiday',
    category: 'HOLIDAY',
    yearTags: ['II_YEAR', 'III_YEAR', 'IV_YEAR_PG'],
    yearScopeLabel: 'All Years (II, III, IV UG & II PG)',
    mergedFromCount: 3,
    notes: 'Sasurie Even Sem 2026–27 Holiday · Republic Day (26.01.2027, Tuesday) across all years.'
  },

  // ======================== FEBRUARY 2027 ========================
  {
    id: 'REM_ACAD_2627_20270203_20270205_CCM3_IV',
    date: '2027-02-03',
    endDate: '2027-02-05',
    title: 'Class Committee Meeting III (IV Yr & II M.E/MBA)',
    category: 'MEETING_AUDIT',
    yearTags: ['IV_YEAR_PG'],
    yearScopeLabel: 'IV Year B.E/B.Tech & II M.E/M.Tech/MBA',
    mergedFromCount: 1,
    notes: 'Sasurie Even Sem 2026–27 · Class Committee Meeting Round III for IV Year UG & II Year PG (03.02.2027 – 05.02.2027).'
  },
  {
    id: 'REM_ACAD_2627_20270208_20270210_PROJ_REV2',
    date: '2027-02-08',
    endDate: '2027-02-10',
    title: 'Project Work / Internship Review II (IV Yr & II PG)',
    category: 'MEETING_AUDIT',
    yearTags: ['IV_YEAR_PG'],
    yearScopeLabel: 'IV Year B.E/B.Tech & II M.E/M.Tech/MBA',
    mergedFromCount: 1,
    notes: 'Sasurie Even Sem 2026–27 · Project Work / Internship Review II for IV Year UG & II Year PG (08.02.2027 – 10.02.2027).'
  },
  {
    id: 'REM_ACAD_2627_20270213_HOL_SAT',
    date: '2027-02-13',
    title: 'College Holiday (2nd Saturday)',
    category: 'HOLIDAY',
    yearTags: ['II_YEAR', 'III_YEAR', 'IV_YEAR_PG'],
    yearScopeLabel: 'All Years (II, III, IV UG & II PG)',
    isRegularSaturdayHoliday: true,
    mergedFromCount: 3,
    notes: 'Sasurie Even Sem 2026–27 Holiday · 13.02.2027 (2nd Saturday) across all years.'
  },
  {
    id: 'REM_ACAD_2627_20270222_20270224_COORD2_II_III',
    date: '2027-02-22',
    endDate: '2027-02-24',
    title: 'Course Coordinators Meeting II (II & III Year)',
    category: 'MEETING_AUDIT',
    yearTags: ['II_YEAR', 'III_YEAR'],
    yearScopeLabel: 'II & III Year B.E/B.Tech',
    mergedFromCount: 2,
    notes: 'Sasurie Even Sem 2026–27 · Course Coordinators Meeting Round II for II & III Year B.E/B.Tech (22.02.2027 – 24.02.2027).'
  },
  {
    id: 'REM_ACAD_2627_20270224_20270226_CCM2_II_III',
    date: '2027-02-24',
    endDate: '2027-02-26',
    title: 'Class Committee Meeting II (II & III Year)',
    category: 'MEETING_AUDIT',
    yearTags: ['II_YEAR', 'III_YEAR'],
    yearScopeLabel: 'II & III Year B.E/B.Tech',
    mergedFromCount: 2,
    notes: 'Sasurie Even Sem 2026–27 · Class Committee Meeting Round II for II & III Year B.E/B.Tech (24.02.2027 – 26.02.2027).'
  },
  {
    id: 'REM_ACAD_2627_20270226_CIAT1_QP',
    date: '2027-02-26',
    title: 'CIAT – I Question Paper Submission (II & III Year)',
    category: 'MILESTONE',
    yearTags: ['II_YEAR', 'III_YEAR'],
    yearScopeLabel: 'II & III Year B.E/B.Tech',
    mergedFromCount: 2,
    notes: 'Sasurie Even Sem 2026–27 · CIAT – I Question Paper Submission for II & III Year B.E/B.Tech (26.02.2027).'
  },
  {
    id: 'REM_ACAD_2627_20270227_HOL_SAT',
    date: '2027-02-27',
    title: 'College Holiday (4th Saturday)',
    category: 'HOLIDAY',
    yearTags: ['II_YEAR', 'III_YEAR', 'IV_YEAR_PG'],
    yearScopeLabel: 'All Years (II, III, IV UG & II PG)',
    isRegularSaturdayHoliday: true,
    mergedFromCount: 3,
    notes: 'Sasurie Even Sem 2026–27 Holiday · 27.02.2027 (4th Saturday) across all years.'
  },

  // ======================== MARCH 2027 ========================
  {
    id: 'REM_ACAD_2627_20270303_20270305_PROJ_REV3',
    date: '2027-03-03',
    endDate: '2027-03-05',
    title: 'Project Work / Internship Review III (IV Yr & II PG)',
    category: 'MEETING_AUDIT',
    yearTags: ['IV_YEAR_PG'],
    yearScopeLabel: 'IV Year B.E/B.Tech & II M.E/M.Tech/MBA',
    mergedFromCount: 1,
    notes: 'Sasurie Even Sem 2026–27 · Project Work / Internship Review III for IV Year UG & II Year PG (03.03.2027 – 05.03.2027).'
  },
  {
    id: 'REM_ACAD_2627_20270305_20270308_CIAT1_EXAM',
    date: '2027-03-05',
    endDate: '2027-03-08',
    title: 'CIAT – I Exam (2.5 Units, 60 Marks) (II & III Year)',
    category: 'MILESTONE',
    yearTags: ['II_YEAR', 'III_YEAR'],
    yearScopeLabel: 'II & III Year B.E/B.Tech',
    mergedFromCount: 2,
    notes: 'Sasurie Even Sem 2026–27 · CIAT – I Examination (2.5 Units, 60 Marks) for II & III Year B.E/B.Tech (05.03.2027 – 08.03.2027).'
  },
  {
    id: 'REM_ACAD_2627_20270310_RAMZAN',
    date: '2027-03-10',
    title: 'Ramzan Holiday',
    category: 'HOLIDAY',
    yearTags: ['II_YEAR', 'III_YEAR', 'IV_YEAR_PG'],
    yearScopeLabel: 'All Years (II, III, IV UG & II PG)',
    mergedFromCount: 3,
    notes: 'Sasurie Even Sem 2026–27 Holiday · Ramzan (10.03.2027, Wednesday) across all years.'
  },
  {
    id: 'REM_ACAD_2627_20270311_CIAT1_MARKS',
    date: '2027-03-11',
    title: 'CIAT – I Marks Entry Submission (II & III Year)',
    category: 'MILESTONE',
    yearTags: ['II_YEAR', 'III_YEAR'],
    yearScopeLabel: 'II & III Year B.E/B.Tech',
    mergedFromCount: 2,
    notes: 'Sasurie Even Sem 2026–27 · CIAT – I Marks Entry Submission for II & III Year B.E/B.Tech (11.03.2027).'
  },
  {
    id: 'REM_ACAD_2627_20270312_CIAT1_COE',
    date: '2027-03-12',
    title: 'Consolidated CIAT I Marks Submission – CoE (II & III Year)',
    category: 'MILESTONE',
    yearTags: ['II_YEAR', 'III_YEAR'],
    yearScopeLabel: 'II & III Year B.E/B.Tech',
    mergedFromCount: 2,
    notes: 'Sasurie Even Sem 2026–27 · Submission of Consolidated CIAT I Internal Marks to CoE Office (II & III Year, 12.03.2027).'
  },
  {
    id: 'REM_ACAD_2627_20270313_HOL_SAT',
    date: '2027-03-13',
    title: 'College Holiday (2nd Saturday)',
    category: 'HOLIDAY',
    yearTags: ['II_YEAR', 'III_YEAR', 'IV_YEAR_PG'],
    yearScopeLabel: 'All Years (II, III, IV UG & II PG)',
    isRegularSaturdayHoliday: true,
    mergedFromCount: 3,
    notes: 'Sasurie Even Sem 2026–27 Holiday · 13.03.2027 (2nd Saturday) across all years.'
  },
  {
    id: 'REM_ACAD_2627_20270322_20270330_IQAC1',
    date: '2027-03-22',
    endDate: '2027-03-30',
    title: 'IQAC Audit – Round I (All Years)',
    category: 'MEETING_AUDIT',
    yearTags: ['II_YEAR', 'III_YEAR', 'IV_YEAR_PG'],
    yearScopeLabel: 'All Years (II, III, IV UG & II PG)',
    mergedFromCount: 3,
    notes: 'Sasurie Even Sem 2026–27 · IQAC Audit Round I (22.03.2027 – 30.03.2027) across II, III, IV B.E/B.Tech & II M.E/M.Tech/MBA.'
  },
  {
    id: 'REM_ACAD_2627_20270325_PROJ_REPORT',
    date: '2027-03-25',
    title: 'Project Report Submission (IV Yr & II M.E/MBA)',
    category: 'MILESTONE',
    yearTags: ['IV_YEAR_PG'],
    yearScopeLabel: 'IV Year B.E/B.Tech & II M.E/M.Tech/MBA',
    mergedFromCount: 1,
    notes: 'Sasurie Even Sem 2026–27 · Project Report Submission for IV Year B.E/B.Tech & II Year M.E/M.Tech/MBA (25.03.2027).'
  },
  {
    id: 'REM_ACAD_2627_20270326_GOOD_FRIDAY',
    date: '2027-03-26',
    title: 'Good Friday Holiday',
    category: 'HOLIDAY',
    yearTags: ['II_YEAR', 'III_YEAR', 'IV_YEAR_PG'],
    yearScopeLabel: 'All Years (II, III, IV UG & II PG)',
    mergedFromCount: 3,
    notes: 'Sasurie Even Sem 2026–27 Holiday · Good Friday (26.03.2027, Friday) across all years.'
  },
  {
    id: 'REM_ACAD_2627_20270327_HOL_SAT',
    date: '2027-03-27',
    title: 'College Holiday (4th Saturday)',
    category: 'HOLIDAY',
    yearTags: ['II_YEAR', 'III_YEAR', 'IV_YEAR_PG'],
    yearScopeLabel: 'All Years (II, III, IV UG & II PG)',
    isRegularSaturdayHoliday: true,
    mergedFromCount: 3,
    notes: 'Sasurie Even Sem 2026–27 Holiday · 27.03.2027 (4th Saturday) across all years.'
  },

  // ======================== APRIL 2027 ========================
  {
    id: 'REM_ACAD_2627_20270401_20270403_COORD3_II_III',
    date: '2027-04-01',
    endDate: '2027-04-03',
    title: 'Course Coordinators Meeting III (II & III Year)',
    category: 'MEETING_AUDIT',
    yearTags: ['II_YEAR', 'III_YEAR'],
    yearScopeLabel: 'II & III Year B.E/B.Tech',
    mergedFromCount: 2,
    notes: 'Sasurie Even Sem 2026–27 · Course Coordinators Meeting Round III for II & III Year B.E/B.Tech (01.04.2027 – 03.04.2027).'
  },
  {
    id: 'REM_ACAD_2627_20270406_LWD_IV',
    date: '2027-04-06',
    title: 'Last Working Day (IV Yr & II M.E/MBA)',
    category: 'MILESTONE',
    yearTags: ['IV_YEAR_PG'],
    yearScopeLabel: 'IV Year B.E/B.Tech & II M.E/M.Tech/MBA',
    mergedFromCount: 1,
    notes: 'Sasurie Even Sem 2026–27 · Last Working Day for IV Year B.E/B.Tech & II Year M.E/M.Tech/MBA (06.04.2027).'
  },
  {
    id: 'REM_ACAD_2627_20270407_TELUGU_NY',
    date: '2027-04-07',
    title: 'Telugu New Year Holiday',
    category: 'HOLIDAY',
    yearTags: ['II_YEAR', 'III_YEAR', 'IV_YEAR_PG'],
    yearScopeLabel: 'All Years (II, III, IV UG & II PG)',
    mergedFromCount: 3,
    notes: 'Sasurie Even Sem 2026–27 Holiday · Telugu New Year (07.04.2027, Wednesday) across all years.'
  },
  {
    id: 'REM_ACAD_2627_20270410_HOL_SAT',
    date: '2027-04-10',
    title: 'College Holiday (2nd Saturday)',
    category: 'HOLIDAY',
    yearTags: ['II_YEAR', 'III_YEAR', 'IV_YEAR_PG'],
    yearScopeLabel: 'All Years (II, III, IV UG & II PG)',
    isRegularSaturdayHoliday: true,
    mergedFromCount: 3,
    notes: 'Sasurie Even Sem 2026–27 Holiday · 10.04.2027 (2nd Saturday) across all years.'
  },
  {
    id: 'REM_ACAD_2627_20270412_20270413_VIVA_IV',
    date: '2027-04-12',
    endDate: '2027-04-13',
    title: 'End Sem Project Viva – Voce (IV Yr & II PG)',
    category: 'MILESTONE',
    yearTags: ['IV_YEAR_PG'],
    yearScopeLabel: 'IV Year B.E/B.Tech & II M.E/M.Tech/MBA',
    mergedFromCount: 1,
    notes: 'Sasurie Even Sem 2026–27 · End Semester Project Viva – Voce for IV Year UG & II Year PG (12.04.2027 – 13.04.2027).'
  },
  {
    id: 'REM_ACAD_2627_20270414_TAMIL_NY_AMBEDKAR',
    date: '2027-04-14',
    title: "Tamil New Year & Dr. B.R. Ambedkar's Birthday",
    category: 'HOLIDAY',
    yearTags: ['II_YEAR', 'III_YEAR', 'IV_YEAR_PG'],
    yearScopeLabel: 'All Years (II, III, IV UG & II PG)',
    mergedFromCount: 3,
    notes: "Sasurie Even Sem 2026–27 Holiday · Tamil New Year & Dr. B.R. Ambedkar's Birthday (14.04.2027, Wednesday) across all years."
  },
  {
    id: 'REM_ACAD_2627_20270415_20270417_CCM3_II_III',
    date: '2027-04-15',
    endDate: '2027-04-17',
    title: 'Class Committee Meeting III (II & III Year)',
    category: 'MEETING_AUDIT',
    yearTags: ['II_YEAR', 'III_YEAR'],
    yearScopeLabel: 'II & III Year B.E/B.Tech',
    mergedFromCount: 2,
    notes: 'Sasurie Even Sem 2026–27 · Class Committee Meeting Round III for II & III Year B.E/B.Tech (15.04.2027 – 17.04.2027).'
  },
  {
    id: 'REM_ACAD_2627_20270419_MAHAVEER',
    date: '2027-04-19',
    title: 'Mahaveer Jayanthi Holiday',
    category: 'HOLIDAY',
    yearTags: ['II_YEAR', 'III_YEAR', 'IV_YEAR_PG'],
    yearScopeLabel: 'All Years (II, III, IV UG & II PG)',
    mergedFromCount: 3,
    notes: 'Sasurie Even Sem 2026–27 Holiday · Mahaveer Jayanthi (19.04.2027, Monday) across all years.'
  },
  {
    id: 'REM_ACAD_2627_20270424_HOL_SAT',
    date: '2027-04-24',
    title: 'College Holiday (4th Saturday)',
    category: 'HOLIDAY',
    yearTags: ['II_YEAR', 'III_YEAR', 'IV_YEAR_PG'],
    yearScopeLabel: 'All Years (II, III, IV UG & II PG)',
    isRegularSaturdayHoliday: true,
    mergedFromCount: 3,
    notes: 'Sasurie Even Sem 2026–27 Holiday · 24.04.2027 (4th Saturday) across all years.'
  },
  {
    id: 'REM_ACAD_2627_20270426_20270430_MODEL_LAB',
    date: '2027-04-26',
    endDate: '2027-04-30',
    title: 'Model Lab (II & III Year)',
    category: 'MILESTONE',
    yearTags: ['II_YEAR', 'III_YEAR'],
    yearScopeLabel: 'II & III Year B.E/B.Tech',
    mergedFromCount: 2,
    notes: 'Sasurie Even Sem 2026–27 · Model Laboratory for II & III Year B.E/B.Tech (26.04.2027 – 30.04.2027).'
  },

  // ======================== MAY 2027 ========================
  {
    id: 'REM_ACAD_2627_20270501_MAY_DAY',
    date: '2027-05-01',
    title: 'May Day Holiday',
    category: 'HOLIDAY',
    yearTags: ['II_YEAR', 'III_YEAR', 'IV_YEAR_PG'],
    yearScopeLabel: 'All Years (II, III, IV UG & II PG)',
    mergedFromCount: 3,
    notes: 'Sasurie Even Sem 2026–27 Holiday · May Day (01.05.2027, Saturday) across all years.'
  },
  {
    id: 'REM_ACAD_2627_20270506_CIAT2_QP',
    date: '2027-05-06',
    title: 'CIAT – II Question Paper Submission (II & III Year)',
    category: 'MILESTONE',
    yearTags: ['II_YEAR', 'III_YEAR'],
    yearScopeLabel: 'II & III Year B.E/B.Tech',
    mergedFromCount: 2,
    notes: 'Sasurie Even Sem 2026–27 · CIAT – II Question Paper Submission for II & III Year B.E/B.Tech (06.05.2027).'
  },
  {
    id: 'REM_ACAD_2627_20270511_20270513_CIAT2_EXAM',
    date: '2027-05-11',
    endDate: '2027-05-13',
    title: 'CIAT – II Exam (2.5 Units, 60 Marks) (II & III Year)',
    category: 'MILESTONE',
    yearTags: ['II_YEAR', 'III_YEAR'],
    yearScopeLabel: 'II & III Year B.E/B.Tech',
    mergedFromCount: 2,
    notes: 'Sasurie Even Sem 2026–27 · CIAT – II Examination (2.5 Units, 60 Marks) for II & III Year B.E/B.Tech (11.05.2027 – 13.05.2027).'
  },
  {
    id: 'REM_ACAD_2627_20270515_LWD_CIAT2_COE',
    date: '2027-05-15',
    title: 'Last Working Day & Consolidated CIAT II Marks – CoE (II & III Year)',
    category: 'MILESTONE',
    yearTags: ['II_YEAR', 'III_YEAR'],
    yearScopeLabel: 'II & III Year B.E/B.Tech',
    mergedFromCount: 4,
    notes: 'Combined dates (15.05.2027): Last Working Day + Submission of Consolidated CIAT II Internal Marks to CoE Office for II & III Year B.E/B.Tech.'
  },
  {
    id: 'REM_ACAD_2627_20270517_ATTENDANCE_COE',
    date: '2027-05-17',
    title: 'Submission of Attendance – CoE Office (II & III Year)',
    category: 'MILESTONE',
    yearTags: ['II_YEAR', 'III_YEAR'],
    yearScopeLabel: 'II & III Year B.E/B.Tech',
    mergedFromCount: 2,
    notes: 'Sasurie Even Sem 2026–27 · Submission of Attendance to CoE Office for II & III Year B.E/B.Tech (17.05.2027).'
  },
  {
    id: 'REM_ACAD_2627_20270517_20270521_PRAC_EXAM',
    date: '2027-05-17',
    endDate: '2027-05-21',
    title: 'End Semester Practical Exam (II & III Year)',
    category: 'MILESTONE',
    yearTags: ['II_YEAR', 'III_YEAR'],
    yearScopeLabel: 'II & III Year B.E/B.Tech',
    mergedFromCount: 2,
    notes: 'Sasurie Even Sem 2026–27 · End Semester Practical Examinations for II & III Year B.E/B.Tech (17.05.2027 – 21.05.2027).'
  },
  {
    id: 'REM_ACAD_2627_20270519_20270521_IQAC2_IV',
    date: '2027-05-19',
    endDate: '2027-05-21',
    title: 'IQAC Audit – Round II (IV Yr & II M.E/MBA)',
    category: 'MEETING_AUDIT',
    yearTags: ['IV_YEAR_PG'],
    yearScopeLabel: 'IV Year B.E/B.Tech & II M.E/M.Tech/MBA',
    mergedFromCount: 1,
    notes: 'Sasurie Even Sem 2026–27 · IQAC Audit Round II for IV Year B.E/B.Tech & II Year M.E/M.Tech/MBA (19.05.2027 – 21.05.2027).'
  },
  {
    id: 'REM_ACAD_2627_20270522_HOL_SAT',
    date: '2027-05-22',
    title: 'College Holiday (4th Saturday)',
    category: 'HOLIDAY',
    yearTags: ['II_YEAR', 'III_YEAR', 'IV_YEAR_PG'],
    yearScopeLabel: 'All Years (II, III, IV UG & II PG)',
    isRegularSaturdayHoliday: true,
    mergedFromCount: 3,
    notes: 'Sasurie Even Sem 2026–27 Holiday · 22.05.2027 (4th Saturday) across all years.'
  },
  {
    id: 'REM_ACAD_2627_20270525_THEORY_EXAM',
    date: '2027-05-25',
    title: 'Start of End Semester Examinations Theory (II & III Year)',
    category: 'MILESTONE',
    yearTags: ['II_YEAR', 'III_YEAR'],
    yearScopeLabel: 'II & III Year B.E/B.Tech',
    mergedFromCount: 2,
    notes: 'Sasurie Even Sem 2026–27 · Start of End Semester Theory Examinations for II & III Year B.E/B.Tech (25.05.2027).'
  },
  {
    id: 'REM_ACAD_2627_20270526_20270529_IQAC2_II_III',
    date: '2027-05-26',
    endDate: '2027-05-29',
    title: 'IQAC Audit – Round II (II & III Year)',
    category: 'MEETING_AUDIT',
    yearTags: ['II_YEAR', 'III_YEAR'],
    yearScopeLabel: 'II & III Year B.E/B.Tech',
    mergedFromCount: 2,
    notes: 'Sasurie Even Sem 2026–27 · IQAC Audit Round II for II & III Year B.E/B.Tech (26.05.2027 – 29.05.2027).'
  },

  // ======================== JUNE 2027 ========================
  {
    id: 'REM_ACAD_2627_20270605_HOL_SAT',
    date: '2027-06-05',
    title: 'College Holiday (Saturday)',
    category: 'HOLIDAY',
    yearTags: ['II_YEAR', 'III_YEAR', 'IV_YEAR_PG'],
    yearScopeLabel: 'All Years (II, III, IV UG & II PG)',
    isRegularSaturdayHoliday: true,
    mergedFromCount: 3,
    notes: 'Sasurie Even Sem 2026–27 Holiday · 05.06.2027 (Saturday) across all years.'
  },
  {
    id: 'REM_ACAD_2627_20270615_MUHARRAM',
    date: '2027-06-15',
    title: 'Muharram Holiday',
    category: 'HOLIDAY',
    yearTags: ['II_YEAR', 'III_YEAR', 'IV_YEAR_PG'],
    yearScopeLabel: 'All Years (II, III, IV UG & II PG)',
    mergedFromCount: 3,
    notes: 'Sasurie Even Sem 2026–27 Holiday · Muharram (15.06.2027, Tuesday) across all years.'
  },
  {
    id: 'REM_ACAD_2627_20270619_HOL_SAT',
    date: '2027-06-19',
    title: 'College Holiday (Saturday)',
    category: 'HOLIDAY',
    yearTags: ['II_YEAR', 'III_YEAR', 'IV_YEAR_PG'],
    yearScopeLabel: 'All Years (II, III, IV UG & II PG)',
    isRegularSaturdayHoliday: true,
    mergedFromCount: 3,
    notes: 'Sasurie Even Sem 2026–27 Holiday · 19.06.2027 (Saturday) across all years.'
  }
];

export const isAcademicScheduleReminder = (reminder: Pick<ReminderItem, 'id' | 'relation'>): boolean =>
  reminder.id.startsWith('REM_ACAD_2627_') ||
  (reminder.relation || '').toLowerCase().includes('even sem 2026');

export const makeReminderDedupeSignature = (
  date: string,
  endDate: string | undefined,
  title: string
): string => {
  const cleanTitle = (title || '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  const cleanEnd = endDate && endDate > date ? endDate : '';
  return `${date}|${cleanEnd}|${cleanTitle}`;
};

export const makeDateSlotSignature = (date: string, endDate?: string): string => {
  const cleanEnd = endDate && endDate > date ? endDate : '';
  return `${date}|${cleanEnd}`;
};

export const convertAcademicEntryToReminder = (
  entry: CombinedAcademicDateEntry,
  options?: { popupMinutesBefore?: number }
): ReminderItem => {
  const nowIso = new Date().toISOString();
  return {
    id: entry.id,
    type: entry.category === 'MEETING_AUDIT' ? 'GENERAL' : 'SPECIAL_DAY',
    title: entry.title,
    relation: `Even Sem 2026–27 · ${entry.yearScopeLabel}`,
    date: entry.date,
    ...(entry.endDate && entry.endDate > entry.date ? { endDate: entry.endDate } : {}),
    allDay: true,
    time: '09:00',
    recurrence: 'NONE',
    popupMinutesBefore: options?.popupMinutesBefore ?? 1440,
    sendEmailReminder: false,
    whatsappAutoSend: false,
    notes: entry.notes,
    isCompleted: false,
    createdAt: nowIso,
    updatedAt: nowIso
  };
};

export const findExistingMatchingReminder = (
  entry: CombinedAcademicDateEntry,
  existingReminders: ReminderItem[]
): ReminderItem | undefined => {
  const targetSig = makeReminderDedupeSignature(entry.date, entry.endDate, entry.title);
  return existingReminders.find(
    (r) =>
      r.id === entry.id ||
      makeReminderDedupeSignature(r.date, r.endDate, r.title) === targetSig
  );
};
