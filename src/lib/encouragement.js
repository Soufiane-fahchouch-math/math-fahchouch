// Picks the encouragement message key for a score /20.
// Thresholds live in config (SETTINGS.encouragement); the texts in the
// locale files under "encouragement.<key>" (warm, respectful, never sarcastic).
import { SETTINGS } from '../config/settings.js';

export function encouragementKey(score, thresholds = SETTINGS.encouragement) {
  const sorted = [...thresholds].sort((a, b) => b.min - a.min);
  const hit = sorted.find((th) => score >= th.min);
  return (hit || sorted[sorted.length - 1]).key;
}
