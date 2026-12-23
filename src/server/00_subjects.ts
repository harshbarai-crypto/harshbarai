// AFM WC 27 · 00_subjects.ts · v13.3.1
// The two tournaments: AFM WC 27 and FR WC 27. Each has its own workbook, matches, finish line and saved data.
// AFM is the default everywhere (widget, triggers, older clients), and its keys carry no prefix.

type SubjectId = 'AFM' | 'FR';

interface SubjectProfile {
  id: SubjectId;
  sheetProp: string; // Script Property holding the workbook ID
  keyPrefix: string; // in front of every cache key and Script Property this subject writes
  opponents: readonly Opponent[];
  mainEndLec: string; // last lecture of the main syllabus
  defaultMainHrs: number;
}

/** FR 10 Regular (Bhavik Chokshi): 35 chapters in teaching order, grouped into 11 matches. */
const FR_OPPONENTS: readonly Opponent[] = [
  { id: 1, chapter: 'Applicability + PPE', opp: 'New Zealand', code: 'NZL', color: '#111827', lastLec: '8_1', specialist: false, tier: 'A' },
  { id: 2, chapter: 'Intangibles + Impairment', opp: 'Sri Lanka', code: 'SL', color: '#1d4ed8', lastLec: '17_2', specialist: false, tier: 'A' },
  { id: 3, chapter: 'Inventories to Grants', opp: 'Zimbabwe', code: 'ZIM', color: '#b91c1c', lastLec: '30_1', specialist: false, tier: 'B' },
  { id: 4, chapter: 'Share Based Pay + Leases', opp: 'South Africa', code: 'RSA', color: '#15803d', lastLec: '44_1', specialist: false, tier: 'A' },
  { id: 5, chapter: 'Provisions + Emp Benefits', opp: 'Bangladesh', code: 'BAN', color: '#047857', lastLec: '52_1', specialist: false, tier: 'B' },
  { id: 6, chapter: 'Financial Instruments', opp: 'Australia', code: 'AUS', color: '#ca8a04', lastLec: '67_2', specialist: true, tier: 'A' },
  { id: 7, chapter: 'EPS to Income Taxes', opp: 'Pakistan', code: 'PAK', color: '#166534', lastLec: '85_1', specialist: false, tier: 'B' },
  { id: 8, chapter: 'Business Combinations', opp: 'West Indies', code: 'WI', color: '#7f1d1d', lastLec: '97_2', specialist: false, tier: 'A' },
  { id: 9, chapter: 'Consolidation + JV', opp: 'England', code: 'ENG', color: '#dc2626', lastLec: '113_1', specialist: true, tier: 'A' },
  { id: 10, chapter: 'Forex + Revenue', opp: 'Afghanistan', code: 'AFG', color: '#1e40af', lastLec: '127_2', specialist: false, tier: 'B' },
  { id: 11, chapter: 'First-time + Theory', opp: 'Ireland', code: 'IRE', color: '#15803d', lastLec: '131_5', specialist: false, tier: 'C' }
];

const SUBJECTS: Readonly<Record<SubjectId, SubjectProfile>> = {
  AFM: {
    id: 'AFM', sheetProp: 'AFM_SPREADSHEET_ID', keyPrefix: '', opponents: OPPONENTS,
    mainEndLec: MAIN_SYLLABUS_END_LEC, defaultMainHrs: CONFIG.DEFAULT_MAIN_SYLLABUS_HRS
  },
  FR: { id: 'FR', sheetProp: 'FR_SPREADSHEET_ID', keyPrefix: 'FR_', opponents: FR_OPPONENTS, mainEndLec: '131_5', defaultMainHrs: 377.3 }
};

/** The subject this request works on. Every web call sets it first (useSubject_), so nothing carries over. */
let SUBJECT_: SubjectProfile = SUBJECTS.AFM;

/** { subject: 'FR' } picks FR; no subject = AFM. Anything else is refused, never guessed. */
function useSubject_(arg: unknown): void {
  const id = isObj(arg) ? str(arg.subject).trim() : '';
  if (id !== '' && id !== 'AFM' && id !== 'FR') throw new Error('Unknown subject: ' + id.slice(0, 20));
  SUBJECT_ = SUBJECTS[id === 'FR' ? 'FR' : 'AFM'];
}

/** A cache key or Script Property name of the current subject. */
const subjectKey = (key: string): string => SUBJECT_.keyPrefix + key;

/** Runs a nightly job for AFM, then for FR once its workbook is connected. An FR problem never stops AFM, or the reverse. */
function runForSubjects_<T>(source: string, job: () => T): T {
  try {
    useSubject_(null);
    return job();
  } finally {
    if (prop(SUBJECTS.FR.sheetProp).trim() !== '') runFrJob(source, job);
    useSubject_(null);
  }
}

function runFrJob(source: string, job: () => unknown): void {
  try {
    useSubject_({ subject: 'FR' });
    job();
  } catch (e) {
    recordOnEditError_(e, 'FR ' + source);
  }
}
