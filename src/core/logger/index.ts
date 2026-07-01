// Centralised logger — debug logs are stripped in production builds.
// Replace the error handler with Sentry/Bugsnag when you add crash reporting.
const isDev = typeof __DEV__ !== 'undefined' && __DEV__;

export const logger = {
  debug: (msg: string, ...args: unknown[]) => {
    if (isDev) console.log(`[DEBUG] ${msg}`, ...args);
  },
  info: (msg: string, ...args: unknown[]) => {
    if (isDev) console.info(`[INFO] ${msg}`, ...args);
  },
  warn: (msg: string, ...args: unknown[]) => {
    console.warn(`[WARN] ${msg}`, ...args);
  },
  error: (msg: string, error?: unknown) => {
    console.error(`[ERROR] ${msg}`, error);
  },
};
