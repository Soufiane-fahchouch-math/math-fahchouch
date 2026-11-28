// ─────────────────────────────────────────────────────────────
// OFFLINE-TOLERANT ANSWER QUEUE (pure core, tested).
// Every answer is first written to the device, then sent.
// If the network is down, answers wait and are sent when it returns —
// but ONLY if the server timer still accepts them (end + grace).
// For the same question only the latest choice is kept.
// ─────────────────────────────────────────────────────────────
import { acceptsAnswers } from './timer.js';

/** Adds/replaces an item (one per attempt+question, newest wins). */
export function mergeQueue(queue, item) {
  const rest = queue.filter((q) => !(q.attemptId === item.attemptId && q.questionId === item.questionId));
  const existing = queue.find((q) => q.attemptId === item.attemptId && q.questionId === item.questionId);
  if (existing && existing.clientAt > item.clientAt) return queue; // older event arrived late
  return [...rest, item];
}

/** Splits items into still-sendable and expired (timer over). */
export function partitionQueue(queue, { serverNow, endsAt, graceSeconds }) {
  const sendable = [];
  const expired = [];
  for (const item of queue) {
    const deadlineOk = acceptsAnswers({ now: serverNow, endsAt, graceSeconds }) && item.clientAt <= endsAt + graceSeconds * 1000;
    (deadlineOk ? sendable : expired).push(item);
  }
  return { sendable, expired };
}

/**
 * Persistent queue. `storage` is localStorage-like (getItem/setItem) or null (memory only).
 */
export function createAnswerQueue({ storage = null, key = 'mcf.answerQueue' } = {}) {
  let memory = [];
  const read = () => {
    if (!storage) return memory;
    try { return JSON.parse(storage.getItem(key) || '[]'); } catch { return []; }
  };
  const write = (q) => {
    memory = q;
    if (storage) { try { storage.setItem(key, JSON.stringify(q)); } catch { /* full or blocked */ } }
  };

  return {
    pending(attemptId) {
      const q = read();
      return attemptId ? q.filter((i) => i.attemptId === attemptId) : q;
    },
    enqueue(item) { write(mergeQueue(read(), item)); },
    remove(item) {
      write(read().filter((q) => !(q.attemptId === item.attemptId && q.questionId === item.questionId && q.clientAt === item.clientAt)));
    },
    clear(attemptId) { write(attemptId ? read().filter((i) => i.attemptId !== attemptId) : []); },

    /**
     * Sends pending answers of one attempt, oldest first.
     * send(item) must throw an error with code 'network' when offline.
     * @returns {Promise<{sent:number, dropped:number, remaining:number}>}
     */
    async flush(attemptId, send, timing) {
      const { sendable, expired } = partitionQueue(this.pending(attemptId), timing);
      expired.forEach((i) => this.remove(i));
      let sent = 0;
      let dropped = expired.length;
      for (const item of sendable.sort((a, b) => a.clientAt - b.clientAt)) {
        try {
          await send(item);
          this.remove(item);
          sent += 1;
        } catch (err) {
          if (err && err.code === 'network') break; // still offline: keep the rest
          this.remove(item); // refused by the server (closed, invalid): drop it
          dropped += 1;
        }
      }
      return { sent, dropped, remaining: this.pending(attemptId).length };
    },
  };
}
