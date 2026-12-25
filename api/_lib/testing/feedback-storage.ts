/** In-memory PostgREST fixture shared by handler and browser integration tests. */
export function feedbackTestStorage() {
  type Row = { id: string; status: string; created_at: string; context: Record<string, unknown>; [key: string]: unknown };
  const rows = new Map<string, Row>();
  const calls: { url: URL; init: RequestInit }[] = [];
  const fetcher: typeof fetch = async (input, init = {}) => {
    const url = new URL(String(input));
    calls.push({ url, init });
    if (url.pathname.startsWith('/storage/')) return new Response(null, { status: 201 });
    if (url.pathname !== '/rest/v1/feedback') return new Response(null, { status: 404 });
    if (init.method === 'POST') {
      const body = JSON.parse(String(init.body));
      rows.set(body.id, { ...body, status: 'new', created_at: new Date().toISOString() });
      return new Response(null, { status: 201 });
    }
    const eq = (key: string) => url.searchParams.get(key)?.replace(/^eq\./, '');
    let found = [...rows.values()].filter((row) => {
      if (eq('id') && row.id !== eq('id')) return false;
      if (eq('context->>tracking_hash') && row.context.tracking_hash !== eq('context->>tracking_hash')) return false;
      const revision = url.searchParams.get('context->>resolution_revision');
      if (revision === 'is.null' && row.context.resolution_revision != null) return false;
      if (revision?.startsWith('eq.') && row.context.resolution_revision !== revision.slice(3)) return false;
      if (url.searchParams.has('plan_code') && !row.plan_code) return false;
      return true;
    });
    if (init.method === 'PATCH') {
      const body = JSON.parse(String(init.body));
      found.forEach((row) => Object.assign(row, body));
      return new Response(JSON.stringify(found.map((row) => ({ id: row.id }))), { headers: { 'content-type': 'application/json' } });
    }
    const select = url.searchParams.get('select');
    if (select?.includes('resolution_note:'))
      return Response.json(found.slice(0, 1).map((row) => ({ status: row.status, created_at: row.created_at, resolution_note: row.context.resolution_note ?? null })));
    if (select === 'context') return Response.json(found.map((row) => ({ context: row.context })));
    if (select === 'id') return Response.json(found.map((row) => ({ id: row.id })));
    return Response.json(found);
  };
  return { rows, calls, fetcher };
}
