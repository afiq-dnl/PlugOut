// Single source of truth for all AsyncStorage keys.
// Versioned keys (suffix _v2) allow future schema migrations without data loss.
export const STORAGE_KEYS = {
  PROFILE:       '@ev_navigator_profile',
  FORUM_THREADS: '@ev_forum_threads',
  FORUM_REPLIES: (threadId: string) => `@ev_forum_replies_${threadId}`,
} as const;
