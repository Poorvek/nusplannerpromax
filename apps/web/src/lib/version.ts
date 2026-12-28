/** The version people see, set in apps/web/package.json. */
export const APP_VERSION = String(import.meta.env.VITE_APP_VERSION ?? 'dev');

/** With the exact build, for feedback: "2.0 (940bf52)". */
export const FULL_VERSION = `${APP_VERSION} (${String(import.meta.env.VITE_BUILD_ID ?? 'dev').slice(0, 7)})`;
