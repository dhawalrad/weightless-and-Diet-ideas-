// Screens. All data stays in this browser (localStorage); nothing is sent anywhere.
{
const L = window.Logic, KEY = 'weightless-v1';
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const blank = () => ({ profile: null, draft: { health: [], avoid: [] }, logs: [], habits: {}, weights: [], waist: [], hunger: {}, list: [], shift: 'day', resetAt: 0 });
let S = blank(), canSave = true;
try { S = Object.assign(blank(), JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { canSave = false; }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { canSave = false; } };
let ui = { skip: 0, place: null, minutes: null, wipe: false, reset: false, err: '', removed: null };

const persona = () => PERSONAS.find(p => p.id === S.profile.persona);
const mode = () => L.mode(S.profile.health);
const numbers = () => mode() !== 'ideas';
const today = () => L.dayKey(Date.now(), L.startHour(S.profile));
const ideaById = id => IDEAS.find(i => i.id === id);
const seg = (act, opts, cur, label) => `<div class="seg" role="group" aria-label="${label}">${opts.map(([v, t]) =>
  `<button data-act="${act}" data-v="${v}" aria-pressed="${String(v) === String(cur)}">${t}</button>`).join('')}</div>`;
let toastTimer;
const toast = t => { $('#toast').textContent = t; clearTimeout(toastTimer); toastTimer = setTimeout(() => { $('#toast').textContent = ''; }, 4000); };

// A dinner plate: half vegetables, a quarter protein, a quarter carbohydrate. The rim fills with today's protein.
function plate(share) {
  const c = 2 * Math.PI * 136, off = c * (1 - Math.min(1, share || 0));
  return `<svg class="plate" viewBox="0 0 300 300" aria-hidden="true">
  <ellipse cx="156" cy="162" rx="138" ry="136" fill="#260a2d"/>
  <circle cx="150" cy="150" r="140" fill="#fff"/><circle cx="150" cy="150" r="136" fill="none" stroke="#ecd5e6" stroke-width="8"/>
  <circle class="ring" cx="150" cy="150" r="136" fill="none" stroke="#ffb91f" stroke-width="8" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${off}" transform="rotate(-90 150 150)" ${share ? '' : 'opacity="0"'}/>
  <circle cx="150" cy="150" r="108" fill="#f8eaf2"/>
  <path d="M143 52C96 54 54 96 54 150s42 96 89 98c10-30-6-60 2-98 6-34 6-66-2-98z" fill="#3f8f3a"/>
  <path d="M143 52C96 54 54 96 54 150c0 14 3 28 8 40 20-60 40-96 81-138z" fill="#62b04d"/>
  ${[[92, 112], [116, 86], [84, 156], [112, 140], [98, 196], [124, 218], [126, 176]].map(([x, y], i) => `<g><circle cx="${x}" cy="${y + 3}" r="16" fill="#2c6b2b"/><circle cx="${x}" cy="${y}" r="16" fill="${i % 3 == 1 ? '#e8432f' : '#7cc45c'}"/><circle cx="${x - 5}" cy="${y - 5}" r="5" fill="${i % 3 == 1 ? '#ff8a70' : '#b0e08c'}"/></g>`).join('')}
  <path d="M160 60c44 2 84 34 86 80-26 8-58 8-84 0-6-26-8-54-2-80z" fill="#b9652a"/>
  <path d="M160 60c44 2 78 28 84 66-28 6-56 6-83 0-5-22-6-44-1-66z" fill="#e39a4c"/>
  <path d="M176 78l14 38M198 80l12 38M220 92l8 24" stroke="#9a4c1c" stroke-width="6" stroke-linecap="round"/>
  <path d="M160 160c28-8 58-8 86 0-4 46-40 82-86 86-6-28-6-58 0-86z" fill="#e6c987"/>
  <path d="M160 160c28-8 58-8 86 0-2 16-6 26-12 36-22-12-48-14-76-8 0-10 0-18 2-28z" fill="#fff1c9"/>
  ${[[178, 178], [200, 172], [222, 180], [186, 202], [210, 206], [176, 224], [198, 226]].map(([x, y], i) => `<ellipse cx="${x}" cy="${y}" rx="8" ry="3.4" fill="#fffdf2" transform="rotate(${i * 37} ${x} ${y})"/>`).join('')}
  </svg>`;
}

const top = (title, body, share, back) => `<header class="top"><div class="wrap"><div class="bar"><span class="brand">Weightless</span>${S.profile ? (back ? '<button data-act="go" data-v="eat">Done</button>' : '<button data-act="go" data-v="you">My settings</button>') : ''}</div>
  <div class="hero"><div><h1>${title}</h1>${body}</div>${plate(share)}</div></div></header>`;
const tabs = cur => `<nav class="tabs" aria-label="Screens"><div class="wrap">${[['eat', 'Eat now'], ['log', 'Log'], ['week', 'My week']].map(([k, t]) => `<a href="#${k}" ${k === cur ? 'aria-current="page"' : ''}>${t}</a>`).join('')}</div></nav>`;
const proteinLine = () => {
  if (!numbers()) return '';
  const g = L.proteinGoal(S.profile, persona()), p = L.week(S, Date.now()).today.protein;
  return `<p class="count"><b>${p} g</b> ${g ? `of about ${g} g protein today` : 'protein today'}</p>`;
};
const share = () => { const g = L.proteinGoal(S.profile, persona()); return g ? L.week(S, Date.now()).today.protein / g : 0; };

/* ---------- set up and settings ---------- */
const HEALTH = [['under18', 'I am under 18'], ['pregnant', 'I am pregnant or breastfeeding'], ['ed', 'I have, or have had, an eating disorder'], ['condition', 'I have diabetes, kidney disease or another condition, take regular medicine, or follow a special diet']];
function setup(first) {
  const d = S.draft, radio = (name, opts) => opts.map(([v, t]) => `<label class="check"><input type="radio" id="${name}-${v}" name="${name}" value="${v}" ${d[name] === v ? 'checked' : ''}>${t}</label>`).join('');
  const boxes = (name, opts) => opts.map(([v, t]) => `<label class="check"><input type="checkbox" id="${name}-${v}" name="${name}" value="${v}" ${(d[name] || []).includes(v) ? 'checked' : ''}>${t}</label>`).join('');
  const p = PERSONAS.find(x => x.id === d.persona), m = L.mode(d.health);
  return top(first ? 'Which of these sounds like you?' : 'My settings', `<p>${first ? 'Pick the closest one. It changes the meals, the reminders and how much you log. You can switch at any time.' : 'Change anything here. Your food log stays as it is.'}</p>`, 0, !first) + `
  <main><form id="setup" class="wrap sect stackv" style="gap:32px" novalidate>
  <fieldset><legend>${first ? 'Your days' : 'Which sounds like you?'}</legend><div class="people">${PERSONAS.map(x => `<label class="person"><input type="radio" id="persona-${x.id}" name="persona" value="${x.id}" ${d.persona === x.id ? 'checked' : ''}><b>${x.pick}</b><span class="soft">${x.detail}</span></label>`).join('')}</div>
  ${p ? `<p class="note" style="margin-top:12px"><b>What changes for you:</b> ${p.changes}</p>` : ''}</fieldset>
  <div class="two"><fieldset><legend>Where do you shop?</legend>${radio('country', [['uk', 'United Kingdom'], ['in', 'India']])}</fieldset>
  <fieldset><legend>What do you eat?</legend>${radio('diet', L.DIETS)}</fieldset></div>
  <fieldset><legend>Anything to leave out?</legend><div class="cols">${boxes('avoid', L.AVOIDS)}</div><p class="soft small">Ideas containing these are hidden. If you have an allergy, still check every label and ask before you eat out.</p></fieldset>
  <fieldset><legend>Do any of these apply to you?</legend>${boxes('health', HEALTH)}
  ${m === 'stop' ? '<p class="note">Weightless is for adults. If you are worried about food or weight, talk to a parent, your school nurse or your doctor.</p>' : m === 'ideas' ? '<p class="note">You will get meal ideas and gentle habits, with no calories, protein goals or weight. Please talk to your doctor or midwife before trying to lose weight.</p>' : m === 'ownGoal' ? '<p class="note">Please check with your doctor before changing how you eat, especially your protein or carbohydrates. The app will not set you a protein goal, but you can enter one you have agreed with them.</p>' : ''}
  ${d.persona === 'maintain' && m !== 'stop' ? '<p class="note" style="margin-top:10px">Only change or stop your medicine with your prescriber. Contact them or a pharmacist if you keep being sick, cannot keep fluids down or have bad stomach pain.</p>' : ''}</fieldset>
  ${d.persona === 'shift' ? `<label class="f" style="max-width:320px"><span>When does your day usually start?</span><select id="dayStart" name="dayStart">${Array.from({ length: 24 }, (_, h) => `<option value="${h}" ${h === Number(d.dayStart ?? 4) ? 'selected' : ''}>${String(h).padStart(2, '0')}:00</option>`).join('')}</select><span class="soft small">Meals before this time count towards the day before. Change it when your rota changes.</span></label>` : ''}
  ${p && ['full', 'ownGoal'].includes(m) ? `<fieldset><legend>Your own targets, if you have them</legend><div class="fields" style="max-width:560px"><label class="f"><span>Protein a day, in grams</span><input id="proteinGoal" name="proteinGoal" inputmode="numeric" value="${esc(d.proteinGoal)}" placeholder="${m === 'full' ? p.meals * p.perMeal : 'Leave empty'}"></label>
  ${p.showKcal ? `<label class="f"><span>Calories a day</span><input id="kcalTarget" name="kcalTarget" inputmode="numeric" value="${esc(d.kcalTarget)}" placeholder="Leave empty"></label>` : ''}</div>
  <p class="soft small" style="margin-top:8px">${p.showKcal ? 'This version does not work out a calorie target for you. ' : 'Calories stay hidden for this choice. '}${m === 'full' ? `If you leave protein empty, it aims for about ${p.perMeal} g at each of ${p.meals} meals.` : ''}</p></fieldset>` : ''}
  <div class="stackv">${ui.err ? `<p class="err" role="alert">${esc(ui.err)}</p>` : ''}${m === 'stop' ? '' : `<div class="row"><button class="main" type="submit">${first ? 'Show me what to eat' : 'Save settings'}</button></div>`}
  <p class="soft small">Everything you enter stays in this browser on this device. It is not sent to anyone, and clearing your browser removes it.${canSave ? '' : ' This browser is blocking storage, so it will be lost when you close the page.'}</p></div>
  ${first ? '' : `<section class="stackv"><h2>About the numbers</h2><p>Calories and protein are worked out from standard food tables (USDA SR Legacy and the Indian Food Composition Tables 2017) for the amounts shown. Brands differ, so trust the label over the app. Shops listed usually sell this kind of food, but stock is not checked.</p><p>Weightless gives general food ideas, not medical advice.</p>
  <h2>Delete my data</h2><div class="row">${ui.wipe ? '<button type="button" class="main" data-act="wipe">Yes, delete everything</button><button type="button" class="line" data-act="wipe-no">Keep it</button>' : '<button type="button" class="line" data-act="wipe-ask">Delete everything on this device</button>'}</div></section>`}
  </form></main>`;
}

/* ---------- eat now ---------- */
function ideaTip(i, p) {
  if (p.extras.includes('shift') && S.shift === 'night' && i.tags.includes('night')) return 'Small and easy to eat on a short night break.';
  if (p.extras.includes('family') && i.family) return i.family;
  if (p.extras.includes('swap') && i.swap) return i.swap;
  if (p.extras.includes('compact')) return i.tags.includes('compact') ? 'Small portion, plenty of protein.' : 'Eat the protein first. Save the rest for later if you fill up quickly.';
  return '';
}
function ideaCard(i, p) {
  const t = L.totals(i, INGREDIENTS), shops = Array.isArray(i.shops) ? i.shops : (i.shops || {})[S.profile.country], tip = ideaTip(i, p), place = ui.place;
  return `<article class="idea"><h3>${i.name}</h3>
  <p class="meta">${numbers() ? `<b>${t.protein} g</b> protein` : ''}${L.showKcal(S.profile, p) ? `, about ${t.kcal} calories` : ''}${numbers() ? ', ' : ''}${i.min} min${i.at.includes(place) ? '' : `. Best ${i.at.includes('home') ? 'at home' : i.at.includes('shop') ? 'from a shop' : 'at work'}`}</p>
  <ul>${i.items.map(([id, , q]) => `<li><span>${INGREDIENTS[id].label}</span><span>${q}</span></li>`).join('')}</ul>
  <p>${i.how}</p>${shops && (place === 'shop' || !i.at.includes('home')) ? `<p class="soft">Try ${shops.join(', ')}.</p>` : ''}${tip ? `<p class="tip">${tip}</p>` : ''}
  <div class="row"><button class="main" data-act="eat" data-v="${i.id}">I'm having this</button>${i.at.includes('home') ? `<button class="line" data-act="shop" data-v="${i.id}">Add to list</button>` : ''}</div></article>`;
}
function eat() {
  const p = persona(); ui.place ??= p.place; ui.minutes ??= p.minutes;
  const recent = [...S.logs].sort((a, b) => b.t - a.t).map(l => l.idea).filter(Boolean).slice(0, 4);
  const r = L.suggest({ ideas: IDEAS, ING: INGREDIENTS, profile: S.profile, persona: p, place: ui.place, minutes: ui.minutes, shift: p.extras.includes('shift') ? S.shift : null, recent, skip: ui.skip });
  const night = p.extras.includes('shift') && S.shift === 'night';
  return top(p.eatTitle, proteinLine(), share()) + `<div class="boost"><div class="wrap"><p>${L.boost(p, Date.now(), L.startHour(S.profile))}</p></div></div>
  <main class="wrap sect stackv">
  <div class="row" style="gap:12px 28px">${p.extras.includes('shift') ? seg('shift', [['day', 'Day shift'], ['night', 'Night shift'], ['off', 'Day off']], S.shift, 'Today I am on') : ''}${seg('place', PLACES, ui.place, 'Where are you?')}${seg('minutes', [[5, '5 min'], [15, '15 min'], [30, '30 min']], ui.minutes, 'How long have you got?')}</div>
  ${r.relaxed ? '<p class="note">Not enough ideas fit that place and time with your food choices, so some take longer or suit another place. Your diet and allergy settings always apply.</p>' : ''}
  <div class="ideas">${r.picks.map(i => ideaCard(i, p)).join('') || '<p class="note">Nothing here fits everything you leave out. You can change that in My settings.</p>'}</div>
  ${r.more ? '<div class="row"><button class="line" data-act="more">Show me others</button></div>' : ''}
  ${night ? '<section class="note"><h3>On nights</h3><p>Have your main meal before you start and something small in the middle. Try to stop caffeine about six hours before you plan to sleep.</p></section>' : ''}
  ${p.extras.includes('reset') ? resetBox() : ''}${shoppingList(p)}
  <p class="soft small">Allergies: ingredients vary by brand and canteen, so check the label or ask.</p></main>` + tabs('eat');
}
function resetBox() {
  return ui.reset ? `<section class="note stackv" id="resetbox"><h2>That is done. Here is what to do now.</h2><ol style="padding-left:1.3em;display:grid;gap:6px"><li>Have a glass of water and leave it there for now.</li><li>Eat your next meal as normal. Do not skip it or make it smaller to pay this back.</li><li>Leave the scales alone for a few days. A jump is mostly water and salt.</li></ol><p>Everything you logged this week still counts. If eating often feels out of control, your doctor can help, and it is a good thing to ask about.</p><div class="row"><button class="main" data-act="reset-done">Carry on</button></div></section>`
    : `<section class="row note"><p style="flex:1 1 220px">Had a meal that went off plan?</p><button class="line" data-act="reset">Reset with me</button></section>`;
}
function shoppingList(p) {
  if (!S.list.length) return p.extras.includes('list') ? '<section class="note"><h3>Shopping list</h3><p>Press "Add to list" on the meals you like and everything is grouped by aisle here.</p></section>' : '';
  const g = listByAisle();
  return `<section class="stackv"><h2>Shopping list</h2><div class="cols">${Object.entries(g).map(([a, xs]) => `<div><h3 style="margin-top:8px">${a}</h3>${xs.map(x => `<label class="check"><input type="checkbox" data-act="tick" data-v="${x.id}" ${x.got ? 'checked' : ''}><span>${INGREDIENTS[x.id].label}<br><span class="soft small">${esc(x.q.join(' + '))}</span></span></label>`).join('')}</div>`).join('')}</div>
  <p class="soft small">Amounts are for one person. Multiply for your family.</p><div class="row"><button class="line" data-act="copy">Copy list</button><button class="link" data-act="clear">Clear list</button></div></section>`;
}
const listByAisle = () => S.list.reduce((g, x) => { (g[INGREDIENTS[x.id].aisle] ??= []).push(x); return g; }, {});

/* ---------- log ---------- */
const SIZES = { small: ['Small', 300], medium: ['Medium', 500], large: ['Large', 800] }, PROT = { low: ['Not much', 8], some: ['Some', 18], good: ['Plenty', 30] };
let form = { name: '', size: 'medium', prot: 'some' };
const mealText = l => numbers() ? `${l.rough ? 'roughly ' : ''}${l.protein} g protein${L.showKcal(S.profile, persona()) ? `, ${l.kcal} calories` : ''}` : '';
function habitsBox() {
  const done = S.habits[today()] || [];
  return `<section><h2 style="margin-bottom:6px">Today I…</h2>${HABITS.map(([k, t]) => `<label class="check"><input type="checkbox" id="habit-${k}" data-act="habit" data-v="${k}" ${done.includes(k) ? 'checked' : ''}>${t}</label>`).join('')}<p class="soft small">None of these is required. One tick is a day that counts.</p></section>`;
}
function log() {
  const p = persona(), w = L.week(S, Date.now()), logs = [...w.today.logs].sort((a, b) => a.t - b.t), seen = new Set();
  const repeat = [...S.logs].sort((a, b) => b.t - a.t).filter(l => !seen.has(l.name) && seen.add(l.name)).slice(0, 5);
  const meals = `<section class="stackv">${repeat.length ? `<h2>Have it again</h2><div class="seg">${repeat.map(l => `<button data-act="again" data-v="${l.id}">${esc(l.name)}</button>`).join('')}</div>` : ''}
   <h2>Something else</h2><form id="meal" class="stackv"><label class="f"><span>What was it?</span><input id="mealname" maxlength="80" value="${esc(form.name)}" placeholder="For example, chicken sandwich" autocomplete="off"></label>
   ${numbers() ? `<div class="stackv" style="gap:6px"><span>How big?</span>${seg('size', Object.entries(SIZES).map(([k, v]) => [k, v[0]]), form.size, 'How big was it?')}</div><div class="stackv" style="gap:6px"><span>How much protein?</span>${seg('prot', Object.entries(PROT).map(([k, v]) => [k, v[0]]), form.prot, 'How much protein?')}</div>` : ''}
   <div class="row"><button class="main" type="submit">Add it</button></div>${numbers() ? '<p class="soft small">This saves a rough estimate, which is close enough for a weekly view.</p>' : ''}</form></section>`;
  const list = `<section class="stackv"><h2>Today so far</h2>${logs.length ? `<ul class="list">${logs.map((l, n) => `<li><span><b>${esc(l.name)}</b><br><span class="soft">${p.id === 'shift' ? `Meal ${n + 1}` : new Date(l.t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}${numbers() ? ', ' + mealText(l) : ''}</span></span><button class="link" data-act="del" data-v="${l.id}" aria-label="Remove ${esc(l.name)}">Remove</button></li>`).join('')}</ul>` : '<p class="soft">Nothing yet. Tap "I\'m having this" on a meal idea and it appears here.</p>'}${ui.removed ? '<div class="row"><button class="line" data-act="undo">Undo remove</button></div>' : ''}</section>`;
  const parts = p.track === 'habits' ? habitsBox() + meals + list : meals + list + habitsBox();
  return top(p.track === 'habits' ? 'A tick is enough' : 'What did you have?', proteinLine(), share()) + `<main class="wrap sect"><div class="two">${parts}</div></main>` + tabs('log');
}

/* ---------- week ---------- */
function chart(readings, unit) {
  const r = L.trend(readings); if (r.length < 2) return '<p class="soft">Add one more reading on another day to see your line.</p>';
  const W = 340, H = 150, x0 = new Date(r[0].d), x1 = new Date(r.at(-1).d), vs = r.flatMap(q => [q.v, q.t]), lo = Math.min(...vs) - .5, hi = Math.max(...vs) + .5;
  const X = d => 12 + (new Date(d) - x0) / (x1 - x0) * (W - 24), Y = v => 14 + (hi - v) / (hi - lo) * (H - 28);
  return `<svg viewBox="0 0 ${W} ${H}" style="width:100%;max-width:520px" role="img" aria-label="Smoothed line from ${r[0].t} to ${r.at(-1).t} ${unit}">${r.map(q => `<circle cx="${X(q.d)}" cy="${Y(q.v)}" r="3.5" fill="var(--line)"/>`).join('')}<polyline points="${r.map(q => X(q.d) + ',' + Y(q.t)).join(' ')}" fill="none" stroke="var(--act)" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>
  <p><b>${r.at(-1).t} ${unit}</b> on your smoothed line, from ${r[0].t} ${unit}. The pale dots are single readings.</p>`;
}
const measure = (k, title, unit, label) => `<section class="stackv"><h2>${title}</h2>${S[k].length ? chart(S[k], unit) : ''}<form data-measure="${k}" class="row"><label class="f" style="flex:1 1 150px"><span>${label}</span><input id="${k}-in" inputmode="decimal" autocomplete="off"></label><button class="main" type="submit" style="align-self:end">Save</button></form></section>`;
function week() {
  const p = persona(), w = L.week(S, Date.now()), g = L.proteinGoal(S.profile, p), kc = L.showKcal(S.profile, p), tgt = S.profile.kcalTarget;
  const strength = w.days.filter(d => d.habits.includes('strength')).length, walks = w.days.filter(d => d.habits.includes('walk')).length;
  const line = w.active === 0 ? 'Your week starts with whatever you do next' : `You showed up on ${w.active} of 7 days`;
  return top(line, '<p>There is no streak to lose. Empty days are just empty days.</p>', share()) + `<main class="wrap sect stackv" style="gap:32px">
  <div class="days">${w.days.map(d => { const on = d.logs.length || d.habits.length, dt = new Date(d.key + 'T12:00'); return `<div class="${on ? 'on' : ''}"><i></i><span class="small">${dt.toLocaleDateString([], { weekday: 'short' })}</span><span style="position:absolute;clip-path:inset(50%)">${on ? 'logged' : 'nothing logged'}</span></div>`; }).join('')}</div>
  <div class="two">${numbers() ? `<section class="stackv" style="gap:8px"><h2>Your average</h2>${w.counted ? `<p><span class="big">${w.avgProtein} g</span> protein a day${g ? `, aiming for about ${g} g` : ''}</p>${kc ? `<p><span class="big">${w.avgKcal}</span> calories a day${tgt ? `, against your target of ${tgt}` : ''}</p>` : ''}<p class="soft">From the ${w.counted} finished ${w.counted === 1 ? 'day' : 'days'} with meals logged.${kc ? ' One big dinner is spread across the week, so there is nothing to make up for.' : ''}</p>` : '<p class="soft">This fills in once you have finished a day with meals logged.</p>'}</section>` : ''}
  ${p.extras.includes('move') ? `<section class="stackv" style="gap:8px"><h2>Strength and walking</h2><p><span class="big">${strength}</span> strength ${strength === 1 ? 'day' : 'days'} and <span class="big">${walks}</span> walking ${walks === 1 ? 'day' : 'days'} this week</p><p class="soft">Two strength days a week is a good aim. Try standing up from a chair 8 to 10 times, or pressing against a wall. Stop if anything hurts.</p><div class="row"><button class="line" data-act="did" data-v="strength">Did strength today</button><button class="line" data-act="did" data-v="walk">Walked today</button></div></section>` : ''}
  ${p.extras.includes('hunger') ? `<section class="stackv"><h2>How loud is hunger today?</h2>${seg('hunger', [['quiet', 'Quiet'], ['normal', 'Normal'], ['loud', 'Loud']], S.hunger[today()], 'Hunger today')}<p class="soft">${{ quiet: 'Small meals are fine, but try not to skip them. Protein first, and keep sipping fluids.', normal: 'Steady. Carry on with regular meals.', loud: 'This is common when a dose goes down. Eat a full meal with protein and vegetables. If it lasts or worries you, tell your prescriber.' }[S.hunger[today()]] || 'A quick note each day helps you and your prescriber spot a pattern.'}</p>${Object.keys(S.hunger).length > 1 ? `<p>Last entries: ${Object.entries(S.hunger).sort().slice(-7).map(e => e[1]).join(', ')}</p>` : ''}</section>` : ''}
  ${resetBox()}
  ${numbers() ? measure('weights', 'Weight', 'kg', 'Today, in kg') : ''}${numbers() && p.extras.includes('waist') ? measure('waist', 'Waist', 'cm', 'Today, in cm') : ''}</div></main>` + tabs('week');
}

/* ---------- wiring ---------- */
function render(keep) {
  document.documentElement.classList.toggle('large', !!(S.profile && persona().large));
  const v = location.hash.slice(1), id = document.activeElement?.id, y = scrollY;
  $('#app').innerHTML = !S.profile ? setup(true) : v === 'you' ? setup(false) : v === 'log' ? log() : v === 'week' ? week() : eat();
  if (keep) { scrollTo(0, y); if (id) document.getElementById(id)?.focus({ preventScroll: true }); } else scrollTo(0, 0);
}
const refocus = (act, v) => document.querySelector(`[data-act="${act}"][data-v="${CSS.escape(v)}"]`)?.focus({ preventScroll: true });
const add = e => { S.logs.push({ id: 'm' + Date.now() + Math.random().toString(36).slice(2, 6), t: Date.now(), ...e }); ui.removed = null; save(); };
const setHabit = (k, on) => { const d = new Set(S.habits[today()] || []); on ? d.add(k) : d.delete(k); S.habits[today()] = [...d]; save(); };
const go = v => { ui.err = ''; ui.wipe = false; ui.reset = false; if (location.hash === '#' + v) render(); else location.hash = v; };

const acts = {
  go: v => { if (v === 'you') S.draft = structuredClone(S.profile); go(v); },
  place: v => { ui.place = v; ui.skip = 0; }, minutes: v => { ui.minutes = Number(v); ui.skip = 0; },
  shift: v => { S.shift = v; ui.skip = 0; save(); }, more: () => { ui.skip += 3; },
  eat: v => { const i = ideaById(v); add({ name: i.name, idea: i.id, ...L.totals(i, INGREDIENTS) }); ui.skip = 0; toast('Logged. Enjoy it.'); },
  shop: v => { const i = ideaById(v); for (const [id, , q] of i.items) { const x = S.list.find(y => y.id === id); if (x) { x.q.push(q); x.got = false; } else S.list.push({ id, q: [q], got: false }); } save(); toast('Added to your shopping list below.'); },
  tick: (v, el) => { S.list.find(x => x.id === v).got = el.checked; save(); return 'still'; },
  clear: () => { S.list = []; save(); },
  copy: () => { const t = Object.entries(listByAisle()).map(([a, xs]) => a + '\n' + xs.map(x => `- ${INGREDIENTS[x.id].label}: ${x.q.join(' + ')}`).join('\n')).join('\n\n');
    (navigator.clipboard?.writeText(t) ?? Promise.reject()).then(() => toast('List copied.'), () => toast('This browser would not copy it. Select the list and copy it by hand.')); return 'still'; },
  reset: () => { ui.reset = true; S.resetAt = Date.now(); save(); }, 'reset-done': () => { ui.reset = false; },
  size: v => { form.size = v; }, prot: v => { form.prot = v; },
  again: v => { const { name, idea, protein, kcal, rough } = S.logs.find(l => l.id === v); add({ name, idea, protein, kcal, rough }); toast('Logged again.'); },
  del: v => { ui.removed = S.logs.find(l => l.id === v); S.logs = S.logs.filter(l => l.id !== v); save(); },
  undo: () => { S.logs.push(ui.removed); ui.removed = null; save(); },
  habit: (v, el) => { setHabit(v, el.checked); return 'still'; }, did: v => { setHabit(v, true); toast('Nice. Saved for today.'); },
  hunger: v => { S.hunger[today()] = v; save(); },
  'wipe-ask': () => { ui.wipe = true; }, 'wipe-no': () => { ui.wipe = false; },
  wipe: () => { S = blank(); form = { name: '', size: 'medium', prot: 'some' }; ui = { skip: 0, place: null, minutes: null, err: '' }; try { localStorage.removeItem(KEY); } catch {} toast('Everything on this device was deleted.'); go('eat'); return 'still'; },
};
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b || (b.tagName === 'INPUT' && e.type !== 'click')) return;
  const { act, v } = b.dataset, r = acts[act](v, b);
  if (r !== 'still' && act !== 'go') { render(true); refocus(act, v || ''); if (act === 'reset') $('#resetbox')?.scrollIntoView({ block: 'nearest' }); }
});
document.addEventListener('input', e => {
  if (e.target.id === 'mealname') form.name = e.target.value;
  if (['proteinGoal', 'kcalTarget'].includes(e.target.id)) { S.draft[e.target.name] = e.target.value; save(); }
});
document.addEventListener('change', e => {
  const t = e.target; if (!t.closest('#setup') || !t.name || ['proteinGoal', 'kcalTarget'].includes(t.name)) return;
  if (t.type === 'checkbox') { const s = new Set(S.draft[t.name] || []); t.checked ? s.add(t.value) : s.delete(t.value); S.draft[t.name] = [...s]; } else S.draft[t.name] = t.value;
  ui.err = ''; save(); render(true);
});
document.addEventListener('submit', e => {
  e.preventDefault(); const f = e.target;
  if (f.id === 'meal') {
    const name = form.name.trim(); if (!name) { toast('Type what you had first.'); return $('#mealname').focus(); }
    add({ name, rough: true, protein: PROT[form.prot][1], kcal: SIZES[form.size][1] }); form.name = ''; toast('Added.'); return render(true);
  }
  if (f.dataset.measure) {
    const k = f.dataset.measure, v = Number(f.querySelector('input').value.replace(',', '.')), [lo, hi] = k === 'weights' ? [30, 350] : [40, 250];
    if (!(v >= lo && v <= hi)) return toast(`Enter a number between ${lo} and ${hi}.`);
    S[k] = [...S[k].filter(r => r.d !== today()), { d: today(), v }]; save(); toast('Saved.'); return render(true);
  }
  if (f.id === 'setup') {
    const d = S.draft, p = PERSONAS.find(x => x.id === d.persona), miss = !d.persona ? 'Pick the description that sounds most like you.' : !d.country ? 'Choose where you shop.' : !d.diet ? 'Choose what you eat.' : '';
    const k = p?.showKcal ? L.checkTarget(d.kcalTarget) : { ok: true, value: null }, g = d.proteinGoal ? Number(d.proteinGoal) : null;
    ui.err = miss || (k.ok ? '' : k.msg) || (g !== null && !(g >= 30 && g <= 250) ? 'Enter a protein goal between 30 and 250 g, or leave it empty.' : '');
    if (ui.err) return render(true);
    const changed = S.profile?.persona !== d.persona;
    S.profile = { ...structuredClone(d), kcalTarget: k.value, proteinGoal: g }; if (changed) { ui.place = ui.minutes = null; } ui.skip = 0;
    save(); toast(k.msg || 'Saved.'); go('eat');
  }
});
addEventListener('hashchange', () => { if (S.profile && location.hash === '#you') S.draft = structuredClone(S.profile); ui.reset = false; render(); });
if (S.profile && location.hash === '#you') S.draft = structuredClone(S.profile);
render();
}
