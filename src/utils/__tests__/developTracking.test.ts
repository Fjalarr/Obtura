import {
  INITIAL_DEVELOP_TRACKING_STATE,
  MAX_PENDING_DEVELOPS,
  reduceDevelopState,
} from '@/utils/developTracking';

describe('developTracking', () => {
  it('increments developingCount on captured and flags queueFull at the limit of 3', () => {
    let state = INITIAL_DEVELOP_TRACKING_STATE;
    expect(state.developingCount).toBe(0);
    expect(state.queueFull).toBe(false);

    state = reduceDevelopState(state, { type: 'captured', shotId: 's1' });
    expect(state.developingCount).toBe(1);
    expect(state.queueFull).toBe(false);

    state = reduceDevelopState(state, { type: 'captured', shotId: 's2' });
    expect(state.developingCount).toBe(2);
    expect(state.queueFull).toBe(false);

    state = reduceDevelopState(state, { type: 'captured', shotId: 's3' });
    expect(state.developingCount).toBe(MAX_PENDING_DEVELOPS);
    expect(state.queueFull).toBe(true);
  });

  it('decrements developingCount on completed and failed and clears queueFull', () => {
    let state = INITIAL_DEVELOP_TRACKING_STATE;
    state = reduceDevelopState(state, { type: 'captured', shotId: 's1' });
    state = reduceDevelopState(state, { type: 'captured', shotId: 's2' });
    state = reduceDevelopState(state, { type: 'captured', shotId: 's3' });
    expect(state.queueFull).toBe(true);

    state = reduceDevelopState(state, { type: 'completed', shotId: 's1' });
    expect(state.developingCount).toBe(2);
    expect(state.queueFull).toBe(false);

    state = reduceDevelopState(state, { type: 'failed', shotId: 's2' });
    expect(state.developingCount).toBe(1);
    expect(state.queueFull).toBe(false);

    state = reduceDevelopState(state, { type: 'completed', shotId: 's3' });
    expect(state.developingCount).toBe(0);
    expect(state.pendingShotIds).toEqual([]);
  });

  it('ignores duplicate completed/failed events for the same shotId without double-decrementing', () => {
    let state = INITIAL_DEVELOP_TRACKING_STATE;
    state = reduceDevelopState(state, { type: 'captured', shotId: 's1' });
    state = reduceDevelopState(state, { type: 'captured', shotId: 's2' });
    expect(state.developingCount).toBe(2);

    state = reduceDevelopState(state, { type: 'completed', shotId: 's1' });
    expect(state.developingCount).toBe(1);

    // Duplicate completion for s1 must be a no-op
    state = reduceDevelopState(state, { type: 'completed', shotId: 's1' });
    expect(state.developingCount).toBe(1);

    // Late failed event for already-completed s1 must also be a no-op
    state = reduceDevelopState(state, { type: 'failed', shotId: 's1' });
    expect(state.developingCount).toBe(1);
  });

  it('replaces developingCount accurately on statusSync (including recovered spool jobs)', () => {
    let state = INITIAL_DEVELOP_TRACKING_STATE;
    state = reduceDevelopState(state, { type: 'captured', shotId: 's1' });

    // Foreground sync reports 3 pending (e.g. spool recovery)
    state = reduceDevelopState(state, { type: 'statusSync', pendingCount: 3 });
    expect(state.developingCount).toBe(3);
    expect(state.queueFull).toBe(true);

    // Later sync reports 0 pending and marks s1 completed
    state = reduceDevelopState(state, {
      type: 'statusSync',
      pendingCount: 0,
      completedShotIds: ['s1'],
    });
    expect(state.developingCount).toBe(0);
    expect(state.queueFull).toBe(false);
    expect(state.pendingShotIds).toEqual([]);

    // Subsequent duplicate event for s1 after statusSync does not go negative
    state = reduceDevelopState(state, { type: 'completed', shotId: 's1' });
    expect(state.developingCount).toBe(0);
  });
});
