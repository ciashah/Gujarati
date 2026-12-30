// Family recordings (IndexedDB), computer voice fallback, and the microphone.
let db;
const clips = new Map(); // id -> { blob, url }

const wrap = (req) => new Promise((ok, no) => { req.onsuccess = () => ok(req.result); req.onerror = () => no(req.error); });
const table = (mode) => db.transaction('clips', mode).objectStore('clips');

export async function openAudio() {
  const req = indexedDB.open('gujarati-audio', 1);
  req.onupgradeneeded = () => req.result.createObjectStore('clips');
  db = await wrap(req);
  const [keys, vals] = await Promise.all([wrap(table('readonly').getAllKeys()), wrap(table('readonly').getAll())]);
  // Stored as bytes plus type: older Safari versions lose Blobs kept in IndexedDB.
  keys.forEach((k, i) => remember(k, new Blob([vals[i].bytes], { type: vals[i].type })));
}
function remember(id, blob) {
  forget(id);
  clips.set(id, { blob, url: URL.createObjectURL(blob) });
}
function forget(id) {
  const c = clips.get(id);
  if (c) { URL.revokeObjectURL(c.url); clips.delete(id); }
}
export const hasClip = (id) => clips.has(id);
export async function saveClip(id, blob) {
  if (!db) throw new Error('Storage is not available');
  const bytes = await blob.arrayBuffer();
  await wrap(table('readwrite').put({ bytes, type: blob.type }, id));
  remember(id, blob);
  navigator.storage?.persist?.();
}
export async function deleteClip(id) {
  if (db) await wrap(table('readwrite').delete(id));
  forget(id);
}

// ---- computer voice ----
let voices = [];
const loadVoices = () => { voices = window.speechSynthesis?.getVoices() || []; };
loadVoices();
window.speechSynthesis?.addEventListener?.('voiceschanged', loadVoices);
const voiceFor = (lang) => voices.find((v) => v.lang.toLowerCase().replace('_', '-').startsWith(lang));
export function voiceKind() {
  if (!voices.length) loadVoices();
  return voiceFor('gu') ? 'gujarati' : voiceFor('hi') ? 'hindi' : 'none';
}
// Gujarati and Devanagari sit at matching positions in Unicode, 0x180 apart,
// so a Hindi voice can read Gujarati aloud reasonably well.
export const toDevanagari = (s) => s.replace(/[\u0A81-\u0AEF]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x180));

export function sourceOf(line) {
  if (clips.has(line.id)) return 'family';
  return line.gu && voiceKind() !== 'none' ? voiceKind() : 'none';
}

let player = null;
export function stop() {
  player?.pause(); player = null;
  window.speechSynthesis?.cancel();
}
export function playUrl(url) {
  stop();
  player = new Audio(url);
  return player.play().catch(() => {}); // browsers may refuse sound before the first tap
}
export function play(line, slow = false) {
  const src = sourceOf(line);
  if (src === 'family') {
    playUrl(clips.get(line.id).url);
    if (player && slow) player.playbackRate = 0.7;
    return;
  }
  stop();
  if (src === 'none') return;
  const text = line.gu.replace(/…/g, ', ');
  const u = new SpeechSynthesisUtterance(src === 'hindi' ? toDevanagari(text) : text);
  u.voice = voiceFor(src === 'hindi' ? 'hi' : 'gu');
  u.lang = u.voice.lang;
  u.rate = slow ? 0.55 : 0.85;
  speechSynthesis.speak(u);
}

// ---- microphone ----
export const canRecord = () => Boolean(navigator.mediaDevices?.getUserMedia && window.MediaRecorder);
let active = null;
export function cancelRecording() { active?.cancel(); active = null; }

// Resolves once the mic is live, with stop() -> Blob.
export async function startRecording() {
  cancelRecording(); stop();
  let cancelled = false;
  const session = { cancel() { cancelled = true; } };
  active = session;
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const release = () => stream.getTracks().forEach((t) => t.stop());
  if (cancelled) { release(); throw new DOMException('Cancelled', 'AbortError'); }
  const type = ['audio/mp4', 'audio/webm'].find((t) => MediaRecorder.isTypeSupported(t));
  const rec = new MediaRecorder(stream, type ? { mimeType: type } : {});
  const parts = [];
  rec.ondataavailable = (e) => e.data.size && parts.push(e.data);
  const done = new Promise((ok) => {
    rec.onstop = () => { release(); ok(new Blob(parts, { type: (rec.mimeType || type || '').split(';')[0] })); };
  });
  rec.start();
  const end = () => { if (rec.state !== 'inactive') rec.stop(); if (active === session) active = null; return done; };
  session.cancel = end;
  return { stop: end };
}

// ---- moving recordings between devices ----
const toB64 = (blob) => new Promise((ok, no) => {
  const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.onerror = () => no(r.error); r.readAsDataURL(blob);
});
export async function exportClips() {
  const out = {};
  for (const [id, { blob }] of clips) out[id] = { type: blob.type, data: await toB64(blob) };
  return out;
}
export async function importClips(obj) {
  let n = 0;
  for (const [id, c] of Object.entries(obj || {})) {
    if (!/^audio\//.test(c?.type) || typeof c.data !== 'string') continue;
    const bytes = Uint8Array.from(atob(c.data), (ch) => ch.charCodeAt(0));
    await saveClip(id, new Blob([bytes], { type: c.type }));
    n++;
  }
  return n;
}
