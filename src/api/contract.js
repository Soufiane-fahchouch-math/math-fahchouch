// ─────────────────────────────────────────────────────────────
// DATA-ACCESS CONTRACT — the ONLY way screens talk to data.
//
// Two implementations follow this contract:
//   • src/api/mock.js      in-browser demo data (DEMO mode, today)
//   • src/api/supabase.js  real backend (to finish when Supabase exists)
// Screens never import mock.js or supabase.js directly: they call
// getApi() from src/api/index.js.
//
// SECURITY: during an exam, the browser NEVER receives the answer key,
// misconception notes or explanations. Those come only from getResult()
// once the corrections are available (window closed or released).
//
// Errors are thrown as ApiError with a `code` that maps to the
// translation key "errors.<code>".
// ─────────────────────────────────────────────────────────────

export class ApiError extends Error {
  constructor(code, message = code) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
  }
}

/**
 * Method list (kept in sync with both implementations; a test checks it).
 *
 * ── Session / time
 *   getServerTime()                       → { now }
 *   getStudentSession()                   → { student, class } | null
 *   joinClass({ classCode, email, name }) → { student, class }
 *   updateMyName(name)                    → { student }
 *   signOutStudent()
 *
 * ── Student: exams
 *   listMyExams()                         → [{ id, title, status, opensAt, closesAt, durationMinutes, questionCount, score? }]
 *   getExamIntro(examId, { preview })     → { id, title, durationMinutes, penalty, questionCount, closesAt, attempt? }
 *   startAttempt(examId, { preview })     → AttemptPayload (questions WITHOUT keys)
 *   saveAnswer({ attemptId, questionId, value }) → { savedAt, serverNow }
 *   recordLeave(attemptId)                → { leaveCount, closed }
 *   submitAttempt(attemptId, reason)      → { score, correct, wrong, skipped, total }
 *   getResult(examId, { attemptId })      → result + corrections (only when available)
 *
 * ── Student: progress & practice
 *   getMyProgress()                       → [{ examId, title, date, score }]
 *   getWeakSkills()                       → [{ skillId, label, rappel, missedCount, mastered }]
 *   getPracticeSet(skillId)               → { skill, sources:[…], items:[…without answers] }
 *   checkPracticeAnswer({ itemId, value }) → { correct, answer, explanation, misconception, mastery }
 *
 * ── Public space (static files, no account)
 *   getPublicBank()                       → { levels, skills, questions }
 *   reportQuestion({ questionRef, source, reason, comment }) → { ok }
 *
 * ── Teacher
 *   getTeacherSession() / teacherSignIn({ email, password }) / teacherSignOut()
 *   getTeacherDashboard()                 → { current, upcoming, latest, mostMissed, misconceptions, reports }
 *   listExams()                           → [{ id, title, state, opensAt, closesAt, … }]
 *   setExamState(examId, state)           'draft' | 'published'
 *   setCorrectionsReleased(examId, bool)
 *   getExamResults(examId)                → { exam, rows, average, questions(with keys), stats, suspicious }
 *   reopenAttempt(attemptId)
 *   grantExtraTime({ examId, studentId, minutes })
 *   fixStudentEmail(studentId, email)
 *   rescoreExam(examId, changes)          → { changed, results }
 *   exportResultsCsv(examId)              → string (CSV)
 *   getClassMastery()                     → [{ skillId, label, mastered, practicing, none }]
 *   ── Import & review queue (SPEC §7): only APPROVED items reach banks/exams
 *   importDrafts(questions)               → { added, report:{valid, invalid:[{index, errors, warnings}]} }
 *   listDrafts({ status })                → [{ id, status, question, errors, warnings, importedAt }]
 *   updateDraft(id, question)             → draft (re-validated)
 *   reviewDraft(id, decision)             'approved' | 'rejected' | 'draft'
 *   getBankSummary()                      → { approved, draft, rejected, demo }
 *   listReports() / resolveReport(id)
 */
export const API_METHODS = [
  'getServerTime', 'getStudentSession', 'joinClass', 'updateMyName', 'signOutStudent',
  'listMyExams', 'getExamIntro', 'startAttempt', 'saveAnswer', 'recordLeave', 'submitAttempt', 'getResult',
  'getMyProgress', 'getWeakSkills', 'getPracticeSet', 'checkPracticeAnswer',
  'getPublicBank', 'reportQuestion',
  'getTeacherSession', 'teacherSignIn', 'teacherSignOut', 'getTeacherDashboard', 'listExams',
  'setExamState', 'setCorrectionsReleased', 'getExamResults', 'reopenAttempt', 'grantExtraTime',
  'fixStudentEmail', 'rescoreExam', 'exportResultsCsv', 'getClassMastery',
  'importDrafts', 'listDrafts', 'updateDraft', 'reviewDraft', 'getBankSummary',
  'listReports', 'resolveReport',
];

/** Loads the PUBLIC practice bank (static JSON in the repo) — same for both implementations. */
export async function loadPublicBank(base = '') {
  const [skillsRes, bankRes] = await Promise.all([
    fetch(`${base}practice-bank/skills.json`),
    fetch(`${base}practice-bank/bank.json`),
  ]);
  if (!skillsRes.ok || !bankRes.ok) throw new ApiError('network');
  const skills = await skillsRes.json();
  const bank = await bankRes.json();
  return { levels: skills.levels, skills: skills.skills, questions: bank.questions };
}
