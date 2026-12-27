/**
 * Serialize async persistence operations so concurrent task callbacks cannot
 * race atomic file replacements or leave an older snapshot as the final state.
 */
export function createSerialQueue() {
  let tail = Promise.resolve();
  return function enqueue(operation) {
    if (typeof operation !== "function") throw new Error("A persistence operation is required");
    const current = tail.then(() => operation());
    // A failed operation is reported to its caller but must not poison later work.
    tail = current.catch(() => {});
    return current;
  };
}
