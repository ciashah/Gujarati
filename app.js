import { CONVOS } from './content.js';
import * as S from './store.js';
import * as A from './audio.js';
import * as Y from './sync.js';

const root = document.getElementById('app');

// ---- tiny DOM helper: h('button.primary', {onclick}, 'text', child) ----
function h(tag, props, ...kids) {
  const [name, ...cls] = tag.split('.');
  const el = document.createElement(name || 'div');
  if (cls.length) el.className = cls.join(' ');
  if (props instanceof Node || typeof props !== 'object' || props === null || Array.isArray(props)) { kids.unshift(props); props = {}; }
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (v === true) el.setAttribute(k, '');
    else if (v !== false && v != null) el.setAttribute(k, v);
  }
  el.append(...kids.flat(3).filter((x) => x != null && x !== false));
  return el;
}
let here = ''; // which screen may refresh itself when new data arrives
function show(...els) {
  here = '';
  A.cancelRecording(); A.stop();
  root.replaceChildren(...els.filter(Boolean));
  window.scrollTo(0, 0);
}
const shuffle = (a) => {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
  return b;
};

// ---- shared pieces ----
function gujarati(line, big) {
  const mode = line.gu ? S.show() : 'roman';
  return h(big ? '.guj.big' : '.guj',
    mode !== 'roman' && h('span.script', { lang: 'gu' }, line.gu),
    mode !== 'script' && h(mode === 'roman' ? 'span.roman.lead' : 'span.roman', line.ro));
}
// Shows when sound is playing, and says so when none comes out.
function soundBtn(label, start, { cls = '', aria } = {}) {
  const b = h(`button.sound${cls}`, { 'aria-label': aria, onclick: async () => {
    b.parentElement.querySelector('.silent')?.remove();
    b.classList.add('playing');
    const run = b.run = {};
    const result = await start();
    if (b.run !== run) return;
    b.classList.remove('playing');
    if (result === 'silent' && b.isConnected && !b.parentElement.querySelector('.silent')) {
      b.parentElement.append(h('p.note.silent', { role: 'alert' }, 'No sound came out. This browser may be blocking the computer voice. Try again, open the app in Safari or Chrome, or record the line under Voices.'));
    }
  } }, label);
  return b;
}
function listen(line) {
  const src = A.sourceOf(line);
  if (src === 'none') return h('p.note', 'No voice for this one yet. Record it under Voices.');
  return h('.listen',
    soundBtn('Listen', () => A.play(line)),
    soundBtn('Slowly', () => A.play(line, true), { cls: '.quiet' }),
    src === 'hindi' && h('span.note', 'Approximate computer voice'));
}
// Record yourself, then play it back against the model.
function trySaying(line) {
  if (!A.canRecord()) return h('p.note', 'Say it out loud.');
  const box = h('.try');
  let rec = null, url = null, busy = false;
  const btn = h('button.mic', { onclick: toggle }, 'Record yourself');
  const extra = h('.listen');
  const msg = h('p.note', { role: 'status' });
  async function toggle() {
    if (busy) return;
    busy = true; msg.textContent = '';
    try {
      if (!rec) {
        rec = await A.startRecording();
        btn.textContent = 'Stop'; btn.classList.add('live');
      } else {
        const blob = await rec.stop(); rec = null;
        btn.textContent = 'Record again'; btn.classList.remove('live');
        if (url) URL.revokeObjectURL(url);
        url = URL.createObjectURL(blob);
        extra.replaceChildren(soundBtn('Hear yourself', () => A.playUrl(url)));
        A.playUrl(url);
      }
    } catch (e) {
      rec = null;
      if (e.name !== 'AbortError') msg.textContent = 'The microphone is off for this app. You can still say it out loud.';
    }
    busy = false;
  }
  box.append(btn, extra, msg);
  return box;
}
// Bandhani dots: one per phrase, filling in as it sticks.
const dots = (u) => h('.dots', { 'aria-hidden': 'true' }, u.phrases.map((p) => h('i', { 'data-s': S.strength(p.id) })));

function page(tab, ...body) {
  const item = (id, label, go) => h('button', { onclick: go, 'aria-current': tab === id ? 'page' : null }, label);
  show(
    h('header.top', h('b.brand', 'Bolo'),
      h('button.who', { onclick: settings }, S.me()?.name || 'Settings')),
    h('.page', body),
    h('nav.tabs', item('learn', 'Learn', home), item('talk', 'Talk', talk), item('progress', 'Progress', () => progress()), item('voices', 'Voices', () => voices())));
}

// ---- who's practising ----
function chooser() {
  S.lock(); Y.leaveParent();
  const people = S.people(), msg = h('p.note', { role: 'alert' });
  const input = h('input', { id: 'name', autocomplete: 'off', maxlength: '20', placeholder: 'First name' });
  const enter = (p) => (p.hasPin
    ? pinScreen({ title: `Kem chho, ${p.name}?`, label: 'Your PIN', back: chooser, help: 'Forgotten it? A parent can reset it under For parents.',
      onPin: async (pin) => await S.unlock(p.id, pin) || void home() })
    : choosePin({ title: `Choose a PIN, ${p.name}`, back: chooser, save: async (pin) => { await S.claim(p.id, pin); home(); } }));
  show(h('.page.narrow.welcome',
    h('h1', 'Who’s practising?'),
    !people.length && h('section.already',
      h('h2', 'Already use Bolo on another device?'),
      h('p', 'Don’t start again. Bring your profile here with a code from a parent.'),
      h('button.primary', { onclick: codeScreen }, 'I have a code')),
    !people.length && h('h2', 'New to Bolo?'),
    h('.stack', people.map((p) => h('button.row', { onclick: () => enter(p) }, h('b', p.name), !p.hasPin && h('small', 'Needs a PIN')))),
    h('form', { onsubmit: (e) => {
      e.preventDefault();
      const n = input.value.trim();
      if (!n) return input.focus();
      if (S.nameTaken(n)) { msg.textContent = 'That name is already here. Tap it above, or add an initial.'; return; }
      choosePin({ title: `Choose a PIN, ${n}`, back: chooser, help: 'This makes a new, empty profile. If you already have one on another device, go back and tap “I have a code”.',
        save: async (pin) => { await S.addProfile(n, pin); home(); } });
    } },
      h('label', { for: 'name' }, people.length ? 'Add someone else' : 'Your name'),
      h('.inline', input, h('button.primary', 'Next')), msg),
    h('.parents', people.length > 0 && h('button.sound.quiet', { onclick: codeScreen }, 'I have a code'), h('button.sound.quiet', { onclick: parentDoor }, 'For parents'))));
}
// Connect this device to a child who already practises on another one.
function codeScreen() {
  const input = h('input', { id: 'code', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', maxlength: '9', placeholder: 'ABCD EFGH' });
  const form = asyncForm('Connect', async () => {
    const got = await Y.redeem(input.value);
    const old = S.profileForChild(got.child);
    if (old) { S.setLink(old.id, got); Y.syncNow(); return chooser(); }
    choosePin({ title: `Choose a PIN, ${got.child.name}`, back: chooser, help: 'Each device has its own PIN. You can use the same one as before.', save: async (pin) => {
      await S.addProfile(got.child.name, pin); S.setLink(S.me().id, got); home(); Y.syncNow();
    } });
  }, h('label', { for: 'code' }, 'Code'), input);
  show(h('.page.narrow.welcome', h('button.back', { onclick: chooser }, '‹ Back'), h('h1', 'Connect this device'),
    h('p.sub', 'On the device you already use, a parent opens For parents, signs in, turns on sync for you and taps Get a code. It works once, for 15 minutes.'), form));
  input.focus();
}
// A form whose button waits for the server and shows what went wrong.
function asyncForm(label, run, ...fields) {
  const msg = h('p.note.silent', { role: 'alert' }), btn = h('button.primary', label);
  return h('form', { onsubmit: async (e) => {
    e.preventDefault();
    if (btn.disabled) return;
    btn.disabled = true; msg.textContent = '';
    try { await run(); } catch (err) { msg.textContent = err instanceof Y.Refused ? err.message : 'That didn’t work. Try again.'; if (!(err instanceof Y.Refused)) console.error(err); }
    btn.disabled = false;
  } }, ...fields, btn, msg);
}
// onPin returns a message when the PIN is refused, or moves to another screen.
function pinScreen({ title, label, back, help, onPin }) {
  const input = h('input.pin', { id: 'pin', type: 'text', inputmode: 'numeric', maxlength: '4', autocomplete: 'off', 'aria-describedby': 'pin-msg' });
  const msg = h('p.note.silent', { id: 'pin-msg', role: 'alert' });
  let busy = false;
  const go = async () => {
    if (busy) return;
    if (input.value.length !== 4) { msg.textContent = 'Enter all 4 digits.'; return; }
    busy = true;
    let problem;
    try { problem = await onPin(input.value); } catch (e) { console.error(e); problem = 'That didn’t work. Try again.'; }
    busy = false;
    if (problem) { msg.textContent = problem; input.value = ''; input.focus(); }
  };
  input.addEventListener('input', () => { input.value = input.value.replace(/\D/g, ''); msg.textContent = ''; if (input.value.length === 4) go(); });
  show(h('.page.narrow.welcome',
    h('button.back', { onclick: back }, '‹ Back'), h('h1', title),
    h('form', { onsubmit: (e) => { e.preventDefault(); go(); } },
      h('label', { for: 'pin' }, label), h('.inline', input, h('button.primary', 'OK')), msg),
    help && h('p.note', help)));
  input.focus();
}
function choosePin({ title, back, help, save }) {
  const first = () => pinScreen({ title, label: 'New 4-digit PIN', back, help, onPin: (a) => {
    pinScreen({ title, label: 'Type it once more', back: first, onPin: async (b) => (a === b ? save(b) : 'Those two didn’t match. Try again, or go back to choose another.') });
  } });
  first();
}

// ---- parents ----
function parentDoor() {
  if (S.hasParent()) {
    return pinScreen({ title: 'For parents', label: 'Parent PIN', back: chooser, onPin: async (pin) => await S.unlock('parent', pin) || void parents() });
  }
  choosePin({ title: 'Set a parent PIN', back: chooser, help: 'It opens everyone’s reports and can reset their PINs. Write it down: it can’t be recovered.',
    save: async (pin) => { await S.createParent(pin); parents(); } });
}
function parents() {
  if (!S.isParent()) return chooser();
  const people = S.people();
  show(h('.page.narrow', h('button.back', { onclick: chooser }, '‹ Lock and leave'), h('h1', 'For parents'),
    people.length ? h('ul.phrases', people.map((p) => h('li',
      h('div', h('b', p.name), !p.hasPin && h('span.en.note', 'Will choose a new PIN next time')),
      h('.acts', h('button.sound', { onclick: () => progress(p.id) }, 'Report'),
        p.hasPin && h('button.sound.quiet', { onclick: () => { if (confirm(`Reset ${p.name}’s PIN? They’ll choose a new one next time. Progress is kept.`)) { S.resetPin(p.id); parents(); } } }, 'Reset PIN'),
        h('button.sound.quiet', { onclick: () => { if (confirm(`Remove ${p.name} and all their progress? This can’t be undone.`)) { S.removeProfile(p.id); parents(); } } }, 'Remove')))))
      : h('p.sub', 'Nobody has been added yet.'), online()));
}
// Accounts that sync: sign-in, codes, reports from any device.
function online() {
  const box = h('section');
  const go = async (fn, status) => {
    status.textContent = 'Working…';
    try { await fn(); } catch (e) { status.textContent = e instanceof Y.Refused ? e.message : 'That didn’t work. Try again.'; if (!(e instanceof Y.Refused)) console.error(e); if (!Y.parentEmail()) draw(); }
  };
  function signedOut() {
    const email = h('input', { id: 'email', type: 'email', autocomplete: 'username', required: true });
    const pass = h('input', { id: 'pass', type: 'password', autocomplete: 'current-password', required: true });
    const stay = h('input', { type: 'checkbox', id: 'stay' });
    box.replaceChildren(h('h2', 'Sync between devices'), h('p.sub', 'Sign in with your parent account to connect devices and see reports from anywhere.'),
      asyncForm('Sign in', async () => { await Y.parentSignIn(email.value.trim(), pass.value, stay.checked); draw(); },
        h('label', { for: 'email' }, 'Email'), email, h('label', { for: 'pass' }, 'Password'), pass,
        h('label.radio', stay, 'Stay signed in (only on your own phone or computer)')));
  }
  async function draw() {
    if (!Y.parentEmail()) return signedOut();
    const status = h('p.note', { role: 'status' });
    box.replaceChildren(h('h2', 'Sync between devices'), h('p.note', 'Loading…'));
    let kids;
    try { kids = await Y.children(); } catch (e) {
      if (!Y.parentEmail()) return signedOut();
      return box.replaceChildren(h('h2', 'Sync between devices'), h('p.note', e instanceof Y.Refused ? e.message : 'Couldn’t load.'), h('button.secondary', { onclick: draw }, 'Try again'));
    }
    const waiting = S.people().filter((p) => { const l = S.linkOf(p.id); return !l || l.broken; });
    const match = (p) => kids.find((k) => k.name.toLowerCase() === p.name.toLowerCase());
    box.replaceChildren(h('h2', 'Sync between devices'),
      kids.length > 0 && h('ul.phrases', kids.map((k) => {
        const code = h('.code');
        return h('li', h('div', h('b', k.name), code), h('.acts',
          h('button.sound', { onclick: () => go(async () => { const r = S.reportFrom(k.name, await Y.childDocs(k.id)); progress(null, r); }, status) }, 'Report, all devices'),
          h('button.sound', { onclick: () => go(async () => { const c = await Y.newCode(k.id); code.replaceChildren(h('b.big', `${c.slice(0, 4)} ${c.slice(4)}`), h('p.note', 'On the other device, tap “I have a code”. It works once, for 15 minutes.')); status.textContent = ''; }, status) }, 'Get a code'),
          h('button.sound.quiet', { onclick: () => { if (confirm(`Remove ${k.name}’s online progress? Their devices stop syncing but keep their own copy. This can’t be undone.`)) go(async () => { await Y.removeChild(k.id); await Y.syncNow(); parents(); }, status); } }, 'Remove online')));
      })) || h('p.sub', 'Nobody is syncing yet.'),
      h('.stack.gap', waiting.map((p) => h('button.secondary', { onclick: () => go(async () => { await Y.linkProfile(p.id, match(p)?.id); parents(); }, status) },
        match(p) ? `Connect ${p.name} on this device` : `Turn on sync for ${p.name}`))),
      status,
      h('.listen.parents', h('span.note', `Signed in as ${Y.parentEmail()}`),
        h('button.sound.quiet', { onclick: async () => { await Y.parentSignOut(); draw(); } }, 'Sign out'),
        h('button.sound.quiet', { onclick: () => go(async () => { saveFile('bolo-online-data.json', await Y.downloadAll()); status.textContent = 'Saved.'; }, status) }, 'Download online data'),
        h('button.sound.quiet', { onclick: () => { if (confirm('Delete all online data: every child’s online progress and all shared recordings? Devices keep their own copies but stop syncing. This can’t be undone.')) go(async () => { await Y.wipe(); await Y.syncNow(); parents(); }, status); } }, 'Delete all online data')));
  }
  draw();
  return box;
}
function saveFile(name, data) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
  h('a', { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

// ---- progress report ----
const longDay = (d) => d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
function progress(id, ready) {
  const parent = S.isParent(), r = ready || S.report(id || S.me()?.id);
  const synced = ready || S.linkOf(id || S.me()?.id);
  if (!r) return chooser();
  const status = h('p.note', { role: 'status' });
  const stat = (n, label) => h('.stat', h('b', String(n)), h('span', label));
  const body = [
    parent && h('button.back', { onclick: parents }, '‹ Everyone'),
    h('h1', parent ? `${r.name}’s progress` : 'Your progress'),
    h('p.sub', r.lastDay ? `Last practised ${longDay(new Date(`${r.lastDay}T12:00`))}.` : 'No practice yet. Finish a lesson and it will show up here.'),
    h('.stats', stat(r.coins, `coins, ${r.toNext} to the next £${S.REWARD_POUNDS}`), stat(`£${r.pounds}`, 'earned in total'),
      stat(`${r.learned} of ${r.total}`, 'phrases learned'), stat(r.sticking, 'remembered over several days'),
      stat(r.days, 'days practised in the last 30'), stat(r.firstTime == null ? '–' : `${r.firstTime}%`, 'right first time, last 30 days')),
    h('h2', 'Phrases practised each day'), dayChart(r.daily),
    h('h2', 'Topics'), h('ul.meters', r.topics.map((t) => h('li', h('div', h('b', t.title), h('small', `${t.learned} of ${t.total} learned, ${t.sticking} remembered`)),
      h('progress', { max: t.total, value: t.learned, 'aria-label': `${t.title}: ${t.learned} of ${t.total} learned` })))),
    r.tricky.length > 0 && [h('h2', 'Worth practising together'), h('ul.phrases', r.tricky.map((p) => h('li', h('div', gujarati(p), h('span.en', p.en)))))],
    h('h2', 'Conversations'), h('ul.meters', r.convos.map((c) => h('li', h('div', h('b', c.title), h('small', c.times ? `Finished ${c.times === 1 ? 'once' : `${c.times} times`}` : 'Not finished yet'))))),
    h('p.tip.after', 'Speaking is self-marked, so “right first time” is partly their own judgement.', synced ? ' This covers every connected device that has synced.' : ' This covers practice on this device only.'),
    h('button.secondary', { onclick: () => shareReport(r, status) }, 'Share this report'), status];
  if (parent) show(h('.page', body)); else page('progress', body);
}
function dayChart(days) {
  const n = (d) => d.ok + d.miss, max = Math.max(...days.map(n), 1);
  const say = (d) => `${longDay(d.date)}: ${n(d) ? `${n(d)} phrase${n(d) === 1 ? '' : 's'}, ${d.ok} right first time` : d.practised ? 'practised (count not recorded)' : 'no practice'}`;
  const idle = `Last 14 days. Busiest day: ${Math.max(...days.map(n))}.`;
  const read = h('p.note', { 'aria-live': 'polite' }, idle);
  const reset = () => { read.textContent = idle; };
  return h('.chart',
    h('.bars', { onmouseleave: reset }, days.map((d) => {
      const on = () => { read.textContent = say(d); };
      return h('button.bar', { 'aria-label': say(d), onmouseenter: on, onfocus: on, onclick: on },
        h('i', { style: `height:${(n(d) / max) * 100}%` }), h('small', { 'aria-hidden': 'true' }, String(d.date.getDate())));
    })), read,
    h('details', h('summary', 'See as a table'), h('table', h('thead', h('tr', h('th', 'Day'), h('th', 'Phrases'), h('th', 'Right first time'))),
      h('tbody', days.map((d) => h('tr', h('td', longDay(d.date)), h('td', String(n(d))), h('td', String(d.ok))))))));
}
async function shareReport(r, status) {
  const text = [`${r.name}’s Gujarati progress, ${new Date().toLocaleDateString()}`,
    `Coins: ${r.coins}. Earned: £${r.pounds}.`,
    `Learned ${r.learned} of ${r.total} phrases; ${r.sticking} remembered over several days.`,
    `Practised on ${r.days} of the last 30 days.${r.firstTime == null ? '' : ` Right first time: ${r.firstTime}%.`}`, '',
    ...r.topics.map((t) => `${t.title}: ${t.learned} of ${t.total}`),
    ...(r.tricky.length ? ['', 'Worth practising:', ...r.tricky.map((p) => `${p.ro} (${p.en})`)] : [])].join('\n');
  try {
    if (navigator.share) await navigator.share({ text });
    else { await navigator.clipboard.writeText(text); status.textContent = 'Copied. Paste it into a message or email.'; }
  } catch (e) { if (e.name !== 'AbortError') status.textContent = 'Sharing didn’t work on this device.'; }
}

// ---- coins ----
const coins = (n) => `${n} coin${n === 1 ? '' : 's'}`;
function purseBar() {
  const p = S.myPurse();
  return h('section.purse', h('i.coin', { 'aria-hidden': 'true' }),
    h('div', h('b', `${coins(p.coins)}, £${p.pounds} earned`),
      h('progress', { max: S.COINS_PER_REWARD, value: S.COINS_PER_REWARD - p.toNext, 'aria-label': 'Coins towards the next reward' }),
      h('small', `${coins(p.toNext)} to go until your next £${S.REWARD_POUNDS}`)));
}
// Every phrase in the topic, one try each, all marked by the app. All right wins a coin.
function runChallenge(u) {
  const qs = shuffle(u.phrases).map((p) => ({ p, kind: shuffle(['read', 'pick'])[0] })); // no word-order questions: some sentences have more than one right order
  const right = [], wrong = [];
  const next = (ok) => { (ok ? right : wrong).push(qs[right.length + wrong.length].p); draw(); };
  const back = () => topic(u.id);
  function draw() {
    const n = right.length + wrong.length;
    if (n === qs.length) return finish();
    show(h('header.top.session', h('button.back', { onclick: back }, 'Close'), h('progress', { max: qs.length, value: n, 'aria-label': 'Challenge progress' })),
      h('.page.narrow.step', STEPS[qs[n].kind](qs[n].p, next)));
  }
  function finish() {
    // Only phrases already met in a lesson count as practice, so lessons still introduce the rest.
    for (const p of right) if (S.strength(p.id)) S.grade(p.id, true);
    for (const p of wrong) if (S.strength(p.id)) S.grade(p.id, false);
    const won = !wrong.length && S.awardCoin(u.id), purse = S.myPurse();
    const reward = won && purse.coins % S.COINS_PER_REWARD === 0;
    show(h('.page.narrow.step',
      won && h('i.coin.won', { 'aria-hidden': 'true' }),
      h('h1', reward ? `${coins(purse.coins)}! That’s another £${S.REWARD_POUNDS}.` : won ? 'All correct. You win a coin!' : wrong.length ? `${right.length} of ${qs.length} right` : 'All correct again!'),
      h('p.sub', won ? `You have ${coins(purse.coins)} and £${purse.pounds} earned.` : wrong.length ? 'You need every one right to win the coin. Look these over, then try again.' : 'You already have today’s coin for this topic.'),
      wrong.length > 0 && h('ul.phrases', wrong.map((p) => h('li', h('div', gujarati(p), h('span.en', p.en))))),
      h('.pair', wrong.length > 0 && h('button.secondary', { onclick: () => runChallenge(u) }, 'Try again'), h('button.primary', { onclick: back }, 'Finish'))));
  }
  draw();
}

// ---- learn ----
function home() {
  if (!S.me()) return chooser();
  const due = S.due(), days = S.daysThisWeek();
  page('learn',
    h('h1', `Kem chho, ${S.me().name}?`),
    h('p.sub', days ? `You’ve practised on ${days} of the last 7 days.` : 'Pick a topic. A lesson takes about five minutes.'),
    purseBar(),
    due.length > 0 && h('section.due',
      h('div', h('h2', 'Say these again'), h('p', due.length === 1 ? 'One phrase is ready to review.' : `${due.length} phrases are ready to review.`)),
      h('button.primary', { onclick: () => runReview(due.slice(0, 10)) }, 'Review')),
    h('h2', 'Topics'),
    h('.topics', S.units().map((u) => {
      const known = u.phrases.filter((p) => S.strength(p.id)).length;
      return h('button.topic', { onclick: () => topic(u.id) },
        dots(u), h('b', u.title), h('span', u.blurb), h('small', `${known} of ${u.phrases.length} learned`, S.coinToday(u.id) && ', coin won today'));
    })));
  here = 'home';
}
function topic(id) {
  const u = S.units().find((x) => x.id === id);
  if (!u) return home();
  const fresh = u.phrases.some((p) => !S.strength(p.id));
  page('learn',
    h('button.back', { onclick: home }, '‹ Topics'),
    h('h1', u.title), h('p.sub', u.blurb),
    h('button.primary', { onclick: () => runLesson(u) }, fresh ? 'Start the next lesson' : 'Practise again'),
    S.canEarn(u.id) && h('section.purse', h('i.coin', { 'aria-hidden': 'true' }), S.coinToday(u.id)
      ? h('div', h('b', 'Coin won today'), h('small', 'You can win another one for this topic tomorrow.'))
      : h('div', h('b', 'Win a coin'), h('small', `Get all ${u.phrases.length} questions right, one try each.`)),
      !S.coinToday(u.id) && h('button.secondary', { onclick: () => runChallenge(u) }, 'Start')),
    h('ul.phrases', u.phrases.map((p) => h('li',
      h('div', gujarati(p), h('span.en', p.en)),
      A.sourceOf(p) !== 'none' && h('.acts', soundBtn('Listen', () => A.play(p), { aria: `Listen: ${p.en}` }))))));
}

// ---- session runner: a queue of steps; a missed step comes back at the end ----
const words = (p) => (S.show() === 'script' && p.gu ? p.gu : p.ro).replace(/[?!.,]/g, '').split(/\s+/).filter((w) => w && w !== '…');

function runLesson(u) {
  const ps = S.lessonPhrases(u.id);
  const steps = [];
  for (const p of ps) steps.push({ kind: 'meet', p });
  for (const p of shuffle(ps)) steps.push({ kind: A.sourceOf(p) !== 'none' ? 'hear' : 'read', p });
  for (const p of shuffle(ps)) if (words(p).length >= 3) steps.push({ kind: 'build', p });
  for (const p of shuffle(ps)) steps.push({ kind: 'say', p });
  runSteps(steps, () => topic(u.id));
}
const runReview = (ps) => runSteps(shuffle(ps).map((p) => ({ kind: 'say', p })), home);

function runSteps(steps, exit) {
  const queue = [...steps], missed = new Set(), used = new Set(steps.map((s) => s.p.id));
  let done = 0;
  const next = (ok = true) => {
    const s = queue.shift();
    if (ok) done++;
    else { missed.add(s.p.id); queue.push(s); }
    draw();
  };
  function draw() {
    if (!queue.length) return finish();
    const s = queue[0];
    show(
      h('header.top.session',
        h('button.back', { onclick: exit }, 'Close'),
        h('progress', { max: steps.length, value: done, 'aria-label': 'Lesson progress' })),
      h('.page.narrow.step', STEPS[s.kind](s.p, next)));
    if (s.kind === 'meet' || s.kind === 'hear') A.play(s.p);
  }
  function finish() {
    used.forEach((id) => S.grade(id, !missed.has(id)));
    const list = [...used].map(S.phrase).filter(Boolean);
    show(h('.page.narrow.step',
      h('h1', 'Done. Saras!'),
      h('p.sub', missed.size ? 'The marked ones will come back for review soon.' : 'Now try one on someone at home today.'),
      h('ul.phrases', list.map((p) => h('li', h('div', gujarati(p), h('span.en', p.en)), missed.has(p.id) && h('span.tag', 'Review')))),
      h('button.primary', { onclick: exit }, 'Finish')));
  }
  draw();
}

function choices(p, next, prompt, label = (q) => q.en) {
  const unit = S.units().find((u) => u.id === p.unit);
  const pool = [...shuffle(unit.phrases), ...shuffle(S.allPhrases())];
  const answer = label(p), opts = [answer];
  for (const q of pool) if (opts.length < 4 && q.en !== p.en && !opts.includes(label(q))) opts.push(label(q));
  const foot = h('.foot', { role: 'status' });
  const btns = shuffle(opts).map((text) => {
    const b = h('button.option', { onclick: () => {
      const ok = text === answer;
      btns.forEach((x) => { x.disabled = true; if (x.textContent === answer) x.classList.add('right'); });
      if (!ok) b.classList.add('wrong');
      foot.append(h('p', ok ? 'Yes, that’s it.' : 'Not quite. The right one is marked.'), gujarati(p),
        h('button.primary', { onclick: () => next(ok) }, 'Continue'));
    } }, text);
    return b;
  });
  return [prompt, h('.stack', btns), foot];
}

const STEPS = {
  meet: (p, next) => [
    h('p.kicker', 'New phrase'), gujarati(p, true), h('p.meaning', p.en), listen(p),
    p.tip && h('p.tip', p.tip), trySaying(p),
    h('button.primary', { onclick: () => next() }, 'Continue')],

  hear: (p, next) => choices(p, next, [h('p.kicker', 'What did you hear?'), listen(p)]),
  read: (p, next) => choices(p, next, [h('p.kicker', 'What does this mean?'), gujarati(p, true)]),

  pick: (p, next) => choices(p, next, [h('p.kicker', 'How do you say this?'), h('p.meaning.big', p.en)], (q) => (S.show() === 'script' && q.gu ? q.gu : q.ro)),

  build: (p, next) => {
    const answer = words(p), picked = [];
    const tiles = shuffle(answer.map((w, i) => ({ w, i })));
    const line = h('.line', { 'aria-label': 'Your sentence', 'aria-live': 'polite' }), bank = h('.bank'), foot = h('.foot', { role: 'status' });
    const tile = (t, on) => h('button.tile', { onclick: on }, t.w);
    function draw() {
      line.replaceChildren(...picked.map((t) => tile(t, () => { picked.splice(picked.indexOf(t), 1); draw(); })));
      bank.replaceChildren(...tiles.filter((t) => !picked.includes(t)).map((t) => tile(t, () => { picked.push(t); draw(); })));
      foot.replaceChildren(h('button.primary', { onclick: check, disabled: picked.length < answer.length }, 'Check'));
    }
    function check() {
      const ok = picked.every((t, i) => t.w === answer[i]);
      line.classList.add(ok ? 'right' : 'wrong');
      line.querySelectorAll('button').forEach((b) => { b.disabled = true; });
      foot.replaceChildren(h('p', ok ? 'Yes, that’s it.' : 'Close. It goes like this:'), gujarati(p),
        h('button.primary', { onclick: () => next(ok) }, 'Continue'));
      A.play(p);
    }
    draw();
    return [h('p.kicker', 'Put it in order'), h('p.meaning.big', p.en), line, bank, foot];
  },

  say: (p, next) => [h('p.kicker', 'Say it in Gujarati'), h('p.meaning.big', p.en), recall(p, next)],
};

// Say it from memory first, then check, then judge yourself.
function recall(p, next) {
  const box = h('.recall');
  const hint = h('button.sound.quiet', { onclick: () => { hint.replaceWith(h('p.hint', `Starts with “${words(p)[0]}”`)); } }, 'Hint');
  const answer = h('.answer', h('button.primary', { onclick: () => {
    answer.replaceChildren(gujarati(p, true), listen(p),
      h('p.note', 'How did you do?'),
      h('.pair', h('button.secondary', { onclick: () => next(false) }, 'Not yet'), h('button.primary', { onclick: () => next(true) }, 'I said it')));
    if (hint.isConnected) hint.remove();
    A.play(p);
  } }, 'Check the answer'));
  box.append(trySaying(p), hint, answer);
  return box;
}

// ---- talk ----
function talk() {
  if (!S.me()) return chooser();
  page('talk', h('h1', 'Conversations'), h('p.sub', 'Hear their side, then answer out loud. No multiple choice.'),
    h('.stack', CONVOS.map((c) => {
      const known = c.turns.filter((t) => S.strength(t.you)).length;
      return h('button.row', { onclick: () => runConvo(c) }, h('b', c.title), h('span', c.setting),
        h('small', known === c.turns.length ? 'You know every line' : `You know ${known} of ${c.turns.length} lines`));
    })));
}
function runConvo(c) {
  let i = 0;
  const log = [];
  const bubble = (line, mine) => h(mine ? '.bubble.mine' : '.bubble', h('small', mine ? S.me().name : c.who), gujarati(line), h('span.en', line.en));
  function draw() {
    const head = h('header.top.session', h('button.back', { onclick: talk }, 'Close'), h('progress', { max: c.turns.length, value: i, 'aria-label': 'Conversation progress' }));
    if (i === c.turns.length) {
      S.finishConvo(c.id);
      return show(head, h('.page.narrow.step', h('h1', 'That was a whole conversation.'), h('.log', log.map(([l, m]) => bubble(l, m))),
        h('.pair', h('button.secondary', { onclick: () => runConvo(c) }, 'Go again'), h('button.primary', { onclick: talk }, 'Finish'))));
    }
    const t = c.turns[i], p = S.phrase(t.you);
    const meaning = h('button.sound.quiet', { onclick: () => meaning.replaceWith(h('span.en', t.them.en)) }, 'What does that mean?');
    const now = h('.bubble', h('small', c.who), gujarati(t.them), listen(t.them), meaning);
    show(head, h('.page.narrow.step',
      i === 0 && h('p.sub', c.setting),
      h('.log', log.map(([l, m]) => bubble(l, m)), now),
      h('.yours', h('p.kicker', 'Your turn'), h('p.meaning.big', t.cue),
        recall(p, (ok) => { S.grade(p.id, ok); log.push([t.them, false], [p, true]); i++; draw(); }))));
    A.play(t.them);
    if (i) now.scrollIntoView({ block: 'start' });
  }
  draw();
}

// ---- voices: family recording studio ----
function voices(openTitle) {
  const groups = S.recordable();
  const all = groups.flatMap((g) => g.lines), count = () => all.filter((l) => A.hasClip(l.id)).length;
  const kind = A.voiceKind();
  const tally = h('p.sub'), upd = () => { tally.textContent = `${count()} of ${all.length} lines recorded.`; };
  upd();
  const status = h('p.note', { role: 'status' });
  const file = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: () => restore(file.files[0], status) });
  page('voices',
    h('h1', 'Family voices'), tally,
    h('p', 'Hand the iPad to someone who speaks Gujarati. Their recordings replace the computer voice everywhere.'),
    kind === 'hindi' && h('p.tip', 'This device has no Gujarati voice, so a Hindi one reads the lines for now. The words are right but the accent isn’t.'),
    kind === 'none' && h('p.tip', 'This device has no Gujarati or Hindi voice, so unrecorded lines are silent.'),
    !A.canRecord() && h('p.tip', 'Recording needs a secure (https) address. It won’t work from this one.'),
    groups.map((g) => {
      const n = h('small');
      const recount = () => { n.textContent = `${g.lines.filter((l) => A.hasClip(l.id)).length}/${g.lines.length}`; upd(); };
      recount();
      return h('details', { open: g.title === openTitle }, h('summary', h('b', g.title), n),
        h('ul.phrases', g.lines.map((l) => studioRow(l, recount, g.custom))));
    }),
    h('section', h('h2', 'Add your own phrase'), addForm()),
    h('section', h('h2', 'Move to another device'),
      h('p', 'Save the recordings and your own phrases to a file, send it to the other iPad or iPhone, and load it there.'),
      h('.pair', h('button.secondary', { onclick: () => backup(status) }, 'Save file'), h('button.secondary', { onclick: () => file.click() }, 'Load file')),
      file, status));
}
function studioRow(line, changed, custom) {
  let rec = null, busy = false;
  const li = h('li'), msg = h('p.note', { role: 'status' });
  async function toggle(e) {
    if (busy) return;
    const btn = e.currentTarget;
    busy = true; msg.textContent = '';
    try {
      if (!rec) {
        rec = await A.startRecording();
        btn.textContent = 'Stop'; btn.classList.add('live');
        msg.textContent = 'Recording…';
      } else {
        const blob = await rec.stop(); rec = null; msg.textContent = '';
        if (!blob.size) throw new Error('empty');
        await A.saveClip(line.id, blob);
        changed(); draw(); A.play(line);
      }
    } catch (err) {
      rec = null; draw();
      if (err.name === 'NotAllowedError') msg.textContent = 'Allow the microphone for this site, then try again.';
      else if (err.name !== 'AbortError') msg.textContent = 'That didn’t save. Try again.';
    }
    busy = false;
  }
  function draw() {
    const has = A.hasClip(line.id);
    li.replaceChildren(
      h('div', gujarati(line), h('span.en', line.en), msg),
      h('.acts',
        has && soundBtn('Play', () => A.play(line)),
        A.canRecord() && h('button.mic.small', { onclick: toggle }, has ? 'Redo' : 'Record'),
        has && h('button.sound.quiet', { onclick: async () => {
          if (confirm(`Delete the recording of “${line.ro}”?`)) { await A.deleteClip(line.id); changed(); draw(); }
        } }, 'Delete'),
        custom && h('button.sound.quiet', { onclick: async () => {
          if (confirm(`Remove “${line.ro}” and its recording?`)) { await A.deleteClip(line.id); S.removeCustom(line.id); voices('Our family’s phrases'); }
        } }, 'Remove phrase')));
  }
  draw();
  return li;
}
function addForm() {
  const f = (id, label, req, ph) => [h('label', { for: id }, label), h('input', { id, name: id, required: req, placeholder: ph, maxlength: '120', autocomplete: 'off' })];
  return h('form', { onsubmit: (e) => {
    e.preventDefault();
    const d = new FormData(e.target), get = (k) => d.get(k).trim();
    if (!get('ro') || !get('en')) return;
    S.addCustom({ id: `my-${S.uid()}`, ro: get('ro'), en: get('en'), gu: get('gu') });
    voices('Our family’s phrases');
  } },
  f('ro', 'How it sounds', true, 'Jaldi karo!'), f('en', 'What it means', true, 'Hurry up!'),
  f('gu', 'Gujarati script (optional)', false, 'જલ્દી કરો!'), h('button.primary', 'Add phrase'));
}
async function backup(status) {
  saveFile('bolo-voices.json', { app: 'bolo', version: 1, custom: S.customPhrases(), clips: await A.exportClips() });
  status.textContent = 'File saved. It contains your family’s voices, so share it only with people you trust.';
}
async function restore(file, status) {
  if (!file) return;
  try {
    const d = JSON.parse(await file.text());
    if (d.app !== 'bolo') throw new Error('wrong file');
    S.mergeCustom(Array.isArray(d.custom) ? d.custom : []);
    const n = await A.importClips(d.clips);
    voices();
    alert(`Loaded ${n} recording${n === 1 ? '' : 's'}.`);
  } catch { status.textContent = 'That file couldn’t be loaded. Choose a bolo-voices.json file saved from this app.'; }
}

// ---- settings ----
function settings() {
  const me = S.me();
  if (!me) return chooser();
  const opt = (v, label) => h('label.radio', h('input', { type: 'radio', name: 'show', checked: S.show() === v, onchange: () => S.setShow(v) }), label);
  page('', h('button.back', { onclick: home }, '‹ Back to lessons'), h('h1', me.name),
    h('fieldset', h('legend', 'Show Gujarati as'), opt('both', 'Script and pronunciation'), opt('roman', 'Pronunciation only'), opt('script', 'Script only')),
    h('p.note.after', syncLine(me)),
    h('.stack.gap', h('button.secondary', { onclick: changePin }, 'Change my PIN'),
      h('button.secondary', { onclick: chooser }, 'Lock and switch person')));
}
function syncLine(me) {
  if (!me.link) return 'Progress is saved on this device only.';
  if (me.link.broken) return 'This device is no longer connected. Progress is still saved here; a parent can reconnect it.';
  const t = Y.lastSync();
  return t ? `Synced with your other devices at ${t.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.` : 'Progress is saved here and will sync when you’re online.';
}
function changePin() {
  pinScreen({ title: 'Change your PIN', label: 'Current PIN', back: settings, onPin: async (old) => {
    const again = await S.changePin(old, old); // checks the current PIN without changing it
    if (again) return again;
    choosePin({ title: 'Change your PIN', back: settings, save: async (pin) => { await S.changePin(old, pin); settings(); } });
  } });
}

// ---- start ----
try { await A.openAudio(); } catch (e) { console.warn('Recordings unavailable', e); }
chooser();
Y.onSynced(() => { if (here === 'home') home(); });
Y.startSync();
// Lock again when the app has been out of sight for a while.
let hiddenAt = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) hiddenAt = Date.now();
  else if (hiddenAt && Date.now() - hiddenAt > 5 * 60000 && (S.me() || S.isParent())) chooser();
});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch((e) => console.warn('Offline mode unavailable', e));
