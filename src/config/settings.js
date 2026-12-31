// ─────────────────────────────────────────────────────────────
// ALL TUNABLE VALUES IN ONE PLACE.
// Change a number here → the whole site follows (and the tests).
// The same defaults are repeated in the SQL migration
// (supabase/migrations/0001_schema.sql, column defaults); keep both
// in sync. A value set on a specific exam always wins over these.
// ─────────────────────────────────────────────────────────────
export const SETTINGS = Object.freeze({
  /** Site identity — the ONLY place where the site name is written.
   *  index.html, manifest.webmanifest and styleguide/index.html get it at deploy time
   *  (tools/apply-site-settings.mjs); the app reads it from here. */
  site: Object.freeze({
    name: 'Fahchouch Math',
    shortName: 'Fahchouch Math',
    /** If the name contains " · ", the header shows a coloured dot there. */
    separator: ' · ',
    themeColor: '#f8f4ea',
    backgroundColor: '#f8f4ea',
    /** Author: the name is shown in the footer, the e-mail on the home page and in the footer. */
    author: Object.freeze({
      name: 'Soufiane Fahchouch',
      email: 'soufiane.fahchouch.1@gmail.com',
    }),
    description: Object.freeze({
      fr: 'Contrôles de maths en ligne, cours, corrections détaillées et entraînement personnalisé.',
      en: 'Online maths tests, courses, detailed corrections and personal practice.',
    }),
  }),

  exam: Object.freeze({
    /** Wrong answer = − penalty × question points (0.25 = a quarter). */
    defaultPenalty: 0.25,
    /** Minutes after the window opens during which a student may still start. */
    lateEntryMinutes: 5,
    /** Seconds after the timer ends during which answers are still accepted (network delay). */
    graceSeconds: 30,
    /** Final score scale and rounding. */
    scoreScale: 20,
    scoreDecimals: 2,
    /** Every exam question has exactly this many options (+ "Je ne sais pas"). */
    optionsPerQuestion: 6,
    /** Leave-tab rule: 1st leave = warning, at this count = attempt closed. */
    leaveLimit: 2,
    /** Ignore a second "leave" event arriving within this delay (same leave). */
    leaveDebounceMs: 1500,
    /** Timer chip turns amber / red under these remaining times. */
    timerWarningSeconds: 300,
    timerDangerSeconds: 60,
    /** "Finished very fast" suspicious signal: under this fraction of the duration. */
    suspiciousFastRatio: 0.2,
    /** Identical wrong-answer patterns: at least this many shared wrong answers. */
    suspiciousSameWrongMin: 3,
  }),

  /** Invisible visit counter (GoatCounter, free, no cookie). Only a clean path such as
   *  "/niveau/sm/1bac" is sent — see src/lib/visites.js. '' = switched off. */
  analytics: Object.freeze({
    goatcounter: 'https://soufiane-fahchouch.goatcounter.com/count',
  }),

  practice: Object.freeze({
    /** Mini-bank size by difficulty of the missed question. */
    miniBankSize: Object.freeze({ easy: 3, medium: 4, hard: 5 }),
    /** Skill mastered when at least `need` of the last `window` answers are correct. */
    mastery: Object.freeze({ need: 2, window: 3 }),
  }),

  /** Encouragement message by score /20 (first matching "min" from the top). Texts in locale files. */
  encouragement: Object.freeze([
    { min: 18, key: 'outstanding' },
    { min: 16, key: 'excellent' },
    { min: 14, key: 'veryGood' },
    { min: 12, key: 'good' },
    { min: 10, key: 'passed' },
    { min: 7, key: 'almost' },
    { min: 0, key: 'keepGoing' },
  ]),

  ui: Object.freeze({
    fontScale: Object.freeze({ min: 0.85, max: 1.6, step: 0.15 }),
    autosaveRetryMs: 4000,
  }),
});
