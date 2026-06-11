import type { OpenBotState, Storage } from '@meetopenbot/plugin-sdk';

export interface PersistedOrigamiState {
  origamiAgentId?: string;
  focusTableIds?: string[];
}

const asRecord = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};

export const readPersistedState = (state: OpenBotState): PersistedOrigamiState => {
  const source = state.threadDetails?.state ?? state.channelDetails?.state;
  const record = asRecord(source) as PersistedOrigamiState;
  return {
    origamiAgentId:
      typeof record.origamiAgentId === 'string' ? record.origamiAgentId : undefined,
    focusTableIds: Array.isArray(record.focusTableIds)
      ? record.focusTableIds.filter((id): id is string => typeof id === 'string')
      : undefined,
  };
};

export const persistOrigamiState = async (
  state: OpenBotState,
  storage: Storage,
  patch: PersistedOrigamiState,
): Promise<void> => {
  if (state.threadId) {
    await storage.patchThreadState({
      channelId: state.channelId,
      threadId: state.threadId,
      state: patch,
    });
    return;
  }
  await storage.patchChannelState({ channelId: state.channelId, state: patch });
};
