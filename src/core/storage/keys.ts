// Single source of truth for all AsyncStorage keys.
// Versioned keys (suffix _v2) allow future schema migrations without data loss.
export const STORAGE_KEYS = {
  PROFILE:          '@plugout_profile',
  FORUM_THREADS:    '@ev_forum_threads',
  FORUM_REPLIES:    (threadId: string) => `@ev_forum_replies_${threadId}`,
  SESSIONS:         '@plugout_sessions_v1',
  NEWS:             '@plugout_news_v1',
} as const;
