/** Wraps an async action so a call made while one is running is ignored (a double tap). */
export function whileIdle(run: () => Promise<void>): () => Promise<void> {
  let busy = false;
  return async () => {
    if (busy) return;
    busy = true;
    try {
      await run();
    } finally {
      busy = false;
    }
  };
}
