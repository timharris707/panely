/**
 * Process-local sequencing is only a latency optimization. SQLite revision CAS
 * remains the correctness boundary across processes and after restarts.
 */
const sessionTails = new Map<string, Promise<void>>();

export async function withAdvisorySessionLock<T>(sessionId: string, operation: () => Promise<T> | T): Promise<T> {
  const previous = sessionTails.get(sessionId) ?? Promise.resolve();
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const tail = previous.catch(() => undefined).then(() => gate);
  sessionTails.set(sessionId, tail);

  await previous.catch(() => undefined);
  try {
    return await operation();
  } finally {
    release();
    if (sessionTails.get(sessionId) === tail) sessionTails.delete(sessionId);
  }
}

export function advisorySessionLockCount() {
  return sessionTails.size;
}
