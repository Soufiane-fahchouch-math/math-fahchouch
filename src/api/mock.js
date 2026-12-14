// ─────────────────────────────────────────────────────────────
// MOCK DATA LAYER — DEMO MODE ONLY.
//
// A pretend "server" running inside the browser, so every screen
// works today without Supabase. It follows the SAME rules as the
// future SQL functions (supabase/migrations/0003_functions.sql):
// keys never leave the "server" during an exam, timer/late-entry/
// leave-tab are checked here, grading happens here.
//
// State is kept in localStorage on this device only. Content comes
// from demo/demo-exam.json (INVENTED demo questions).
//
// This file refuses to load outside DEMO mode, and the production
// build deletes the demo/ folder (tools/build-site.sh).
// ─────────────────────────────────────────────────────────────
import config from '../../config.js';
import { ApiError, loadPublicBank } from './contract.js';
import { SETTINGS } from '../config/settings.js';
import { scoreAttempt, IDK } from '../lib/scoring.js';
import { shuffleExam, createRng, newSeed } from '../lib/shuffle.js';
import { canStart, computeEndsAt, acceptsAnswers, isExpired } from '../lib/timer.js';
import { buildPracticeSet, masteryProgress } from '../lib/mastery.js';
import { rescoreAttempts } from '../lib/rescoring.js';
import { classAverage, questionStats, mostMissed, misconceptionCounts, suspiciousSignals } from '../lib/stats.js';
import { validateDraft } from '../lib/questionImport.js';
import { toCsv } from '../lib/csv.js';
import { getLang, t } from '../i18n/i18n.js';

if (config.dataMode !== 'demo') {
  throw new Error('mock.js must never be loaded outside DEMO mode.');
}

const DB_KEY = 'mcf.demo.db.v1';
const STUDENT_KEY = 'mcf.demo.student';
const TEACHER_KEY = 'mcf.demo.teacher';
const OFFLINE_KEY = 'mcf.demo.offline';
const MIN = 60_000;
const DAY = 86_400_000;
const DEMO_CLASS_CODE = 'DEMO-1BAC';

// ── tiny helpers ──────────────────────────────────────────────
const now = () => Date.now();
const clone = (v) => (v === undefined ? v : JSON.parse(JSON.stringify(v)));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const uid = (p) => `${p}_${newSeed()}`;
const store = {
  get(key, fallback = null) { try { const v = localStorage.getItem(key); return v === null ? fallback : JSON.parse(v); } catch { return fallback; } },
  set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* ignore */ } },
  del(key) { try { localStorage.removeItem(key); } catch { /* ignore */ } },
};
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function isSimulatedOffline() { return store.get(OFFLINE_KEY, false) === true; }
export function setSimulatedOffline(value) { store.set(OFFLINE_KEY, !!value); }

/** Simulates a network call: small delay, fails when "offline", returns a copy.
 *  Loads the demo content on FIRST USE, never at start-up: a course page must
 *  not wait for demo/demo-exam.json, which it never reads. */
async function call(fn) {
  await sleep(60 + Math.random() * 120);
  if (isSimulatedOffline() || (typeof navigator !== 'undefined' && navigator.onLine === false)) throw new ApiError('network');
  await ready();
  return clone(await fn());
}

// ── content (static, from demo/ and practice-bank/) ──────────
let content = null; // { exam, questions, byId, items, skills }
async function loadContent() {
  if (content) return content;
  const [demoRes, skillsRes] = await Promise.all([fetch('demo/demo-exam.json'), fetch('practice-bank/skills.json')]);
  if (!demoRes.ok || !skillsRes.ok) throw new ApiError('config', 'demo content missing');
  const demo = await demoRes.json();
  const skills = await skillsRes.json();
  const byId = new Map(demo.questions.map((q) => [q.id, q]));
  const items = new Map();
  demo.questions.forEach((q) => (q.miniBank || []).forEach((it) => items.set(it.id, { ...it, sourceId: q.id })));
  content = { exam: demo.exam, questions: demo.questions, byId, items, skills: new Map(skills.skills.map((s) => [s.id, s])) };
  return content;
}

function skillView(id) {
  const s = content.skills.get(id);
  if (!s) return { id, label: id, rappel: '' };
  const lang = getLang();
  return { id, label: s.label[lang] || s.label.fr, rappel: s.rappel[lang] || s.rappel.fr };
}

// ── database (mutable state, persisted on the device) ────────
let db = null;

function save() { store.set(DB_KEY, db); }

function examQuestions(exam) {
  return exam.questionIds.map((id) => {
    const q = content.byId.get(id);
    const o = exam.overrides?.[id] || {};
    return { ...q, answer: o.answer ?? q.answer, cancelled: !!o.cancelled };
  });
}

function simulateAnswers(rng, questions, ability) {
  const answers = {};
  for (const q of questions) {
    const p = ability + ({ easy: 0.15, medium: 0, hard: -0.22 }[q.difficulty] || 0);
    if (rng() < p) { answers[q.id] = q.answer; continue; }
    if (rng() < 0.35) { answers[q.id] = IDK; continue; }
    const wrong = q.options.filter((o) => o.id !== q.answer);
    const noted = wrong.filter((o) => q.misconceptions?.[o.id]);
    const pool = noted.length && rng() < 0.8 ? noted : wrong;
    answers[q.id] = pool[Math.floor(rng() * pool.length)].id;
  }
  return answers;
}

function makeAttempt(exam, studentId, answers, { startOffsetMin = 2, usedMin = 20, reason = 'manual' } = {}) {
  const startedAt = exam.opensAt + startOffsetMin * MIN;
  const endsAt = computeEndsAt({ startedAt, durationMinutes: exam.durationMinutes, closesAt: exam.closesAt });
  const a = {
    id: uid('att'), examId: exam.id, studentId, preview: false, seed: newSeed(),
    startedAt, endsAt, submittedAt: Math.min(startedAt + usedMin * MIN, endsAt), submitReason: reason,
    leaveCount: reason === 'left' ? 2 : 0, answers, savedAt: {},
  };
  grade(a, exam);
  return a;
}

function seed() {
  const t0 = now();
  const rng = createRng('math-controle-demo');
  const classId = 'c_demo';
  const mkExam = (id, title, opensAt, extra = {}) => ({
    id, classId, title, language: 'fr', opensAt, closesAt: opensAt + 2 * 60 * MIN,
    durationMinutes: content.exam.durationMinutes, penalty: content.exam.penalty,
    lateEntryMinutes: SETTINGS.exam.lateEntryMinutes, graceSeconds: SETTINGS.exam.graceSeconds,
    state: 'published', correctionsReleased: false, questionIds: content.questions.map((q) => q.id), overrides: {},
    ...extra,
  });
  const exams = [
    mkExam('e_1', 'Contrôle 1 — Démo', t0 - 21 * DAY),
    mkExam('e_2', 'Contrôle 2 — Démo', t0 - 7 * DAY),
    // Open NOW. Late entry is widened for the demo so it can be tested any time today.
    mkExam('e_3', 'Contrôle 3 — Démo (ouvert)', t0 - 40 * MIN, { closesAt: t0 + 6 * 60 * MIN, lateEntryMinutes: 7 * 60 }),
    mkExam('e_4', 'Contrôle 4 — Démo (à venir)', t0 + 3 * DAY),
    mkExam('e_5', 'Contrôle 5 — Brouillon', t0 + 10 * DAY, { state: 'draft' }),
  ];
  const students = Array.from({ length: 24 }, (_, i) => {
    const n = String(i + 1).padStart(2, '0');
    return { id: `s_${n}`, classId, name: `Élève démo ${n}`, email: `eleve${n}@demo.invalid`, ability: 0.3 + rng() * 0.62, createdAt: t0 - 30 * DAY };
  });

  db = { version: 1, seededAt: t0, classes: [{ id: classId, name: '1BAC SM — classe démo', code: DEMO_CLASS_CODE }],
    students, exams, attempts: [], previews: [], grants: {}, practice: {}, mastery: {}, reports: [], drafts: [] };

  const qs = examQuestions(exams[0]);
  for (const ex of exams.slice(0, 2)) {
    students.forEach((s, i) => {
      if ((i + (ex.id === 'e_1' ? 0 : 3)) % 11 === 5) return; // a few absences
      const reason = i === 7 ? 'timeout' : i === 13 && ex.id === 'e_2' ? 'left' : 'manual';
      db.attempts.push(makeAttempt(ex, s.id, simulateAnswers(rng, qs, s.ability), { startOffsetMin: rng() * 4, usedMin: 12 + rng() * 17, reason }));
    });
  }
  // Signals for the teacher demo: two identical wrong patterns + one very fast finisher on Contrôle 2.
  const e2 = exams[1];
  const twin = db.attempts.find((a) => a.examId === 'e_2' && a.studentId === 's_04');
  const twin2 = db.attempts.find((a) => a.examId === 'e_2' && a.studentId === 's_09');
  if (twin && twin2) {
    const pattern = simulateAnswers(createRng('twins'), qs, 0.05);
    twin.answers = { ...pattern }; twin2.answers = { ...pattern };
    grade(twin, e2); grade(twin2, e2);
  }
  const fast = db.attempts.find((a) => a.examId === 'e_2' && a.studentId === 's_17');
  if (fast) { fast.submittedAt = fast.startedAt + 3.5 * MIN; fast.submitReason = 'manual'; }

  // Live exam: 9 classmates already finished, 2 still writing.
  const e3 = exams[2];
  students.slice(0, 11).forEach((s, i) => {
    const a = makeAttempt(e3, s.id, simulateAnswers(rng, qs, s.ability), { startOffsetMin: rng() * 6, usedMin: 16 + rng() * 12 });
    if (i >= 9) { Object.assign(a, { startedAt: t0 - 5 * MIN, endsAt: t0 + 25 * MIN, submittedAt: null, submitReason: null, score: null }); }
    db.attempts.push(a);
  });

  db.reports.push({ id: uid('rep'), questionRef: 'p-li-2', source: 'public', reason: 'unclear', comment: 'Je ne comprends pas pourquoi ce n\'est pas 0.', createdAt: t0 - 2 * DAY, status: 'open' });
  db.mastery.s_02 = { derivation: t0 - 5 * DAY };
  db.practice.s_02 = { derivation: [true, true], suites: [false, true] };
  db.practice.s_05 = { limites: [true] };
  save();
}

async function ready() {
  await loadContent();
  if (!db) db = store.get(DB_KEY, null);
  if (!db || db.version !== 1) seed();
  return db;
}

export async function resetDemo() {
  store.del(DB_KEY); store.del(STUDENT_KEY); store.del(TEACHER_KEY);
  try { localStorage.removeItem('mcf.answerQueue'); } catch { /* ignore */ }
  db = null;
  await ready();
}

// ── rules shared by several methods ──────────────────────────
function grade(attempt, exam) {
  const r = scoreAttempt({ questions: examQuestions(exam), answers: attempt.answers, penalty: exam.penalty });
  Object.assign(attempt, { score: r.score, correct: r.correct, wrong: r.wrong, skipped: r.skipped, total: r.total });
  return r;
}

function examById(id) {
  const e = db.exams.find((x) => x.id === id);
  if (!e) throw new ApiError('not_found');
  return e;
}

function extraSeconds(examId, studentId) { return db.grants[examId]?.[studentId] || 0; }

function finalize(attempt, at = now()) {
  if (attempt.submittedAt) return attempt;
  const exam = examById(attempt.examId);
  if (isExpired({ now: at, endsAt: attempt.endsAt, graceSeconds: exam.graceSeconds })) {
    attempt.submittedAt = attempt.endsAt;
    attempt.submitReason = 'timeout';
    grade(attempt, exam);
    save();
  }
  return attempt;
}

function correctionsAvailable(exam, at = now()) {
  if (exam.correctionsReleased) return true;
  if (at <= exam.closesAt + exam.graceSeconds * 1000) return false;
  return !db.attempts.some((a) => a.examId === exam.id && !a.submittedAt && a.endsAt > at);
}

function currentStudent() {
  const s = store.get(STUDENT_KEY, null);
  const student = s && db.students.find((x) => x.id === s.studentId);
  if (!student) throw new ApiError('not_logged');
  return student;
}

function requireTeacher() {
  const s = store.get(TEACHER_KEY, null);
  if (!s) throw new ApiError('forbidden');
  return s;
}

function findAttempt(attemptId) {
  const a = db.attempts.find((x) => x.id === attemptId) || db.previews.find((x) => x.id === attemptId);
  if (!a) throw new ApiError('not_found');
  if (a.preview) requireTeacher();
  else if (a.studentId !== currentStudent().id) throw new ApiError('forbidden');
  return a;
}

/** What the browser receives during an exam: NO key, NO misconceptions, NO explanations, NO hints. */
function attemptPayload(attempt) {
  const exam = examById(attempt.examId);
  const qs = examQuestions(exam).map((q) => ({
    id: q.id, text: q.text, points: q.points, figure: q.figure || null, figureAlt: q.figureAlt || '', cancelled: q.cancelled,
    options: q.options.map((o) => ({ id: o.id, text: o.text })),
  }));
  return {
    attemptId: attempt.id, examId: exam.id, title: exam.title, preview: !!attempt.preview,
    serverNow: now(), endsAt: attempt.endsAt, graceSeconds: exam.graceSeconds,
    leaveCount: attempt.leaveCount, leaveLimit: SETTINGS.exam.leaveLimit, penalty: exam.penalty,
    durationMinutes: exam.durationMinutes, questions: shuffleExam(qs, attempt.seed).filter((q) => !q.cancelled).map(({ cancelled, ...q }) => q),
    answers: { ...attempt.answers },
  };
}

function submit(attempt, reason) {
  if (!attempt.submittedAt) {
    attempt.submittedAt = Math.min(now(), attempt.endsAt + examById(attempt.examId).graceSeconds * 1000);
    attempt.submitReason = reason;
    grade(attempt, examById(attempt.examId));
    save();
  }
  return { score: attempt.score, correct: attempt.correct, wrong: attempt.wrong, skipped: attempt.skipped, total: attempt.total, reason: attempt.submitReason };
}

function studentExamStatus(exam, attempt, at = now()) {
  if (attempt) {
    finalize(attempt, at);
    return attempt.submittedAt ? 'done' : 'in_progress';
  }
  if (at < exam.opensAt) return 'upcoming';
  const c = canStart({ now: at, opensAt: exam.opensAt, closesAt: exam.closesAt, lateEntryMinutes: exam.lateEntryMinutes });
  return c.ok ? 'open' : 'missed';
}

function missedQuestionsFor(student, { skillId } = {}) {
  const out = [];
  const seen = new Set();
  const attempts = db.attempts.filter((a) => a.studentId === student.id && a.submittedAt)
    .sort((a, b) => b.startedAt - a.startedAt);
  for (const a of attempts) {
    const exam = examById(a.examId);
    if (!correctionsAvailable(exam)) continue;
    for (const q of examQuestions(exam)) {
      if (q.cancelled || seen.has(q.id) || (skillId && q.skill !== skillId)) continue;
      if (a.answers[q.id] !== q.answer) { seen.add(q.id); out.push({ q, attempt: a, exam }); }
    }
  }
  return out;
}

function ensureDemoHistory(student) {
  // A new demo student gets 2 past exams so that home, chart and practice have content.
  const rng = createRng(student.email);
  const qs = examQuestions(db.exams[0]);
  for (const ex of db.exams.slice(0, 2)) {
    if (db.attempts.some((a) => a.examId === ex.id && a.studentId === student.id)) continue;
    db.attempts.push(makeAttempt(ex, student.id, simulateAnswers(rng, qs, ex.id === 'e_1' ? 0.45 : 0.6), { startOffsetMin: 1, usedMin: 24 }));
  }
}

// ── the API object (same contract as supabase.js) ────────────
// The demo data is NOT loaded here: every method awaits ready() itself (directly
// or through call()). Starting the app must cost no network call, so that the
// courses — which never touch this API — appear as early as possible.
export async function createMockApi() {
  return {
    mode: 'demo',
    demoClassCode: DEMO_CLASS_CODE,
    resetDemo,
    isSimulatedOffline,
    setSimulatedOffline,

    getServerTime: () => call(() => ({ now: now() })),

    async getStudentSession() {
      await ready();
      const s = store.get(STUDENT_KEY, null);
      const student = s && db.students.find((x) => x.id === s.studentId);
      if (!student) return null;
      const cls = db.classes.find((c) => c.id === student.classId);
      return clone({ student: { id: student.id, name: student.name, email: student.email }, class: { id: cls.id, name: cls.name } });
    },

    joinClass: ({ classCode, email, name }) => call(() => {
      const code = String(classCode || '').trim().toUpperCase();
      const mail = String(email || '').trim().toLowerCase();
      const fullName = String(name || '').trim().replace(/\s+/g, ' ').slice(0, 80);
      const cls = db.classes.find((c) => c.code === code);
      if (!cls) throw new ApiError('invalid_code');
      if (!mail) throw new ApiError('email_required');
      if (!EMAIL_RE.test(mail)) throw new ApiError('email_invalid');
      let student = db.students.find((s) => s.classId === cls.id && s.email === mail);
      if (!student) {
        if (!fullName) throw new ApiError('name_required');
        student = { id: uid('stu'), classId: cls.id, name: fullName, email: mail, createdAt: now() };
        db.students.push(student);
        ensureDemoHistory(student);
      }
      // Email is fixed after the first entry: an existing student keeps their stored name
      // (they can change it later with updateMyName). The teacher can fix the email.
      store.set(STUDENT_KEY, { studentId: student.id });
      save();
      return { student: { id: student.id, name: student.name, email: student.email }, class: { id: cls.id, name: cls.name }, returning: student.createdAt < now() - 1000 };
    }),

    updateMyName: (name) => call(() => {
      const s = currentStudent();
      const fullName = String(name || '').trim().replace(/\s+/g, ' ').slice(0, 80);
      if (!fullName) throw new ApiError('name_required');
      s.name = fullName;
      save();
      return { student: { id: s.id, name: s.name, email: s.email } };
    }),

    async signOutStudent() { store.del(STUDENT_KEY); },

    listMyExams: () => call(() => {
      const s = currentStudent();
      const at = now();
      const order = { in_progress: 0, open: 1, upcoming: 2, done: 3, missed: 4 };
      return db.exams
        .filter((e) => e.classId === s.classId && e.state === 'published')
        .map((e) => {
          const a = db.attempts.find((x) => x.examId === e.id && x.studentId === s.id);
          const status = studentExamStatus(e, a, at);
          return { id: e.id, title: e.title, status, opensAt: e.opensAt, closesAt: e.closesAt, durationMinutes: e.durationMinutes,
            questionCount: examQuestions(e).filter((q) => !q.cancelled).length, score: status === 'done' ? a.score : null };
        })
        .sort((a, b) => order[a.status] - order[b.status] || (a.status === 'done' ? b.opensAt - a.opensAt : a.opensAt - b.opensAt));
    }),

    getExamIntro: (examId, { preview = false } = {}) => call(() => {
      const exam = examById(examId);
      let attempt = null;
      if (preview) requireTeacher();
      else {
        const s = currentStudent();
        if (exam.classId !== s.classId || exam.state !== 'published') throw new ApiError('not_found');
        attempt = db.attempts.find((a) => a.examId === exam.id && a.studentId === s.id) || null;
        if (attempt) finalize(attempt);
      }
      return {
        id: exam.id, title: exam.title, durationMinutes: exam.durationMinutes, penalty: exam.penalty,
        questionCount: examQuestions(exam).filter((q) => !q.cancelled).length, closesAt: exam.closesAt, opensAt: exam.opensAt,
        status: preview ? 'open' : studentExamStatus(exam, attempt),
      };
    }),

    startAttempt: (examId, { preview = false } = {}) => call(() => {
      const exam = examById(examId);
      const at = now();
      if (preview) {
        requireTeacher();
        const a = { id: uid('prev'), examId, studentId: null, preview: true, seed: newSeed(), startedAt: at,
          endsAt: at + exam.durationMinutes * MIN, submittedAt: null, leaveCount: 0, answers: {}, savedAt: {} };
        db.previews.push(a);
        save();
        return attemptPayload(a);
      }
      const s = currentStudent();
      if (exam.classId !== s.classId || exam.state !== 'published') throw new ApiError('not_found');
      const existing = db.attempts.find((a) => a.examId === exam.id && a.studentId === s.id);
      if (existing) {
        finalize(existing, at);
        if (existing.submittedAt) throw new ApiError('already_done');
        return attemptPayload(existing); // reconnect: same attempt, same order, timer kept running
      }
      const check = canStart({ now: at, opensAt: exam.opensAt, closesAt: exam.closesAt, lateEntryMinutes: exam.lateEntryMinutes });
      if (!check.ok) throw new ApiError(check.reason);
      const a = {
        id: uid('att'), examId, studentId: s.id, preview: false, seed: newSeed(), startedAt: at,
        endsAt: computeEndsAt({ startedAt: at, durationMinutes: exam.durationMinutes, closesAt: exam.closesAt, extraSeconds: extraSeconds(exam.id, s.id) }),
        submittedAt: null, submitReason: null, leaveCount: 0, answers: {}, savedAt: {},
      };
      db.attempts.push(a);
      save();
      return attemptPayload(a);
    }),

    saveAnswer: ({ attemptId, questionId, value }) => call(() => {
      const a = findAttempt(attemptId);
      const exam = examById(a.examId);
      finalize(a);
      if (a.submittedAt) throw new ApiError('closed');
      const at = now();
      if (!acceptsAnswers({ now: at, endsAt: a.endsAt, graceSeconds: exam.graceSeconds })) throw new ApiError('expired');
      const q = examQuestions(exam).find((x) => x.id === questionId && !x.cancelled);
      if (!q) throw new ApiError('not_found');
      if (value !== null && value !== IDK && !q.options.some((o) => o.id === value)) throw new ApiError('not_found');
      a.answers[questionId] = value;
      a.savedAt[questionId] = at;
      save();
      return { savedAt: at, serverNow: at };
    }),

    recordLeave: (attemptId) => call(() => {
      const a = findAttempt(attemptId);
      finalize(a);
      if (a.submittedAt) return { leaveCount: a.leaveCount, closed: true };
      a.leaveCount += 1;
      save();
      if (a.leaveCount >= SETTINGS.exam.leaveLimit) {
        submit(a, 'left');
        return { leaveCount: a.leaveCount, closed: true };
      }
      return { leaveCount: a.leaveCount, closed: false };
    }),

    submitAttempt: (attemptId, reason = 'manual') => call(() => {
      const a = findAttempt(attemptId);
      finalize(a);
      return submit(a, ['manual', 'timeout', 'left'].includes(reason) ? reason : 'manual');
    }),

    getResult: (examId, { attemptId } = {}) => call(() => {
      const exam = examById(examId);
      let a;
      if (attemptId) a = findAttempt(attemptId);
      else {
        const s = currentStudent();
        a = db.attempts.find((x) => x.examId === exam.id && x.studentId === s.id);
      }
      if (!a) throw new ApiError('not_found');
      finalize(a);
      if (!a.submittedAt) throw new ApiError('not_found');
      const available = a.preview || correctionsAvailable(exam);
      const questions = examQuestions(exam);
      const order = shuffleExam(questions, a.seed).map((q) => q.id);
      const qById = new Map(questions.map((q) => [q.id, q]));
      const detail = scoreAttempt({ questions, answers: a.answers, penalty: exam.penalty });
      const corrections = available ? order.map((id, i) => {
        const q = qById.get(id);
        const chosen = a.answers[id] ?? null;
        return {
          id, number: i + 1, text: q.text, figure: q.figure || null, figureAlt: q.figureAlt || '', points: q.points,
          options: q.options.map((o) => ({ id: o.id, text: o.text })), answer: q.answer, chosen,
          status: detail.perQuestion[id].status, cancelled: q.cancelled,
          explanation: q.explanation, misconception: chosen && chosen !== q.answer ? q.misconceptions?.[chosen] || null : null,
          skill: skillView(q.skill),
        };
      }) : null;
      const weak = available
        ? [...new Set(questions.filter((q) => !q.cancelled && a.answers[q.id] !== q.answer).map((q) => q.skill))].map(skillView)
        : [];
      return {
        exam: { id: exam.id, title: exam.title, closesAt: exam.closesAt }, preview: !!a.preview,
        score: a.score, correct: a.correct, wrong: a.wrong, skipped: a.skipped, total: a.total, reason: a.submitReason,
        correctionsAvailable: available, corrections, weakSkills: weak,
      };
    }),

    getMyProgress: () => call(() => {
      const s = currentStudent();
      return db.attempts.filter((a) => a.studentId === s.id && a.submittedAt)
        .map((a) => { const e = examById(a.examId); return { examId: e.id, title: e.title, date: e.opensAt, score: a.score }; })
        .sort((x, y) => x.date - y.date);
    }),

    getWeakSkills: () => call(() => {
      const s = currentStudent();
      const counts = new Map();
      missedQuestionsFor(s).forEach(({ q }) => counts.set(q.skill, (counts.get(q.skill) || 0) + 1));
      return [...counts.entries()].map(([skillId, missedCount]) => ({
        skillId, ...skillView(skillId), missedCount, mastered: !!db.mastery[s.id]?.[skillId],
        progress: masteryProgress(db.practice[s.id]?.[skillId] || []),
      })).sort((a, b) => Number(a.mastered) - Number(b.mastered) || b.missedCount - a.missedCount);
    }),

    getPracticeSet: (skillId) => call(() => {
      const s = currentStudent();
      const missed = missedQuestionsFor(s, { skillId });
      const pool = missed.length ? missed.map((m) => m.q) : content.questions.filter((q) => q.skill === skillId);
      const items = buildPracticeSet(pool).map((it) => ({ id: it.id, difficulty: it.difficulty, text: it.text, options: it.options.map((o) => ({ id: o.id, text: o.text })) }));
      return {
        skill: skillView(skillId),
        sources: missed.map(({ q, attempt, exam }) => ({
          questionId: q.id, examTitle: exam.title, text: q.text, figure: q.figure || null, figureAlt: q.figureAlt || '',
          answerText: q.options.find((o) => o.id === q.answer)?.text || '',
          chosenText: q.options.find((o) => o.id === attempt.answers[q.id])?.text || null,
          misconception: q.misconceptions?.[attempt.answers[q.id]] || null, explanation: q.explanation,
        })),
        items,
        mastered: !!db.mastery[s.id]?.[skillId],
        progress: masteryProgress(db.practice[s.id]?.[skillId] || []),
      };
    }),

    checkPracticeAnswer: ({ itemId, value }) => call(() => {
      const s = currentStudent();
      const item = content.items.get(itemId);
      if (!item) throw new ApiError('not_found');
      const correct = value === item.answer;
      db.practice[s.id] ??= {};
      (db.practice[s.id][item.skill] ??= []).push(correct);
      const progress = masteryProgress(db.practice[s.id][item.skill]);
      db.mastery[s.id] ??= {};
      if (progress.mastered && !db.mastery[s.id][item.skill]) db.mastery[s.id][item.skill] = now();
      save();
      return {
        correct, answer: item.answer, explanation: item.explanation,
        misconception: correct ? null : item.misconceptions?.[value] || null,
        mastered: !!db.mastery[s.id][item.skill], progress,
      };
    }),

    getPublicBank: () => loadPublicBank(''),

    reportQuestion: ({ questionRef, source = 'public', reason, comment = '' }) => call(() => {
      if (!['unclear', 'wrong_answer', 'typo', 'other'].includes(reason)) throw new ApiError('generic');
      db.reports.push({ id: uid('rep'), questionRef: String(questionRef).slice(0, 64), source, reason, comment: String(comment).slice(0, 500), createdAt: now(), status: 'open' });
      save();
      return { ok: true };
    }),

    // ── teacher ──
    async getTeacherSession() { return store.get(TEACHER_KEY, null); },

    teacherSignIn: ({ email, password }) => call(() => {
      if (!email || !password) throw new ApiError('forbidden');
      const session = { email: String(email).trim().toLowerCase() };
      store.set(TEACHER_KEY, session);
      return session;
    }),

    async teacherSignOut() { store.del(TEACHER_KEY); },

    getTeacherDashboard: () => call(() => {
      requireTeacher();
      const at = now();
      db.attempts.forEach((a) => finalize(a, at));
      const view = (e) => ({ id: e.id, title: e.title, state: e.state, opensAt: e.opensAt, closesAt: e.closesAt, durationMinutes: e.durationMinutes,
        submitted: db.attempts.filter((a) => a.examId === e.id && a.submittedAt).length,
        inProgress: db.attempts.filter((a) => a.examId === e.id && !a.submittedAt).length });
      const current = db.exams.filter((e) => e.state === 'published' && e.opensAt <= at && at < e.closesAt).map(view);
      const upcoming = db.exams.filter((e) => e.opensAt > at).sort((a, b) => a.opensAt - b.opensAt).map(view);
      const withResults = db.exams.filter((e) => db.attempts.some((a) => a.examId === e.id && a.submittedAt)).sort((a, b) => b.opensAt - a.opensAt);
      let latest = null;
      if (withResults.length) {
        const e = withResults[0];
        const qs = examQuestions(e);
        const done = db.attempts.filter((a) => a.examId === e.id && a.submittedAt);
        const qText = new Map(qs.map((q, i) => [q.id, { text: q.text, number: i + 1, skill: skillView(q.skill).label }]));
        latest = {
          exam: view(e), average: classAverage(done.map((a) => a.score)), count: done.length,
          mostMissed: mostMissed(qs.filter((q) => !q.cancelled), done, 4).map((m) => ({ ...m, ...qText.get(m.questionId) })),
          misconceptions: misconceptionCounts(qs, done).slice(0, 5).map((m) => ({ ...m, ...qText.get(m.questionId) })),
        };
      }
      return { current, upcoming, latest, reports: db.reports.filter((r) => r.status === 'open'), students: db.students.length };
    }),

    listExams: () => call(() => {
      requireTeacher();
      return db.exams.map((e) => ({
        id: e.id, title: e.title, state: e.state, opensAt: e.opensAt, closesAt: e.closesAt, durationMinutes: e.durationMinutes,
        penalty: e.penalty, questionCount: examQuestions(e).filter((q) => !q.cancelled).length,
        submitted: db.attempts.filter((a) => a.examId === e.id && a.submittedAt).length,
        correctionsReleased: e.correctionsReleased, correctionsAvailable: correctionsAvailable(e),
      })).sort((a, b) => b.opensAt - a.opensAt);
    }),

    setExamState: (examId, state) => call(() => {
      requireTeacher();
      if (!['draft', 'published'].includes(state)) throw new ApiError('generic');
      examById(examId).state = state;
      save();
      return { ok: true };
    }),

    setCorrectionsReleased: (examId, released) => call(() => {
      requireTeacher();
      examById(examId).correctionsReleased = !!released;
      save();
      return { ok: true };
    }),

    getExamResults: (examId) => call(() => {
      requireTeacher();
      const exam = examById(examId);
      const at = now();
      const attempts = db.attempts.filter((a) => a.examId === exam.id);
      attempts.forEach((a) => finalize(a, at));
      const done = attempts.filter((a) => a.submittedAt);
      const students = db.students.filter((s) => s.classId === exam.classId);
      const nameOf = new Map(students.map((s) => [s.id, s.name]));
      const rows = students.map((s) => {
        const a = attempts.find((x) => x.studentId === s.id);
        let status = 'not_started';
        if (a) status = !a.submittedAt ? 'in_progress' : a.submitReason === 'left' ? 'left' : a.submitReason === 'timeout' ? 'timeout' : 'submitted';
        return {
          studentId: s.id, attemptId: a?.id || null, name: s.name, email: s.email, status,
          score: a?.submittedAt ? a.score : null, correct: a?.correct ?? null, wrong: a?.wrong ?? null, skipped: a?.skipped ?? null,
          minutes: a?.submittedAt ? Math.round((a.submittedAt - a.startedAt) / MIN) : null,
          leaves: a?.leaveCount ?? 0, extraMinutes: Math.round(extraSeconds(exam.id, s.id) / 60),
        };
      }).sort((x, y) => (y.score ?? -1) - (x.score ?? -1) || x.name.localeCompare(y.name));
      const qs = examQuestions(exam);
      const stats = questionStats(qs, done);
      const attemptName = new Map(attempts.map((a) => [a.id, nameOf.get(a.studentId)]));
      return {
        exam: { id: exam.id, title: exam.title, state: exam.state, opensAt: exam.opensAt, closesAt: exam.closesAt, durationMinutes: exam.durationMinutes, penalty: exam.penalty, correctionsReleased: exam.correctionsReleased },
        rows, average: classAverage(done.map((a) => a.score)), count: done.length,
        questions: qs.map((q, i) => ({ id: q.id, number: i + 1, text: q.text, options: q.options, answer: q.answer, cancelled: q.cancelled, skill: skillView(q.skill).label, ...stats[i] })),
        suspicious: suspiciousSignals(done, qs, { durationMinutes: exam.durationMinutes })
          .map((sig) => ({ ...sig, names: sig.attemptIds.map((id) => attemptName.get(id)) })),
      };
    }),

    reopenAttempt: (attemptId) => call(() => {
      requireTeacher();
      const a = db.attempts.find((x) => x.id === attemptId);
      if (!a) throw new ApiError('not_found');
      if (a.submittedAt) {
        const remaining = Math.max(5 * MIN, a.endsAt - a.submittedAt);
        Object.assign(a, { endsAt: now() + remaining, submittedAt: null, submitReason: null, leaveCount: 0, score: null });
        save();
      }
      return { ok: true, endsAt: a.endsAt };
    }),

    grantExtraTime: ({ examId, studentId, minutes }) => call(() => {
      requireTeacher();
      const m = Math.round(Number(minutes));
      if (!(m > 0 && m <= 240)) throw new ApiError('generic');
      db.grants[examId] ??= {};
      db.grants[examId][studentId] = (db.grants[examId][studentId] || 0) + m * 60;
      const a = db.attempts.find((x) => x.examId === examId && x.studentId === studentId && !x.submittedAt);
      if (a) a.endsAt += m * MIN;
      save();
      return { ok: true };
    }),

    fixStudentEmail: (studentId, email) => call(() => {
      requireTeacher();
      const mail = String(email || '').trim().toLowerCase();
      if (!EMAIL_RE.test(mail)) throw new ApiError('email_invalid');
      const s = db.students.find((x) => x.id === studentId);
      if (!s) throw new ApiError('not_found');
      if (db.students.some((x) => x.id !== s.id && x.classId === s.classId && x.email === mail)) throw new ApiError('email_invalid');
      s.email = mail;
      save();
      return { ok: true };
    }),

    rescoreExam: (examId, changes) => call(() => {
      requireTeacher();
      const exam = examById(examId);
      const done = db.attempts.filter((a) => a.examId === exam.id && a.submittedAt);
      const { questions, results } = rescoreAttempts({ questions: examQuestions(exam), attempts: done, penalty: exam.penalty, changes });
      exam.overrides = Object.fromEntries(questions.map((q) => {
        const base = content.byId.get(q.id);
        return [q.id, { cancelled: !!q.cancelled, answer: q.answer !== base.answer ? q.answer : undefined }];
      }));
      results.forEach((r) => {
        const a = done.find((x) => x.id === r.attemptId);
        Object.assign(a, { score: r.detail.score, correct: r.detail.correct, wrong: r.detail.wrong, skipped: r.detail.skipped, total: r.detail.total });
      });
      save();
      return { changed: results.filter((r) => r.delta !== 0).length, results: results.map(({ detail, ...r }) => r) };
    }),

    async exportResultsCsv(examId) {
      const res = await this.getExamResults(examId);
      const columns = [
        { key: 'name', label: t('teacher.col.name') }, { key: 'email', label: t('teacher.col.email') },
        { key: 'score', label: t('teacher.col.score') }, { key: 'correct', label: t('teacher.col.correct') },
        { key: 'wrong', label: t('teacher.col.wrong') }, { key: 'skipped', label: t('teacher.col.skipped') },
        { key: 'minutes', label: t('teacher.col.duration') }, { key: 'leaves', label: t('teacher.col.leaves') },
        { key: 'statusLabel', label: t('teacher.col.status') },
      ];
      return toCsv(res.rows.map((r) => ({ ...r, statusLabel: t(`teacher.status.${r.status}`) })), columns);
    },

    getClassMastery: () => call(() => {
      requireTeacher();
      const students = db.students;
      return [...content.skills.values()].filter((s) => content.questions.some((q) => q.skill === s.id)).map((skill) => {
        const mastered = students.filter((s) => db.mastery[s.id]?.[skill.id]).length;
        const practicing = students.filter((s) => !db.mastery[s.id]?.[skill.id] && db.practice[s.id]?.[skill.id]?.length).length;
        return { skillId: skill.id, label: skillView(skill.id).label, mastered, practicing, none: students.length - mastered - practicing };
      });
    }),

    // ── Import & review queue (SPEC §7). Drafts never reach students:
    //    only items with status 'approved' join the bank used for exams/practice.
    importDrafts: (questions) => call(() => {
      requireTeacher();
      const skills = [...content.skills.keys()];
      const at = now();
      const report = { valid: 0, invalid: [] };
      (Array.isArray(questions) ? questions : []).forEach((q, index) => {
        const { errors, warnings } = validateDraft(q, { skills });
        if (errors.length) report.invalid.push({ index, id: q?.id || null, errors, warnings });
        else report.valid += 1;
        db.drafts.push({ id: uid('dr'), status: 'draft', question: q, errors, warnings, importedAt: at, reviewedAt: null });
      });
      save();
      return { added: questions.length, report };
    }),

    listDrafts: ({ status } = {}) => call(() => {
      requireTeacher();
      return db.drafts.filter((d) => !status || d.status === status)
        .map((d) => ({ ...d, skill: skillView(d.question?.skill) }))
        .sort((a, b) => b.importedAt - a.importedAt);
    }),

    updateDraft: (id, question) => call(() => {
      requireTeacher();
      const d = db.drafts.find((x) => x.id === id);
      if (!d) throw new ApiError('not_found');
      const { errors, warnings } = validateDraft(question, { skills: [...content.skills.keys()] });
      Object.assign(d, { question, errors, warnings, status: d.status === 'rejected' ? 'rejected' : 'draft', reviewedAt: null });
      save();
      return { ...d, skill: skillView(question.skill) };
    }),

    reviewDraft: (id, decision) => call(() => {
      requireTeacher();
      const d = db.drafts.find((x) => x.id === id);
      if (!d) throw new ApiError('not_found');
      if (!['approved', 'rejected', 'draft'].includes(decision)) throw new ApiError('generic');
      if (decision === 'approved' && d.errors.length) throw new ApiError('validation');
      Object.assign(d, { status: decision, reviewedAt: now() });
      save();
      return { ok: true, status: d.status };
    }),

    getBankSummary: () => call(() => {
      requireTeacher();
      const count = (st) => db.drafts.filter((d) => d.status === st).length;
      return { demo: content.questions.length, approved: count('approved'), draft: count('draft'), rejected: count('rejected') };
    }),

    listReports: () => call(() => { requireTeacher(); return db.reports.slice().sort((a, b) => b.createdAt - a.createdAt); }),

    resolveReport: (id) => call(() => {
      requireTeacher();
      const r = db.reports.find((x) => x.id === id);
      if (r) r.status = 'resolved';
      save();
      return { ok: true };
    }),
  };
}
