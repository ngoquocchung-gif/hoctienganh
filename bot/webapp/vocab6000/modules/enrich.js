import { Store } from './storage.js';

const mem = new Map();

export async function getExtra(w, { generate = false } = {}) {
  if (mem.has(w.id)) return mem.get(w.id);
  if (Store.mode !== 'server') return null;
  try {
    const path = generate ? `/api/v6/word/${w.id}/enrich` : `/api/v6/word/${w.id}/cached`;
    const d = await Store.api(path);
    if (d.data) mem.set(w.id, d.data);
    return d.data || null;
  } catch (e) {
    if (generate) throw e;
    return null;
  }
}
