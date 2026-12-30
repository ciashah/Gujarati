// Profiles, progress and custom phrases (localStorage).
import { UNITS, CONVOS } from './content.js';

const KEY = 'gujarati-v1';
const DAY = 86400000;
const GAPS = [0, 1, 3, 7, 14, 30]; // days until next review, by strength 0-5

const blank = { profiles: [], parent: null, show: 'both', custom: [], clips: {} };
let state = blank;
try { state = { ...blank, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { /* start fresh */ }

const save = () => localStorage.setItem(KEY, JSON.stringify(state));
export const persist = save;
let changed = () => {};
export const onChange = (fn) => { changed = fn; };
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

// ---- who is signed in ----
// Kept in memory only, so opening the app always asks for a PIN.
// This keeps siblings out of each other's profiles. It is not strong security:
// everything lives on this device, and someone with developer tools could get at it.
let current = null, parentOpen = false;
const byId = (id) => state.profiles.find((p) => p.id === id) || null;
const lockOf = (who) => (who === 'parent' ? state.parent : byId(who)?.pin);

export const people = () => state.profiles.map((p) => ({ id: p.id, name: p.name, hasPin: Boolean(p.pin) }));
export const me = () => byId(current);
export const isParent = () => parentOpen;
export const hasParent = () => Boolean(state.parent);
export function lock() { current = null; parentOpen = false; }
export const nameTaken = (name) => state.profiles.some((p) => p.name.toLowerCase() === name.toLowerCase());

async function digest(pin, salt) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salt + pin));
  return [...new Uint8Array(bytes)].map((x) => x.toString(16).padStart(2, '0')).join('');
}
async function newPin(pin) {
  const salt = uid() + uid();
  return { salt, hash: await digest(pin, salt), tries: 0, until: 0 };
}
// Returns null when the PIN is right, otherwise a message to show.
async function check(who, pin) {
  const l = lockOf(who);
  if (!l) return 'No PIN is set yet.';
  const wait = Math.ceil((l.until - Date.now()) / 1000);
  if (wait > 0) return `Too many tries. Wait ${wait} seconds.`;
  if (await digest(pin, l.salt) === l.hash) { l.tries = 0; save(); return null; }
  l.tries++;
  if (l.tries >= 5) { l.tries = 0; l.until = Date.now() + 60000; save(); return 'Too many tries. Wait a minute.'; }
  save();
  return 'That PIN isn’t right.';
}
export async function unlock(who, pin) {
  const problem = await check(who, pin);
  if (problem) return problem;
  if (who === 'parent') { current = null; parentOpen = true; } else { parentOpen = false; current = who; }
  return null;
}
export async function addProfile(name, pin) {
  const p = { id: uid(), name, seen: {}, days: [], pin: await newPin(pin) };
  state.profiles.push(p); save();
  parentOpen = false; current = p.id;
}
// For a profile without a PIN: made before PINs existed, or reset by a parent.
export async function claim(id, pin) {
  const p = byId(id);
  if (!p || p.pin) return;
  p.pin = await newPin(pin); save();
  parentOpen = false; current = id;
}
export async function changePin(old, pin) {
  const problem = await check(current, old);
  if (problem) return problem;
  me().pin = await newPin(pin); save();
  return null;
}
export async function createParent(pin) {
  if (state.parent) return;
  state.parent = await newPin(pin); save();
  current = null; parentOpen = true;
}
export function resetPin(id) { if (parentOpen && byId(id)) { byId(id).pin = null; save(); } }
export function removeProfile(id) {
  if (!parentOpen) return;
  state.profiles = state.profiles.filter((p) => p.id !== id); save();
}

export const show = () => state.show;
export function setShow(v) { state.show = v; save(); }

export function units() {
  const ours = customPhrases();
  if (!ours.length) return UNITS;
  return [...UNITS, {
    id: 'ours', title: 'Our family’s phrases', blurb: 'The things only we say',
    phrases: ours.map(({ id, gu, ro, en }) => ({ id, gu, ro, en, unit: 'ours' })),
  }];
}
export const customPhrases = () => state.custom.filter((c) => !c.deleted);
export function addCustom(p) { state.custom.push({ ...p, at: Date.now(), dirty: true }); save(); changed(); }
export function removeCustom(id) {
  const c = state.custom.find((x) => x.id === id);
  if (c) Object.assign(c, { deleted: true, at: Date.now(), dirty: true }); // kept as a marker so other devices remove it too
  save(); changed();
}
export function mergeCustom(list) {
  for (const c of list) {
    if (!c || typeof c.id !== 'string' || typeof c.ro !== 'string' || typeof c.en !== 'string') continue;
    if (!state.custom.some((x) => x.id === c.id)) {
      state.custom.push({ id: c.id, gu: String(c.gu || ''), ro: c.ro, en: c.en, at: 1, dirty: true });
    }
  }
  save(); changed();
}

export const allPhrases = () => units().flatMap((u) => u.phrases);
export const phrase = (id) => allPhrases().find((p) => p.id === id);
export const strength = (id) => me()?.seen[id]?.box || 0;

const today = () => new Date().toLocaleDateString('en-CA');
export function grade(id, ok) {
  const p = me(); if (!p) return;
  const old = p.seen[id];
  const day = ((p.daily ||= {})[today()] ||= { ok: 0, miss: 0 });
  day[ok ? 'ok' : 'miss']++;
  const missed = (old?.missed || 0) + (ok ? 0 : 1);
  let box = old?.box || 0;
  if (!ok) box = 1;
  // Repeating a phrase before it is due is good practice, but doesn't prove long-term memory.
  else if (!old || old.due <= Date.now()) box = Math.min(5, box + 1);
  else { markDay(p); return; }
  const start = new Date(); start.setHours(0, 0, 0, 0);
  p.seen[id] = { box, missed, at: Date.now(), due: ok ? start.getTime() + GAPS[box] * DAY : Date.now() };
  markDay(p);
}
function markDay(p) {
  const t = today();
  if (!p.days.includes(t)) p.days.push(t);
  touch(p);
}
export const daysThisWeek = () => {
  const cut = new Date(Date.now() - 6 * DAY).toLocaleDateString('en-CA');
  return me() ? totals(me()).days.filter((d) => d >= cut).length : 0;
};
export const due = () => allPhrases()
  .filter((p) => me()?.seen[p.id] && me().seen[p.id].due <= Date.now())
  .sort((a, b) => me().seen[a.id].due - me().seen[b.id].due);

// ---- reward coins ----
// One coin for getting every question in a topic's challenge right, once per topic per day.
// Coins are kept as "date:topic", so the same coin won on two devices only counts once.
export const COINS_PER_REWARD = 50, REWARD_POUNDS = 5;
const purse = (n) => ({ coins: n, pounds: Math.floor(n / COINS_PER_REWARD) * REWARD_POUNDS, toNext: COINS_PER_REWARD - (n % COINS_PER_REWARD) });
export const myPurse = () => purse(me() ? totals(me()).coins.length : 0);
// The family's own phrases don't earn coins: a child could add one easy phrase and win every day.
export const canEarn = (unitId) => unitId !== 'ours';
export const coinToday = (unitId) => Boolean(me()) && totals(me()).coins.includes(`${today()}:${unitId}`);
export function awardCoin(unitId) {
  const p = me();
  if (!p || !canEarn(unitId) || coinToday(unitId)) return false;
  (p.coins ||= []).push(`${today()}:${unitId}`); touch(p);
  return true;
}

export function finishConvo(id) {
  const p = me(); if (!p) return;
  (p.convos ||= {})[id] = (p.convos[id] || 0) + 1; touch(p);
}

// Everything a progress report shows. Only for the signed-in person, or a parent.
export function report(id) {
  const p = id === current || parentOpen ? byId(id) : null;
  return p && buildReport(p);
}
export function reportFrom(name, docs) {
  if (!parentOpen) return null;
  const p = { name, seen: {}, days: [], remote: [] };
  takeDocs(p, docs);
  return buildReport(p);
}
function buildReport(person) {
  const p = { ...person, ...totals(person) };
  const all = allPhrases(), box = (x) => p.seen[x.id]?.box || 0;
  const dates = (n) => Array.from({ length: n }, (_, i) => {
    const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - (n - 1 - i)); return d;
  });
  const key = (d) => d.toLocaleDateString('en-CA');
  const month = dates(30).map(key);
  const sum = (k) => month.reduce((t, d) => t + (p.daily?.[d]?.[k] || 0), 0);
  const ok = sum('ok'), tried = ok + sum('miss');
  return {
    name: p.name,
    ...purse(p.coins.length),
    total: all.length,
    learned: all.filter((x) => box(x) > 0).length,
    sticking: all.filter((x) => box(x) >= 3).length,
    days: p.days.filter((d) => month.includes(d)).length,
    firstTime: tried ? Math.round((ok / tried) * 100) : null,
    lastDay: [...p.days].sort().pop() || null,
    daily: dates(14).map((d) => ({ date: d, ...{ ok: 0, miss: 0 }, ...p.daily?.[key(d)], practised: p.days.includes(key(d)) })),
    topics: units().map((u) => ({ title: u.title, total: u.phrases.length,
      learned: u.phrases.filter((x) => box(x) > 0).length, sticking: u.phrases.filter((x) => box(x) >= 3).length })),
    tricky: all.filter((x) => p.seen[x.id]?.missed && box(x) < 3).sort((a, b) => p.seen[b.id].missed - p.seen[a.id].missed).slice(0, 5),
    convos: CONVOS.map((c) => ({ title: c.title, times: p.convos?.[c.id] || 0 })),
  };
}

// ---- syncing: what goes up, and how other devices' copies are combined ----
function touch(p) { p.rev = (p.rev || 0) + 1; save(); changed(); }
export const nameOf = (id) => byId(id)?.name;
export const linkOf = (id) => byId(id)?.link || null;
export const linked = () => state.profiles.filter((p) => p.link && !p.link.broken);
export const profileForChild = (child) => state.profiles.find((p) => p.link?.childId === child.id)
  || state.profiles.find((p) => (!p.link || p.link.broken) && p.name.toLowerCase() === child.name.toLowerCase()) || null;
export function setLink(id, got) {
  const p = byId(id);
  if (!linked().length) { // first connection here: offer everything recorded so far
    for (const c of state.custom) Object.assign(c, { at: c.at || 1, dirty: true });
    for (const m of Object.values(state.clips)) m.dirty = true;
  }
  p.link = { childId: got.child.id, familyId: got.familyId, session: got.session };
  p.rev = (p.rev || 0) + 1; p.pushed = null; save();
}
// This device's own share. Counts from other devices stay in `remote`, so nothing is counted twice.
export const docOf = (p) => ({ seen: p.seen, days: p.days, daily: p.daily || {}, convos: p.convos || {}, coins: p.coins || [] });
export function takeDocs(p, docs) {
  const before = JSON.stringify([p.seen, p.remote || []]);
  for (const d of docs) {
    for (const [id, theirs] of Object.entries(d.seen || {})) {
      const mine = p.seen[id];
      // Latest answer wins; for progress from before syncing (no time), keep the stronger.
      const newer = (theirs.at || 0) - (mine?.at || 0) || (theirs.box - (mine?.box || 0));
      if (!mine || newer > 0) p.seen[id] = { ...theirs };
    }
  }
  p.remote = docs.map(({ days = [], daily = {}, convos = {}, coins = [] }) => ({ days, daily, convos, coins }));
  const isNew = JSON.stringify([p.seen, p.remote]) !== before;
  if (isNew) save();
  return isNew;
}
function totals(p) {
  const all = [{ days: p.days, daily: p.daily || {}, convos: p.convos || {}, coins: p.coins }, ...(p.remote || [])];
  const daily = {}, convos = {};
  for (const s of all) {
    for (const [d, v] of Object.entries(s.daily)) { const t = (daily[d] ||= { ok: 0, miss: 0 }); t.ok += v.ok || 0; t.miss += v.miss || 0; }
    for (const [c, n] of Object.entries(s.convos)) convos[c] = (convos[c] || 0) + n;
  }
  return { days: [...new Set(all.flatMap((s) => s.days))], daily, convos, coins: [...new Set(all.flatMap((s) => s.coins || []))] };
}
export function takePhrases(rows) {
  let isNew = false;
  for (const r of rows) {
    const mine = state.custom.find((c) => c.id === r.id);
    if (mine && (mine.at || 1) >= r.at) { if (mine.at === r.at) mine.dirty = false; continue; }
    const next = { ...r, dirty: false };
    if (mine) Object.assign(mine, next); else state.custom.push(next);
    isNew = true;
  }
  if (isNew) save();
  return isNew;
}
export const dirtyPhrases = () => state.custom.filter((c) => c.dirty || !c.at).map((c) => ({ ...c, at: c.at ||= 1 }));
export function cleanPhrases(sent) {
  for (const s of sent) { const c = state.custom.find((x) => x.id === s.id); if (c && c.at === s.at) c.dirty = false; }
  save();
}
export const clipMeta = () => state.clips;

// Up to four new phrases; once a topic has none left, its weakest ones.
export function lessonPhrases(unitId) {
  const list = units().find((u) => u.id === unitId)?.phrases || [];
  const fresh = list.filter((p) => !strength(p.id)).slice(0, 4);
  if (fresh.length) return fresh;
  return [...list].sort((a, b) => strength(a.id) - strength(b.id)).slice(0, 4);
}

// Every line that can have a family recording, grouped for the studio.
export const recordable = () => [
  ...units().map((u) => ({ title: u.title, custom: u.id === 'ours', lines: u.phrases })),
  ...CONVOS.map((c) => ({ title: `${c.title} (${c.who}’s lines)`, lines: c.turns.map((t) => t.them) })),
];
