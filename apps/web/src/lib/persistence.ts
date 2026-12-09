export type PersistenceState = 'persistent' | 'best-effort' | 'unsupported';

/**
 * Ask the browser to keep this site's data instead of clearing it under storage pressure or
 * after a period without visits (Safari). Browsers may say no; installed apps are more likely to get it.
 */
export async function requestPersistentStorage(): Promise<PersistenceState> {
  if (!navigator.storage?.persist) return 'unsupported';
  if (await navigator.storage.persisted()) return 'persistent';
  return (await navigator.storage.persist()) ? 'persistent' : 'best-effort';
}
