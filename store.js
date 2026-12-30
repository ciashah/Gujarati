// Profiles, progress and custom phrases (localStorage).
import { UNITS, CONVOS } from './content.js';

const KEY = 'gujarati-v1';
const DAY = 86400000;
const GAPS = [0, 1, 3, 7, 14, 30]; // days until next review, by strength 0-5

const blank = { profiles: [], parent: null, show: 'both', custom: [] };
let state = blank;
try { state = { ...blank, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { /* start fresh */ }

const save = () => localStorage.setItem(KEY, JSON.stringify(state));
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
  if (!state.custom.length) return UNITS;
  return [...UNITS, {
    id: 'ours', title: 'Our family’s phrases', blurb: 'The things only we say',
    phrases: state.custom.map((c) => ({ ...c, unit: 'ours' })),
  }];
}
export const customPhrases = () => state.custom;
export function addCustom(p) { state.custom.push(p); save(); }
export function removeCustom(id) {
  state.custom = state.custom.filter((c) => c.id !== id);
  state.profiles.forEach((p) => delete p.seen[id]);
  save();
}
export function mergeCustom(list) {
  for (const c of list) {
    if (!c || typeof c.id !== 'string' || typeof c.ro !== 'string' || typeof c.en !== 'string') continue;
    if (!state.custom.some((x) => x.id === c.id)) {
      state.custom.push({ id: c.id, gu: String(c.gu || ''), ro: c.ro, en: c.en });
    }
  }
  save();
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
  p.seen[id] = { box, missed, due: ok ? start.getTime() + GAPS[box] * DAY : Date.now() };
  markDay(p);
}
function markDay(p) {
  const t = today();
  if (!p.days.includes(t)) p.days.push(t);
  save();
}
export const daysThisWeek = () => {
  const cut = new Date(Date.now() - 6 * DAY).toLocaleDateString('en-CA');
  return (me()?.days || []).filter((d) => d >= cut).length;
};
export const due = () => allPhrases()
  .filter((p) => me()?.seen[p.id] && me().seen[p.id].due <= Date.now())
  .sort((a, b) => me().seen[a.id].due - me().seen[b.id].due);

export function finishConvo(id) {
  const p = me(); if (!p) return;
  (p.convos ||= {})[id] = (p.convos[id] || 0) + 1; save();
}

// Everything a progress report shows. Only for the signed-in person, or a parent.
export function report(id) {
  const p = id === current || parentOpen ? byId(id) : null;
  if (!p) return null;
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
