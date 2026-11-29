/**
 * Vector Clock implementation for Distributed Causal Ordering
 */

export type VectorClock = Record<string, number>;

export class VectorClockOps {
  static create(): VectorClock {
    return {};
  }

  static clone(clock: VectorClock): VectorClock {
    return { ...clock };
  }

  static increment(clock: VectorClock, clientId: string): VectorClock {
    const updated = { ...clock };
    updated[clientId] = (updated[clientId] || 0) + 1;
    return updated;
  }

  static merge(clockA: VectorClock, clockB: VectorClock): VectorClock {
    const result: VectorClock = { ...clockA };
    for (const [key, val] of Object.entries(clockB)) {
      result[key] = Math.max(result[key] || 0, val);
    }
    return result;
  }

  /**
   * Compares two vector clocks:
   * 'EQUAL'      -> A == B
   * 'BEFORE'     -> A strictly happened before B (A < B)
   * 'AFTER'      -> A strictly happened after B (A > B)
   * 'CONCURRENT' -> Concurrent / divergent edits (A || B) -> requires conflict resolution
   */
  static compare(clockA: VectorClock, clockB: VectorClock): 'EQUAL' | 'BEFORE' | 'AFTER' | 'CONCURRENT' {
    const allKeys = Array.from(new Set([...Object.keys(clockA), ...Object.keys(clockB)]));
    let hasGreater = false;
    let hasLesser = false;

    for (const key of allKeys) {
      const valA = clockA[key] || 0;
      const valB = clockB[key] || 0;
      if (valA > valB) hasGreater = true;
      if (valA < valB) hasLesser = true;
    }

    if (hasGreater && hasLesser) {
      return 'CONCURRENT';
    }
    if (hasGreater && !hasLesser) {
      return 'AFTER';
    }
    if (!hasGreater && hasLesser) {
      return 'BEFORE';
    }
    return 'EQUAL';
  }
}
