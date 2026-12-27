'use strict';
/* Phone Down. Everything is stored on this phone, in localStorage. */
const KEY = 'phone-down';
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const pad = n => String(n).padStart(2, '0');
const dayKey = (off = 0, now = new Date()) => { const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + off); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const hm = m => { m = Math.max(0, Math.round(m)); const h = Math.floor(m / 60); return h ? (m % 60 ? `${h}h ${m % 60}m` : `${h}h`) : `${m}m`; };
const clock = s => { s = Math.max(0, Math.ceil(s)); const h = Math.floor(s / 3600); return (h ? h + ':' + pad(Math.floor(s / 60) % 60) : Math.floor(s / 60)) + ':' + pad(s % 60); };
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

/* App links. Edit this list to add more. An empty link means "count it, but open it yourself". */
const APPS = [
  ['Instagram', 'instagram://'], ['TikTok', 'snssdk1233://'], ['YouTube', 'youtube://'], ['X', 'twitter://'],
  ['Facebook', 'fb://'], ['Snapchat', 'snapchat://'], ['Reddit', 'reddit://'], ['WhatsApp', 'whatsapp://'], ['Netflix', 'nflx://'],
];
const POINTS = {skip: 10, skipsPerDay: 10, goodDay: 50, strict: 2};
const GRACE = 10; // seconds you can leave a strict session

const fresh = () => ({v: 1, ready: false, name: '', now: 300, goal: 120, apps: [], log: {}, opens: {}, skips: {}, sessions: [], rewards: [], spent: 0, active: null, saved: null});
let S = fresh();
try { const raw = localStorage.getItem(KEY); if (raw) S = {...fresh(), ...JSON.parse(raw)}; } catch (e) { /* first run or private mode */ }
let saveWarned = false;
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); }
  catch (e) { if (!saveWarned) { saveWarned = true; toast("This browser isn't saving your data. Turn off private browsing."); } }
}

/* Points are worked out from history, so nothing can be counted twice. */
function points() {
  const sessions = S.sessions.reduce((a, s) => a + (s.ok ? s.min * (s.strict ? POINTS.strict : 1) : 0), 0);
  const skips = Object.values(S.skips).reduce((a, n) => a + Math.min(n, POINTS.skipsPerDay) * POINTS.skip, 0);
  const today = dayKey();
  const days = Object.entries(S.log).filter(([d, l]) => d < today && l.final && l.min <= l.goal).length * POINTS.goodDay;
  return sessions + skips + days - S.spent;
}
/* A streak counts finished days only. Yesterday can still be waiting for its final number. */
function streak() {
  let n = 0, i = -1;
  const y = S.log[dayKey(-1)];
  if (!y || !y.final) i = -2;
  for (;; i--) { const l = S.log[dayKey(i)]; if (l && l.final && l.min <= l.goal) n++; else return n; }
}

let tab = 'today', step = 0, pause = null, wake = null, pickMin = 30, strict = false, toastT;
function toast(t) { const el = $('#toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), 3200); }

/* ---------- Screens ---------- */
function render() {
  const v = $('#view'), full = !S.ready || !!S.active || !!pause;
  v.className = full ? 'full' : '';
  $('#tabs').hidden = full;
  if (!S.ready) v.innerHTML = setup();
  else if (S.active) { v.innerHTML = running(); tick(); }
  else if (pause) { v.innerHTML = pausing(); tick(); }
  else {
    v.innerHTML = {today, focus, apps, rewards}[tab]();
    $('#tabs').innerHTML = [['today', 'Today'], ['focus', 'Focus'], ['apps', 'Apps'], ['rewards', 'Rewards']].map(([id, l]) => `<button data-act="tab" data-v="${id}" ${tab === id ? 'aria-current="page"' : ''}>${l}</button>`).join('');
  }
  const sky = v.querySelector('.sky');
  document.querySelector('meta[name=theme-color]').content = sky ? getComputedStyle(sky).backgroundColor : '#f4f8f3';
}

function today() {
  const l = S.log[dayKey()], used = l ? l.min : 0, left = S.goal - used, f = used / S.goal;
  const mood = left < 0 ? 'night' : f >= .85 ? 'dusk' : f >= .5 ? 'late' : 'noon';
  const n = streak(), y = S.log[dayKey(-1)];
  const askY = (!y || !y.final) && S.started && dayKey(-1) >= S.started;
  return `<div class="sky ${mood}">
    <div class="sun" style="top:${left < 0 ? 120 : 84 + Math.min(f, 1) * 190}px"></div><div class="land"></div>
    <div class="words"><div class="top"><span>${n ? plural(n, 'day') + ' in a row' : 'No streak yet'}</span>
      <button class="icon" data-act="settings" aria-label="Settings"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.6"/><circle cx="8" cy="17" r="2.6"/></svg></button></div>
      <div class="big">${hm(Math.abs(left))}</div><p>${left < 0 ? `over your ${hm(S.goal)} goal` : l ? `left of your ${hm(S.goal)} today` : `to use today`}</p></div>
    <button class="btn gold" data-act="log" data-v="${dayKey()}">${l ? "Update today's screen time" : "Add today's screen time"}</button></div>
  ${askY ? `<div class="nudge"><span>What did yesterday end on?</span><button data-act="log" data-v="${dayKey(-1)}">Add it</button></div>` : ''}
  <section><h2>This week</h2>${week()}</section>
  <section><h2>${points()} points</h2><p class="soft">Finish a day under your goal for ${POINTS.goodDay} more.</p>
  <button class="btn plain" data-act="share" style="text-align:left;padding-left:0">Send my week to a friend</button></section>`;
}
function week() {
  const ds = [-6, -5, -4, -3, -2, -1, 0].map(o => dayKey(o));
  const max = Math.max(S.goal * 1.25, ...ds.map(d => S.log[d] ? S.log[d].min : 0));
  return `<div class="week"><div class="goal" style="top:${116 - S.goal / max * 116}px"></div>${ds.map(d => {
    const l = S.log[d], [Y, M, D] = d.split('-').map(Number), nm = new Date(Y, M - 1, D).toLocaleDateString('en', {weekday: 'short'});
    return `<button class="day ${!l ? 'none' : l.min > l.goal ? 'bad' : ''}" data-act="log" data-v="${d}" aria-label="${nm}, ${l ? hm(l.min) : 'nothing added'}. Edit"><div class="col"><i style="height:${l ? l.min / max * 100 : 0}%"></i></div><b>${nm}</b><span>${l ? (l.min / 60).toFixed(1) + 'h' : 'add'}</span></button>`;
  }).join('')}</div><p class="soft" style="margin-top:12px;font-size:15px">The dashed line is your ${hm(S.goal)} goal. Tap a day to change it.</p>`;
}

function focus() {
  const done = S.sessions.filter(s => s.ok), wk = done.filter(s => s.date >= dayKey(-6)).reduce((a, s) => a + s.min, 0);
  return `<section class="page"><h1>Put it down for a while</h1>
  <div class="pick">${[15, 30, 60, 90].map(m => `<button class="chip" data-act="min" data-v="${m}" aria-pressed="${pickMin === m}">${m} min</button>`).join('')}</div>
  <label class="check"><input type="checkbox" id="strict" ${strict ? 'checked' : ''}><span><strong>Strict</strong><br><span class="soft">The screen stays on this app. Leave for more than ${GRACE} seconds, even for a call, and the session is lost.${'wakeLock' in navigator ? '' : ' Turn off auto-lock first, or your phone will end it.'}</span></span></label>
  <button class="btn" data-act="start">Start ${pickMin} minutes for ${pickMin * (strict ? POINTS.strict : 1)} points</button></section>
  <section><h2>${wk ? hm(wk) + ' of focus this week' : 'No focus time yet this week'}</h2>
  <ul class="rows">${S.sessions.slice(-5).reverse().map(s => `<li><div class="t"><strong>${s.min} minutes${s.strict ? ', strict' : ''}</strong><span>${s.date === dayKey() ? 'Today' : s.date}</span></div><span>${s.ok ? '+' + s.min * (s.strict ? POINTS.strict : 1) : 'Ended early'}</span></li>`).join('')}</ul></section>`;
}
function running() {
  const a = S.active;
  if (a.ask) return `<div class="stage sky late"><div class="land"></div><h1>${a.min} minutes done</h1><p>Did you stay off your phone the whole time?</p><div class="grow"></div><button class="btn gold" data-act="honest" data-v="1">Yes, I stayed off</button><button class="btn plain" data-act="honest" data-v="0">No, I slipped</button></div>`;
  return `<div class="stage sky noon" id="run"><div class="sun" id="runsun"></div><div class="land"></div><div class="big" id="left" style="margin-top:10px"></div>
  <p>${a.strict ? 'Strict session. Stay on this screen.' : 'You can lock your phone. The clock keeps going.'}</p><div class="grow"></div>
  <button class="btn plain" data-act="quit">End early</button></div>`;
}

const opens = id => (S.opens[dayKey()] || {})[id] || 0;
function apps() {
  return `<section class="page"><h1>Open them from here</h1><p class="soft" style="margin-top:10px">Take these apps off your home screen. Each one gets a short pause first, so opening it is a choice.</p>
  <ul class="rows">${S.apps.map(a => { const n = opens(a.id); return `<li><div class="t"><strong>${esc(a.name)}</strong><span class="${n > a.limit ? 'bad' : ''}">Opened ${n} of ${plural(a.limit, 'time')} today</span></div><button class="icon" data-act="editapp" data-v="${a.id}" aria-label="Edit ${esc(a.name)}" style="margin:0"><svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg></button><button class="small" data-act="pause" data-v="${a.id}" aria-label="Open ${esc(a.name)}">Open</button></li>`; }).join('') || '<li class="soft">Add the app you lose the most time to.</li>'}</ul>
  <button class="btn" data-act="editapp" data-v="" style="margin-top:14px">Add an app</button></section>`;
}
function pausing() {
  const a = pause.app, n = opens(a.id), over = n >= a.limit;
  return `<div class="stage"><h1>${over ? `You said ${plural(a.limit, 'time')} a day` : `Do you need ${esc(a.name)} right now?`}</h1><p>${over ? `You've already opened ${esc(a.name)} ${plural(n, 'time')} today, so this pause is longer.` : `This would be time ${n + 1} of ${a.limit} today.`}</p>
  <div class="grow" style="display:grid"><div class="breath" id="count"></div></div>
  <button class="btn" data-act="skip">Leave it${(S.skips[dayKey()] || 0) < POINTS.skipsPerDay ? ` for ${POINTS.skip} points` : ''}</button><button class="btn plain" data-act="go" id="go" disabled>Open ${esc(a.name)}</button></div>`;
}

function rewards() {
  const p = points();
  return `<section class="page"><h1>${p} points to spend</h1><p class="soft" style="margin-top:10px">Pick treats you'd really want, set a price, and only have them once you've earned them.</p>
  <ul class="rows">${S.rewards.map(r => `<li><div class="t"><strong>${esc(r.name)}</strong><span>${p >= r.cost ? plural(r.cost, 'point') : `${r.cost - p} more to go`}</span></div><button class="icon" data-act="editreward" data-v="${r.id}" aria-label="Edit ${esc(r.name)}" style="margin:0"><svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg></button><button class="small" data-act="claim" data-v="${r.id}" ${p >= r.cost ? '' : 'disabled style="opacity:.4"'}>Claim</button></li>`).join('') || '<li class="soft">Nothing here yet. A takeaway at 500 points is about ten good days.</li>'}</ul>
  <button class="btn" data-act="editreward" data-v="" style="margin-top:14px">Add a reward</button></section>
  <section><h2>How you earn</h2><ul class="rows"><li><div class="t">A day under your goal</div>${POINTS.goodDay}</li><li><div class="t">Leaving an app closed</div>${POINTS.skip}</li><li><div class="t">Each focus minute</div>1</li><li><div class="t">Each strict focus minute</div>${POINTS.strict}</li></ul></section>`;
}

/* ---------- Setup ---------- */
// h hours a day over ten years = h * 10 / 24 years, day and night
const yrs = min => { const months = Math.round(min / 60 * 120 / 24), y = Math.floor(months / 12), m = months % 12; return [y && plural(y, 'year'), m && plural(m, 'month')].filter(Boolean).join(' and ') || 'under a month'; };
let chosen = new Set();
const browserTab = () => !matchMedia('(display-mode: standalone)').matches && !navigator.standalone;
function setup() {
  const next = (l, dis) => `<div class="grow"></div><button class="btn" data-act="next" ${dis ? 'disabled' : ''} id="next">${l}</button>${step ? '<button class="btn plain" data-act="back">Back</button>' : ''}`;
  return [
    () => `<div class="stage sky noon"><div class="sun" style="top:46%;right:34px;width:150px;height:150px"></div><div class="land"></div><h1 style="font-size:52px">Phone Down</h1><p>Use your phone less. Set a goal, pause before you open an app, and earn rewards for staying off.</p>${browserTab() ? '<p style="font-size:16px"><strong>Add this to your home screen first.</strong> On iPhone, tap Share in Safari, then Add to Home Screen. On Android, use the Chrome menu. Then open it from there.</p>' : ''}<div class="grow"></div><button class="btn gold" data-act="next">Get started</button><button class="btn plain" data-act="import">Restore a backup</button></div>`,
    () => `<div class="stage"><h1>How long are you on your phone each day?</h1><p class="soft">Your phone knows. Look under Settings, then Screen Time or Digital Wellbeing.</p><div class="big" id="out" style="margin-top:44px">${hm(S.now)}</div><input type="range" id="now" min="60" max="840" step="15" value="${S.now}" aria-label="Hours a day now">${next('Next')}</div>`,
    () => `<div class="stage sky night"><div class="sun" style="top:58%;right:44px"></div><div class="land"></div><p style="margin-top:0">At ${hm(S.now)} a day, over the next ten years your phone gets</p><h1 style="font-size:56px;margin-top:14px">${yrs(S.now)}</h1><p>That's full days and nights, with no breaks for sleep.</p><div class="grow"></div><button class="btn gold" data-act="next">Take some back</button><button class="btn plain" data-act="back">Back</button></div>`,
    () => `<div class="stage"><h1>What would feel good instead?</h1><div class="big" id="out" style="margin-top:44px">${hm(S.goal)}</div><input type="range" id="goal" min="30" max="${S.now}" step="15" value="${S.goal}" aria-label="Daily goal"><p id="back10">${gain()}</p>${next('Set my goal')}</div>`,
    () => `<div class="stage" style="overflow:auto"><h1>Which apps pull you in?</h1><p class="soft">Two or three is plenty to start.</p><div class="pick two">${APPS.map(([n]) => `<button class="chip" data-act="choose" data-v="${n}" aria-pressed="${chosen.has(n)}">${n}</button>`).join('')}</div>${next('Next')}</div>`,
    () => `<div class="stage"><h1>Make it a promise</h1><label class="f">Your name<input id="name" autocomplete="given-name" maxlength="30" value="${esc(S.name)}"></label><p style="font-size:24px;line-height:1.3;margin-top:28px">I<span id="pn">${S.name ? ', ' + esc(S.name) + ',' : ''}</span> will keep my phone under ${hm(S.goal)} a day.</p><div class="grow"></div><button class="btn hold" id="hold"><span>Hold to promise</span></button><button class="btn plain" data-act="back">Back</button></div>`,
  ][step]();
}
const gain = () => S.now > S.goal ? `You'd get back ${hm(S.now - S.goal)} a day. Over ten years, that's ${yrs(S.now - S.goal)}.` : 'Same as now. Try going a little lower.';
function finishSetup() {
  S.apps = [...chosen].map(n => ({id: uid(), name: n, url: APPS.find(a => a[0] === n)[1], limit: 5}));
  S.ready = true; S.started = dayKey(); save(); tab = 'today'; render();
}
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

/* ---------- Dialogs ---------- */
function dialog(html, onSubmit) {
  const d = $('#dlg'); d.innerHTML = onSubmit ? `<form method="dialog">${html}</form>` : html;
  if (onSubmit) d.querySelector('form').onsubmit = e => { e.preventDefault(); if (onSubmit(new FormData(e.target)) !== false) { d.close(); render(); } };
  if (!d.open) d.showModal();
}
function logDialog(d) {
  const l = S.log[d], isToday = d === dayKey(), [Y, M, D] = d.split('-').map(Number);
  const nm = isToday ? 'Today' : d === dayKey(-1) ? 'Yesterday' : new Date(Y, M - 1, D).toLocaleDateString('en', {weekday: 'long'});
  dialog(`<h2>${nm}'s screen time</h2><p class="soft">On iPhone, it's in Settings under Screen Time. On Android, it's under Digital Wellbeing.</p>
  <div class="two"><label class="f">Hours<input name="h" type="number" inputmode="numeric" min="0" max="24" value="${l ? Math.floor(l.min / 60) : ''}" placeholder="0"></label><label class="f">Minutes<input name="m" type="number" inputmode="numeric" min="0" max="59" value="${l ? l.min % 60 : ''}" placeholder="0"></label></div>
  <button class="btn">Save</button><button type="button" class="btn plain" data-act="close">Cancel</button>`, f => {
    if (f.get('h') === '' && f.get('m') === '') { toast('Add the hours or minutes first.'); return false; }
    const min = +f.get('h') * 60 + +f.get('m');
    if (min > 1440) { toast('A day only has 24 hours.'); return false; }
    const before = points();
    S.log[d] = {min, goal: l ? l.goal : S.goal, final: !isToday}; save();
    const got = points() - before; toast(got > 0 ? `Under your goal. ${got} points earned.` : 'Saved');
  });
}
function appDialog(id) {
  const a = S.apps.find(x => x.id === id);
  dialog(`<h2>${a ? 'Edit ' + esc(a.name) : 'Add an app'}</h2><label class="f">App name<input name="name" list="known" required maxlength="30" value="${a ? esc(a.name) : ''}"></label><datalist id="known">${APPS.map(x => `<option value="${x[0]}">`).join('')}</datalist>
  <label class="f">Opens allowed a day<input name="limit" type="number" inputmode="numeric" min="1" max="99" required value="${a ? a.limit : 5}"></label>
  <button class="btn">${a ? 'Save' : 'Add app'}</button>${a ? `<button type="button" class="btn plain" data-act="delapp" data-v="${id}">Remove</button>` : '<button type="button" class="btn plain" data-act="close">Cancel</button>'}`, f => {
    const name = f.get('name').trim(); if (!name) return false;
    const url = (APPS.find(x => x[0].toLowerCase() === name.toLowerCase()) || [])[1] || '';
    if (a) Object.assign(a, {name, url, limit: +f.get('limit')}); else S.apps.push({id: uid(), name, url, limit: +f.get('limit')});
    save();
  });
}
function rewardDialog(id) {
  const r = S.rewards.find(x => x.id === id);
  dialog(`<h2>${r ? 'Edit reward' : 'Add a reward'}</h2><label class="f">What is it?<input name="name" required maxlength="50" value="${r ? esc(r.name) : ''}"></label><label class="f">Price in points<input name="cost" type="number" inputmode="numeric" min="1" max="99999" required value="${r ? r.cost : 500}"></label>
  <button class="btn">${r ? 'Save' : 'Add reward'}</button>${r ? `<button type="button" class="btn plain" data-act="delreward" data-v="${id}">Remove</button>` : '<button type="button" class="btn plain" data-act="close">Cancel</button>'}`, f => {
    const name = f.get('name').trim(); if (!name) return false;
    if (r) Object.assign(r, {name, cost: +f.get('cost')}); else S.rewards.push({id: uid(), name, cost: +f.get('cost')});
    save();
  });
}
function settings() {
  dialog(`<h2>Settings</h2><div class="two"><label class="f">Goal, hours<input name="h" type="number" inputmode="numeric" min="0" max="23" value="${Math.floor(S.goal / 60)}"></label><label class="f">Minutes<input name="m" type="number" inputmode="numeric" min="0" max="59" value="${S.goal % 60}"></label></div><p class="soft" style="font-size:15px">A new goal counts from today. Past days keep the goal they had.</p>
  <button class="btn">Save goal</button><button type="button" class="btn plain" data-act="export">Save a backup</button><button type="button" class="btn plain" data-act="import">Restore a backup</button><button type="button" class="btn plain" data-act="reset" style="color:var(--over)">Delete everything</button><button type="button" class="btn plain" data-act="close">Close</button>`, f => {
    const g = +f.get('h') * 60 + +f.get('m'); if (g < 5) { toast('Set a goal of at least 5 minutes.'); return false; }
    S.goal = g; const t = S.log[dayKey()]; if (t) t.goal = g; save(); toast('Goal saved');
  });
}
function importFile() {
  const i = document.createElement('input'); i.type = 'file'; i.accept = '.json,application/json';
  i.onchange = async () => {
    try {
      const d = JSON.parse(await i.files[0].text());
      if (d.v !== 1 || typeof d.log !== 'object' || !Array.isArray(d.apps) || !Array.isArray(d.sessions) || !Array.isArray(d.rewards)) throw 0;
      // Only links from the built-in list are kept, so a backup file can't add its own.
      d.apps.forEach(a => { a.id = String(a.id).replace(/\W/g, ''); a.limit = +a.limit || 5; a.url = (APPS.find(x => x[0] === a.name) || [])[1] || ''; });
      d.rewards.forEach(r => { r.id = String(r.id).replace(/\W/g, ''); r.cost = +r.cost || 1; });
      S = {...fresh(), ...d, active: null}; save(); $('#dlg').close(); render(); toast('Backup restored');
    } catch (e) { toast("That file isn't a Phone Down backup."); }
  };
  i.click();
}

/* ---------- Focus sessions ---------- */
async function holdWake() { try { if (S.active && S.active.strict && !S.active.ask && document.visibilityState === 'visible') wake = await navigator.wakeLock.request('screen'); } catch (e) { /* not supported */ } }
function endSession(ok) {
  const a = S.active; S.sessions.push({date: dayKey(0, new Date(a.start)), min: a.min, strict: a.strict, ok}); S.active = null; save();
  if (wake) { wake.release().catch(() => {}); wake = null; }
  tab = 'focus'; render();
  toast(ok ? `${a.min * (a.strict ? POINTS.strict : 1)} points earned` : 'Session ended. No points this time.');
}
let lastBeat = 0;
function tick() {
  const now = Date.now(), a = S.active;
  if (a && !a.ask) {
    if (now >= a.end) { if (a.strict) endSession(true); else { a.ask = true; save(); render(); } return; }
    const el = $('#left'); if (!el) return;
    el.textContent = clock((a.end - now) / 1000);
    const f = (now - a.start) / (a.end - a.start), s = $('#runsun');
    s.style.right = `${-10 + (1 - f) * 70}%`; s.style.top = `${52 - Math.sin(Math.PI * f) * 22}%`;
    $('#run').className = 'stage sky ' + (f > .85 ? 'dusk' : f > .5 ? 'late' : 'noon');
    if (a.strict && document.visibilityState === 'visible' && now - lastBeat > 3000) { lastBeat = now; a.seen = now; save(); }
  } else if (pause) {
    const l = Math.ceil((pause.until - now) / 1000), c = $('#count'), g = $('#go'); if (!c) return;
    c.textContent = l > 0 ? l : ''; g.disabled = l > 0;
  }
}
// Strict check: how long were we away, and did the session finish before that mattered?
function strictCheck() {
  const a = S.active; if (!a || !a.strict || !a.seen) return;
  if (Date.now() - a.seen > GRACE * 1000 && a.seen + GRACE * 1000 < a.end) endSession(false);
  else { a.seen = Date.now(); save(); }
}
let shownDay = dayKey();
document.addEventListener('visibilitychange', () => {
  const a = S.active;
  if (document.visibilityState === 'hidden') { if (a && a.strict) { a.seen = Date.now(); save(); } return; }
  strictCheck(); holdWake(); tick();
  if (dayKey() !== shownDay && !$('#dlg').open) { shownDay = dayKey(); render(); }
});
setInterval(tick, 250);

/* ---------- Taps ---------- */
const act = {
  tab: v => { tab = v; render(); scrollTo(0, 0); },
  next: () => { step++; if (step === 3) S.goal = Math.min(S.goal, S.now); render(); },
  back: () => { step--; render(); },
  choose: v => { chosen.has(v) ? chosen.delete(v) : chosen.add(v); document.querySelector(`[data-act=choose][data-v="${v}"]`).setAttribute('aria-pressed', chosen.has(v)); },
  log: logDialog, settings, close: () => $('#dlg').close(), import: importFile,
  min: v => { pickMin = +v; render(); },
  start: () => { const n = Date.now(); S.active = {start: n, end: n + pickMin * 60000, min: pickMin, strict, seen: n}; save(); render(); holdWake(); },
  quit: () => dialog(`<h2>End this session?</h2><p>You won't get any points for it.</p><button class="btn" data-act="close">Keep going</button><button class="btn plain" data-act="quityes">End session</button>`),
  quityes: () => { $('#dlg').close(); if (S.active && !S.active.ask) endSession(false); },
  honest: v => endSession(v === '1'),
  pause: id => { const app = S.apps.find(a => a.id === id); pause = {app, until: Date.now() + (opens(id) >= app.limit ? 30 : 10) * 1000}; render(); },
  skip: () => { const d = dayKey(), n = S.skips[d] || 0; S.skips[d] = n + 1; save(); pause = null; render(); toast(n < POINTS.skipsPerDay ? `Nice. ${POINTS.skip} points.` : 'Nice.'); },
  go: () => { const a = pause.app, o = S.opens[dayKey()] = S.opens[dayKey()] || {}; o[a.id] = (o[a.id] || 0) + 1; save(); pause = null; render(); if (a.url) location.href = a.url; else toast(`Counted. You can open ${a.name} now.`); },
  editapp: appDialog, editreward: rewardDialog,
  delapp: id => { S.apps = S.apps.filter(a => a.id !== id); save(); $('#dlg').close(); render(); },
  delreward: id => { S.rewards = S.rewards.filter(a => a.id !== id); save(); $('#dlg').close(); render(); },
  claim: id => { const r = S.rewards.find(x => x.id === id); dialog(`<h2>Claim ${esc(r.name)}?</h2><p>This uses ${plural(r.cost, 'point')}.</p><button class="btn" data-act="claimyes" data-v="${id}">Claim</button><button class="btn plain" data-act="close">Not yet</button>`); },
  claimyes: id => { const r = S.rewards.find(x => x.id === id); $('#dlg').close(); if (points() < r.cost) return; S.spent += r.cost; save(); render(); toast('Claimed. Enjoy it.'); },
  share: async () => {
    const ls = [-6, -5, -4, -3, -2, -1].map(o => S.log[dayKey(o)]).filter(l => l && l.final);
    if (!ls.length) return toast('Add a full day first, then share it.');
    const text = `My phone this week: ${hm(ls.reduce((a, l) => a + l.min, 0) / ls.length)} a day on average, under my goal on ${ls.filter(l => l.min <= l.goal).length} of ${plural(ls.length, 'day')}. Keep me honest.`;
    try { if (navigator.share) await navigator.share({text}); else { await navigator.clipboard.writeText(text); toast('Copied. Paste it to a friend.'); } } catch (e) { /* cancelled */ }
  },
  export: async () => {
    const f = new File([JSON.stringify(S)], `phone-down-${dayKey()}.json`, {type: 'application/json'});
    if (navigator.canShare && navigator.canShare({files: [f]})) { try { await navigator.share({files: [f]}); } catch (e) { /* cancelled */ } return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click();
  },
  reset: () => dialog(`<h2>Delete everything?</h2><p>Your history, points and rewards go for good. Save a backup first if you might want them.</p><button class="btn" data-act="close">Keep my data</button><button class="btn plain" data-act="resetyes" style="color:var(--over)">Delete everything</button>`),
  resetyes: () => { S = fresh(); step = 0; chosen = new Set(); save(); $('#dlg').close(); render(); },
};
document.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b && !b.disabled) act[b.dataset.act](b.dataset.v); });
document.addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'now') { S.now = +t.value; $('#out').textContent = hm(S.now); }
  if (t.id === 'goal') { S.goal = +t.value; $('#out').textContent = hm(S.goal); $('#back10').textContent = gain(); }
  if (t.id === 'name') { S.name = t.value.trim(); $('#pn').textContent = S.name ? `, ${S.name},` : ''; }
  if (t.id === 'strict') { strict = t.checked; render(); $('#strict').focus(); }
});
let holdT;
const holdOn = e => { const h = e.target.closest && e.target.closest('#hold'); if (!h || (e.type === 'keydown' && (e.repeat || ![' ', 'Enter'].includes(e.key)))) return; h.classList.add('on'); clearTimeout(holdT); holdT = setTimeout(finishSetup, 1500); };
const holdOff = () => { clearTimeout(holdT); const h = $('#hold'); if (h) h.classList.remove('on'); };
document.addEventListener('pointerdown', holdOn); document.addEventListener('keydown', holdOn);
['pointerup', 'pointercancel', 'keyup'].forEach(t => document.addEventListener(t, holdOff));
document.addEventListener('contextmenu', e => { if (e.target.closest('#hold')) e.preventDefault(); });

strictCheck(); render(); holdWake();
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
