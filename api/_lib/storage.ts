/** Keep storage outages inside the API's JSON contract without exposing secrets. */
export class StorageError extends Error {
  constructor(
    message: string,
    readonly hostname?: string,
  ) {
    super(message);
  }
}

const NETWORK_CODES = new Set(['ENOTFOUND', 'EAI_AGAIN', 'ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT', 'UND_ERR_CONNECT_TIMEOUT', 'UND_ERR_HEADERS_TIMEOUT']);

function networkCode(error: unknown): string | undefined {
  const e = error as { code?: unknown; cause?: { code?: unknown } } | null;
  const code = e?.cause?.code ?? e?.code;
  return typeof code === 'string' && NETWORK_CODES.has(code) ? code : undefined;
}

export async function requestStorage(url: string, init: RequestInit, fetchImpl: typeof fetch): Promise<Response> {
  // Reading can be retried; repeating a write could save the same feedback twice.
  const tries = !init.method || init.method === 'GET' ? 2 : 1;
  for (let attempt = 0; attempt < tries; attempt++) {
    try {
      return await fetchImpl(url, { ...init, signal: AbortSignal.timeout(10_000) });
    } catch (error) {
      if (attempt + 1 < tries) continue;
      const code = networkCode(error);
      const timedOut = error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError');
      // The signed-in admin can identify a paused or misconfigured project without seeing keys.
      const hostname = code === 'ENOTFOUND' ? new URL(url).hostname : undefined;
      throw new StorageError(
        timedOut ? 'Feedback storage took too long to respond. Please try again.' : `Could not reach feedback storage${code ? ` (${code})` : ''}. Please try again.`,
        hostname,
      );
    }
  }
  throw new StorageError('Could not reach feedback storage. Please try again.');
}

export async function storageRows(response: Response): Promise<Record<string, unknown>[]> {
  const rows: unknown = await response.json().catch(() => null);
  if (!Array.isArray(rows) || rows.some((row) => !row || typeof row !== 'object' || Array.isArray(row))) {
    throw new StorageError('Feedback storage returned an unreadable response. Please try again.');
  }
  return rows;
}
