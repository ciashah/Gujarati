// Profiles, progress and custom phrases (localStorage).
import { UNITS, CONVOS } from './content.js';

const KEY = 'gujarati-v1';
const DAY = 86400000;
const GAPS = [0, 1, 3, 7, 14, 30]; // days until next review, by strength 0-5

const blank = { profiles: [], current: null, show: 'both', custom: [] };
let state = blank;
try { state = { ...blank, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { /* start fresh */ }

const save = () => localStorage.setItem(KEY, JSON.stringify(state));
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

export const profiles = () => state.profiles;
export const me = () => state.profiles.find((p) => p.id === state.current) || null;
export function addProfile(name) {
  const p = { id: uid(), name, seen: {}, days: [] };
  state.profiles.push(p); state.current = p.id; save();
}
export function selectProfile(id) { state.current = id; save(); }
export function removeProfile(id) {
  state.profiles = state.profiles.filter((p) => p.id !== id);
  if (state.current === id) state.current = null;
  save();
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
  let box = old?.box || 0;
  if (!ok) box = 1;
  // Repeating a phrase before it is due is good practice, but doesn't prove long-term memory.
  else if (!old || old.due <= Date.now()) box = Math.min(5, box + 1);
  else { markDay(p); return; }
  const start = new Date(); start.setHours(0, 0, 0, 0);
  p.seen[id] = { box, due: ok ? start.getTime() + GAPS[box] * DAY : Date.now() };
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
