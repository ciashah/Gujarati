// Optional syncing through Supabase. The app always works from the local copy;
// this file sends changes up and brings other devices' changes down.
// Who may read or write what is enforced by the database, not here.
import * as S from './store.js';
import * as A from './audio.js';

// The publishable key is meant to be public: it grants nothing without a sign-in.
const BASE = 'https://tiphogdiuitigiamrmby.supabase.co';
const KEY = 'sb_publishable_3-TgbrYXZgy1IdYNhB5u5g_39WqXdZE';

class SignedOut extends Error {}
export class Refused extends Error {} // message is fit to show

async function http(path, { method = 'GET', token, body, headers = {}, blob = false } = {}) {
  const raw = body instanceof Blob;
  let r;
  try {
    r = await fetch(BASE + path, {
      method, body: raw ? body : body && JSON.stringify(body), signal: AbortSignal.timeout(20000),
      headers: { apikey: KEY, ...(token && { Authorization: `Bearer ${token}` }), ...(body && !raw && { 'Content-Type': 'application/json' }), ...headers },
    });
  } catch { throw new Refused('Couldn’t reach the server. Check the internet connection and try again.'); }
  if (!r.ok) {
    const info = await r.json().catch(() => ({}));
    const e = new Error(info.error || info.msg || info.message || `Error ${r.status}`);
    e.status = r.status; e.shown = Boolean(info.error && path.startsWith('/functions/'));
    throw e;
  }
  if (blob) return r.blob();
  const text = await r.text();
  return text ? JSON.parse(text) : null;
}
const keep = (d) => ({ access: d.access_token, refresh: d.refresh_token, expires: d.expires_at, uid: d.user.id });

// ---- sessions ----
const refreshing = new Map(); // a refresh token works once, so never refresh twice in parallel
async function token(session, changed) {
  if (session.expires - 60 > Date.now() / 1000) return session.access;
  if (!refreshing.has(session)) {
    refreshing.set(session, (async () => {
      try {
        const d = await http('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: session.refresh } });
        Object.assign(session, keep(d)); changed();
      } catch (e) { if ([400, 401, 403].includes(e.status)) throw new SignedOut(); throw e; }
    })().finally(() => refreshing.delete(session)));
  }
  await refreshing.get(session);
  return session.access;
}

// ---- parent account ----
const PKEY = 'bolo-parent';
let parent = null;
try { parent = JSON.parse(localStorage.getItem(PKEY)); } catch { /* signed out */ }
const keepParent = () => { if (parent?.stay) localStorage.setItem(PKEY, JSON.stringify(parent)); };
export const parentEmail = () => parent?.email || null;
const parentToken = async () => {
  if (!parent) throw new Refused('Please sign in again.');
  try { return await token(parent, keepParent); } catch (e) {
    if (e instanceof SignedOut) { forgetParent(); throw new Refused('Please sign in again.'); }
    throw e;
  }
};
function forgetParent() { parent = null; localStorage.removeItem(PKEY); }
export async function parentSignIn(email, password, stay) {
  let d;
  try { d = await http('/auth/v1/token?grant_type=password', { method: 'POST', body: { email, password } }); } catch (e) {
    if (e.status === 400) throw new Refused('That email or password isn’t right.');
    if (e.status === 429) throw new Refused('Too many tries. Wait a few minutes.');
    throw e;
  }
  const s = { ...keep(d), email, stay };
  const rows = await http('/rest/v1/parents?select=family_id', { token: s.access });
  if (!rows.length) throw new Refused('This account isn’t set up as a parent yet.');
  parent = { ...s, familyId: rows[0].family_id }; keepParent();
}
export async function parentSignOut() {
  const t = parent?.access; forgetParent();
  if (t) await http('/auth/v1/logout?scope=local', { method: 'POST', token: t }).catch(() => {});
}
// Leaving the parent area on a shared iPad ends the session unless "stay signed in" was ticked.
export function leaveParent() { if (parent && !parent.stay) parentSignOut(); }

async function family(action, body = {}, t) {
  try { return await http('/functions/v1/family', { method: 'POST', token: t, body: { action, ...body } }); } catch (e) {
    if (e.shown) throw new Refused(e.message);
    throw e;
  }
}
export const children = async () => http('/rest/v1/children?select=id,name&order=created_at', { token: await parentToken() });
export const newCode = async (childId) => (await family('code', { childId }, await parentToken())).code;
export const removeChild = async (childId) => family('remove-child', { childId }, await parentToken());
export const wipe = async () => family('wipe', {}, await parentToken());
export async function childDocs(childId) {
  const rows = await http(`/rest/v1/progress?select=doc&child_id=eq.${childId}`, { token: await parentToken() });
  return rows.map((r) => r.doc);
}
export async function downloadAll() {
  const t = await parentToken();
  const [kids, progress, phrases, recordings] = await Promise.all(['children?select=id,name,created_at', 'progress?select=*', 'phrases?select=*', 'clips?select=*']
    .map((q) => http(`/rest/v1/${q}`, { token: t })));
  return { app: 'bolo-online', savedAt: new Date().toISOString(), children: kids, progress, phrases, recordings };
}

// ---- connecting this device ----
export const redeem = (code) => family('redeem', { code });
export async function linkProfile(profileId, childId) {
  const t = await parentToken();
  const id = childId || (await family('add-child', { name: S.nameOf(profileId) }, t)).id;
  S.setLink(profileId, await redeem(await newCode(id)));
  return syncNow();
}

// ---- syncing ----
let running = null, again = false, timer = null, last = null, listener = () => {};
export const lastSync = () => last;
export const onSynced = (fn) => { listener = fn; };
export function syncSoon(ms = 3000) { clearTimeout(timer); timer = setTimeout(syncNow, ms); }
export function syncNow() {
  if (running) { again = true; return running; }
  running = (async () => {
    let changed = false;
    do {
      again = false;
      try { changed = await round() || changed; } catch (e) { if (!(e instanceof Refused)) console.warn('Sync will try again later', e); break; }
    } while (again);
    return changed;
  })().finally(() => { running = null; });
  running.then((changed) => { if (changed) listener(); });
  return running;
}
async function round() {
  const linked = S.linked();
  if (!linked.length || navigator.onLine === false) return false;
  let changed = false, shared = null;
  for (const p of linked) {
    try {
      const t = await token(p.link.session, S.persist);
      const { childId, session } = p.link;
      if (p.rev !== p.pushed) {
        const rev = p.rev;
        await http('/rest/v1/progress?on_conflict=child_id,device_id', { method: 'POST', token: t,
          headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
          body: { child_id: childId, device_id: session.uid, doc: S.docOf(p), updated_at: new Date().toISOString() } });
        p.pushed = rev; S.persist();
      }
      const rows = await http(`/rest/v1/progress?select=device_id,doc&child_id=eq.${childId}`, { token: t });
      // Our own row is always there once sent. If it's gone, a parent removed this child online.
      if (!rows.some((r) => r.device_id === session.uid)) throw new SignedOut();
      changed = S.takeDocs(p, rows.filter((r) => r.device_id !== session.uid).map((r) => r.doc)) || changed;
      shared ||= p.link;
    } catch (e) {
      // Removed by a parent, or signed out remotely: keep the local copy, stop syncing.
      if (e instanceof SignedOut || e.status === 401 || e.status === 403) { p.link.broken = true; S.persist(); changed = true; } else throw e;
    }
  }
  if (shared) {
    changed = await syncPhrases(shared) || changed;
    changed = await syncClips(shared) || changed;
    last = new Date();
  }
  return changed;
}
const upsert = (table, keys, body, t) => http(`/rest/v1/${table}?on_conflict=${keys}`, { method: 'POST', token: t, body,
  headers: { Prefer: 'resolution=merge-duplicates,return=minimal' } });

async function syncPhrases(link) {
  const t = await token(link.session, S.persist);
  const changed = S.takePhrases(await http('/rest/v1/phrases?select=id,gu,ro,en,deleted,at', { token: t }));
  const mine = S.dirtyPhrases();
  if (mine.length) {
    await upsert('phrases', 'family_id,id', mine.map(({ id, gu, ro, en, deleted, at }) => ({ family_id: link.familyId, id, gu: gu || '', ro, en, deleted: Boolean(deleted), at })), t);
    S.cleanPhrases(mine);
  }
  return changed;
}
const EXT = { 'audio/mp4': 'm4a', 'audio/x-m4a': 'm4a', 'audio/webm': 'webm', 'audio/wav': 'wav', 'audio/mpeg': 'mp3', 'audio/ogg': 'ogg' };
async function syncClips(link) {
  let changed = false;
  const meta = S.clipMeta();
  for (const id of A.clipIds()) meta[id] ||= { at: 1, dirty: true }; // recorded before syncing existed
  const rows = await http('/rest/v1/clips?select=line_id,path,deleted,at', { token: await token(link.session, S.persist) });
  for (const r of rows) {
    const mine = meta[r.line_id];
    if (mine && mine.at >= r.at) { if (mine.at === r.at) mine.dirty = false; continue; }
    const blob = r.deleted ? null : await http(`/storage/v1/object/authenticated/voices/${r.path}`, { token: await token(link.session, S.persist), blob: true });
    if ((meta[r.line_id]?.at || 0) >= r.at) continue; // re-recorded here while downloading
    if (blob) await A.saveClip(r.line_id, blob, true); else await A.deleteClip(r.line_id, true);
    meta[r.line_id] = { at: r.at, dirty: false };
    S.persist(); changed = true;
  }
  for (const [id, m] of Object.entries(meta)) {
    if (!m.dirty) continue;
    const at = m.at, blob = A.blobOf(id), t = await token(link.session, S.persist);
    let path = null;
    if (blob) {
      const type = EXT[blob.type] ? blob.type : 'audio/mp4';
      path = `${link.familyId}/${crypto.randomUUID()}.${EXT[type]}`;
      try { await http(`/storage/v1/object/voices/${path}`, { method: 'POST', token: t, body: blob, headers: { 'Content-Type': type } }); } catch (e) {
        if (e.status === 413 || e.status === 400) { console.warn('Recording not accepted', id, e); continue; } // don't let one file block the rest
        throw e;
      }
    }
    await upsert('clips', 'family_id,line_id', { family_id: link.familyId, line_id: id, path, deleted: !blob, at }, t);
    if (meta[id].at === at) meta[id].dirty = false;
    S.persist();
  }
  S.persist();
  return changed;
}

export function startSync() {
  S.onChange(() => syncSoon());
  A.onClipChange((id) => { S.clipMeta()[id] = { at: Date.now(), dirty: true }; S.persist(); syncSoon(); });
  addEventListener('online', () => syncSoon(500));
  document.addEventListener('visibilitychange', () => { if (document.hidden) { if (S.linked().some((p) => p.rev !== p.pushed)) syncNow(); } else syncSoon(500); });
  setInterval(() => { if (!document.hidden) syncNow(); }, 5 * 60000);
  syncNow();
}
