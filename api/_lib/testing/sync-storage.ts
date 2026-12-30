/** In-memory stand-in for the synced_plans table, shared by handler and browser tests. */
export function syncTestStorage() {
  const rows = new Map<string, { id: string; revision: number; data: string; updated_at: string }>();
  const fetcher: typeof fetch = async (input, init = {}) => {
    const url = new URL(String(input));
    if (url.pathname !== '/rest/v1/synced_plans') return new Response(null, { status: 404 });
    const eq = (key: string) => url.searchParams.get(key)?.replace(/^eq\./, '');
    if (init.method === 'POST') {
      const body = JSON.parse(String(init.body)) as { id: string; data: string };
      if (rows.has(body.id)) return new Response(null, { status: 409 });
      rows.set(body.id, { ...body, revision: 1, updated_at: new Date().toISOString() });
      return new Response(null, { status: 201 });
    }
    const before = url.searchParams.get('updated_at')?.replace(/^lt\./, '');
    if (init.method === 'DELETE' && before) {
      rows.forEach((r) => r.updated_at < before && rows.delete(r.id));
      return new Response(null, { status: 204 });
    }
    const row = rows.get(eq('id')!);
    const found = row && (!eq('revision') || String(row.revision) === eq('revision')) ? [row] : [];
    if (init.method === 'PATCH') found.forEach((r) => Object.assign(r, JSON.parse(String(init.body))));
    if (init.method === 'DELETE') {
      found.forEach((r) => rows.delete(r.id));
      return new Response(null, { status: 204 });
    }
    return Response.json(found);
  };
  return { rows, fetcher };
}
