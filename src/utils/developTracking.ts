/**
 * Pure state machine tracking in-flight background film/RAW developments.
 * Protects UI counters against duplicate `onDevelopComplete` / `onDevelopFailed`
 * events and reconciles accurately with native `getDevelopStatusAsync`.
 */

export const MAX_PENDING_DEVELOPS = 3;
const MAX_SETTLED_HISTORY = 200;

export interface DevelopTrackingState {
  pendingShotIds: readonly string[];
  developingCount: number;
  queueFull: boolean;
  settledShotIds: readonly string[];
}

export type DevelopTrackingEvent =
  | { type: 'captured'; shotId: string }
  | { type: 'completed'; shotId: string }
  | { type: 'failed'; shotId: string }
  | { type: 'statusSync'; pendingCount: number; completedShotIds?: readonly string[] };

export const INITIAL_DEVELOP_TRACKING_STATE: DevelopTrackingState = {
  pendingShotIds: [],
  developingCount: 0,
  queueFull: false,
  settledShotIds: [],
};

function appendSettled(
  settled: readonly string[],
  shotIds: readonly string[],
): readonly string[] {
  if (shotIds.length === 0) return settled;
  const existing = new Set(settled);
  const additions: string[] = [];
  for (const id of shotIds) {
    if (!existing.has(id)) {
      existing.add(id);
      additions.push(id);
    }
  }
  if (additions.length === 0) return settled;
  const combined = [...settled, ...additions];
  return combined.length > MAX_SETTLED_HISTORY
    ? combined.slice(combined.length - MAX_SETTLED_HISTORY)
    : combined;
}

export function reduceDevelopState(
  state: DevelopTrackingState,
  event: DevelopTrackingEvent,
): DevelopTrackingState {
  switch (event.type) {
    case 'captured': {
      if (
        state.pendingShotIds.includes(event.shotId) ||
        state.settledShotIds.includes(event.shotId)
      ) {
        return state;
      }
      const nextPending = [...state.pendingShotIds, event.shotId];
      const nextCount = Math.max(nextPending.length, state.developingCount + 1);
      return {
        pendingShotIds: nextPending,
        developingCount: nextCount,
        queueFull: nextCount >= MAX_PENDING_DEVELOPS,
        settledShotIds: state.settledShotIds,
      };
    }

    case 'completed':
    case 'failed': {
      if (state.settledShotIds.includes(event.shotId)) {
        return state;
      }
      const nextPending = state.pendingShotIds.filter((id) => id !== event.shotId);
      const nextCount = Math.max(0, state.developingCount - 1);
      return {
        pendingShotIds: nextPending,
        developingCount: nextCount,
        queueFull: nextCount >= MAX_PENDING_DEVELOPS,
        settledShotIds: appendSettled(state.settledShotIds, [event.shotId]),
      };
    }

    case 'statusSync': {
      const normalizedCount = Math.max(0, Math.floor(event.pendingCount));
      const completedIds = event.completedShotIds ?? [];
      const completedSet = new Set(completedIds);
      const nextPending =
        normalizedCount === 0
          ? []
          : state.pendingShotIds.filter((id) => !completedSet.has(id));
      return {
        pendingShotIds: nextPending,
        developingCount: normalizedCount,
        queueFull: normalizedCount >= MAX_PENDING_DEVELOPS,
        settledShotIds: appendSettled(state.settledShotIds, completedIds),
      };
    }
  }
}
