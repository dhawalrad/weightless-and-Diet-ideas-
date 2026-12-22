// Screens. All data stays in this browser (localStorage); nothing is sent anywhere.
{
const L = window.Logic, KEY = 'weightless-v1';
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const blank = () => ({ profile: null, draft: { health: [], avoid: [] }, logs: [], habits: {}, weights: [], waist: [], hunger: {}, list: [], shift: 'day', resets: [], lowAsked: 0 });
let S = blank(), canSave = true;
try { S = Object.assign(blank(), JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { canSave = false; }
// Profiles saved before the health questions were split need to answer them again. Food logs are kept.
let askAgain = false;
if (S.profile && !S.profile.checked) { S.draft = { ...S.profile, health: S.profile.health.filter(h => h !== 'condition') }; S.profile = null; askAgain = true; }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { canSave = false; } };
let ui = { skip: 0, place: null, minutes: null, wipe: false, reset: false, err: '', removed: null };

const persona = () => PERSONAS.find(p => p.id === S.profile.persona);
const mode = () => L.mode(S.profile.health);
const numbers = () => mode() !== 'ideas';
const today = () => L.dayKey(Date.now(), L.startHour(S.profile));
const mealById = id => { const i = IDEAS.find(x => x.id === id); return i ? L.fill(i, S.profile, INGREDIENTS, SIDES) : { ...SNACKS.find(x => x.id === id), side: [] }; };
const latestKg = () => [...S.weights].sort((a, b) => a.d < b.d ? -1 : 1).at(-1)?.v ?? null;
const weightStatus = () => L.weightStatus({ height: Number(S.profile.height), kg: latestKg(), lower: (S.profile.lower || []).length > 0 });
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

const top = (title, body, share, back) => `<header class="top"><div class="wrap"><div class="bar"><span class="brand">Weightless</span>${S.profile ? (back ? '<button data-act="go" data-v="eat">Done</button>' : '<span class="row" style="gap:0"><button data-act="go" data-v="help">Get help</button><button data-act="go" data-v="you">My settings</button></span>') : back ? '<button data-act="go" data-v="start">Back</button>' : '<button data-act="go" data-v="help">Get help</button>'}</div>
  <div class="hero"><div><h1>${title}</h1>${body}</div>${plate(share)}</div></div></header>`;
const tabs = cur => `<nav class="tabs" aria-label="Screens"><div class="wrap">${[['eat', 'Eat now'], ['log', 'Log'], ['week', 'My week']].map(([k, t]) => `<a href="#${k}" ${k === cur ? 'aria-current="page"' : ''}>${t}</a>`).join('')}</div></nav>`;
const proteinLine = () => {
  if (!numbers()) return '';
  const g = L.proteinGoal(S.profile, persona()), p = L.week(S, Date.now()).today.protein;
  return `<p class="count"><b>${p} g</b> ${g ? `of about ${g} g protein today` : 'protein today'}</p>`;
};
const share = () => { const g = L.proteinGoal(S.profile, persona()); return g ? L.week(S, Date.now()).today.protein / g : 0; };

/* ---------- set up and settings ---------- */
const HEALTH = [['under18', 'I am under 18'], ['pregnant', 'I am pregnant or breastfeeding'], ['ed', 'I have, or have had, an eating disorder'],
  ['kidney', 'I have kidney disease'], ['hypo', 'I take insulin, or tablets that can cause low blood sugar, such as gliclazide'], ['sglt2', 'I take tablets ending in "gliflozin", such as dapagliflozin'],
  ['diabetes', 'I have diabetes, but take neither of those'], ['glp1', 'I use weight loss medication'], ['condition', 'I have another long-term condition, take other regular medicine, or follow a special diet'], ['none', 'None of these']];
function healthNotes(d) {
  const h = d.health || [], m = L.mode(h), out = [];
  if (h.includes('under18')) return ['Weightless is for adults. If you are worried about food or weight, talk to a parent, your school nurse or your doctor.'];
  if (h.includes('kidney')) return ['Weightless is not right for you yet. Nearly all its meals are high in protein, which can put extra strain on your kidneys. Ask your kidney team or doctor for a dietitian who can plan meals with you.'];
  if (m === 'ideas') out.push('You will get meal ideas and gentle habits, with no calories, protein goals or weight. Please talk to your doctor or midwife before trying to lose weight.');
  if (h.includes('hypo')) out.push('Eating less, or less carbohydrate, can make your blood sugar drop too low. Speak to your diabetes team before you change how you eat, and never skip a meal to lose weight.');
  if (h.includes('sglt2')) out.push('Do not cut down on carbohydrates without speaking to your doctor or diabetes team. With these tablets it can cause ketoacidosis, which is an emergency.');
  if (m === 'ownGoal') out.push('Please check with your doctor before changing how you eat. The app will not set you a protein goal, but you can enter one you have agreed with them.');
  if (h.includes('glp1') || d.persona === 'maintain') out.push('Only change or stop your medicine with your prescriber. Get urgent help for severe stomach pain that does not go away. Contact a pharmacist or doctor if you keep being sick or cannot keep fluids down.');
  return out;
}
const WEIGHT_NOTES = {
  under: 'Your weight is low for your height, so the app will not track weight or hold a calorie target. Please talk to your doctor, especially if you have lost weight without trying.',
  healthy: 'Your weight is already in the healthy range for your height, so the app will not hold a calorie target. It can help you eat well and stay steady.',
};
function setup(first) {
  const d = S.draft, radio = (name, opts) => opts.map(([v, t]) => `<label class="check"><input type="radio" id="${name}-${v}" name="${name}" value="${v}" ${d[name] === v ? 'checked' : ''}>${t}</label>`).join('');
  const boxes = (name, opts) => opts.map(([v, t]) => `<label class="check"><input type="checkbox" id="${name}-${v}" name="${name}" value="${v}" ${(d[name] || []).includes(v) ? 'checked' : ''}>${t}</label>`).join('');
  const p = PERSONAS.find(x => x.id === d.persona), m = L.mode(d.health);
  return top(first ? 'Which of these sounds like you?' : 'My settings', `<p>${first ? askAgain ? 'We have added some health questions to keep you safe. Please check your answers. Your food log is still here.' : 'Pick the closest one. It changes the meals, the reminders and how much you log. You can switch at any time.' : 'Change anything here. Your food log stays as it is.'}</p>`, 0, !first) + `
  <main><form id="setup" class="wrap sect stackv" style="gap:32px" novalidate>
  <fieldset><legend>${first ? 'Your days' : 'Which sounds like you?'}</legend><div class="people">${PERSONAS.map(x => `<label class="person"><input type="radio" id="persona-${x.id}" name="persona" value="${x.id}" ${d.persona === x.id ? 'checked' : ''}><b>${x.pick}</b><span class="soft">${x.detail}</span></label>`).join('')}</div>
  ${p ? `<p class="note" style="margin-top:12px"><b>What changes for you:</b> ${p.changes}</p>` : ''}</fieldset>
  <div class="two"><fieldset><legend>Where do you shop?</legend>${radio('country', [['uk', 'United Kingdom'], ['in', 'India']])}</fieldset>
  <fieldset><legend>What do you eat?</legend>${radio('diet', L.DIETS)}</fieldset></div>
  <fieldset><legend>Anything to leave out?</legend><div class="cols">${boxes('avoid', L.AVOIDS)}</div><p class="soft small">Ideas containing these are hidden. If you have an allergy, still check every label and ask before you eat out.</p></fieldset>
  <fieldset><legend>Do any of these apply to you?</legend>${boxes('health', HEALTH)}
  ${healthNotes(d).map(t => `<p class="note" style="margin-top:10px">${t}</p>`).join('')}${m === 'stop' || m === 'ideas' ? '<div class="row" style="margin-top:10px"><button type="button" class="line" data-act="go" data-v="help">See who can help</button></div>' : ''}</fieldset>
  ${d.persona === 'shift' ? `<label class="f" style="max-width:320px"><span>When does your day usually start?</span><select id="dayStart" name="dayStart">${Array.from({ length: 24 }, (_, h) => `<option value="${h}" ${h === Number(d.dayStart ?? 4) ? 'selected' : ''}>${String(h).padStart(2, '0')}:00</option>`).join('')}</select><span class="soft small">Meals before this time count towards the day before. Change it when your rota changes.</span></label>` : ''}
  ${['full', 'ownGoal'].includes(m) ? `<fieldset><legend>Height and weight, if you want to track weight</legend><div class="fields" style="max-width:560px"><label class="f"><span>Height, in cm</span><input id="height" name="height" inputmode="decimal" value="${esc(d.height)}" placeholder="Leave empty"></label><label class="f"><span>Weight today, in kg</span><input id="kg" name="kg" inputmode="decimal" value="${esc(d.kg)}" placeholder="${latestKg() ? `Last saved: ${latestKg()}` : 'Leave empty'}"></label></div>
  ${boxes('lower', [['yes', 'My family background is South Asian, Chinese, other Asian, Middle Eastern, Black African or African-Caribbean']])}
  <p class="soft small">This only checks that losing weight is safe for you. Weight affects health sooner for people with these backgrounds, so the healthy range is lower.</p></fieldset>` : ''}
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
  // These tips swap out bread, rice or potato, which is not safe advice with some diabetes medicines.
  if (L.keepCarbs(S.profile.health) && (p.extras.includes('family') || p.extras.includes('swap'))) return '';
  if (p.extras.includes('shift') && S.shift === 'night' && i.tags.includes('night')) return 'Small and easy to eat on a short night break.';
  if (p.extras.includes('family') && i.family) return i.family;
  if (p.extras.includes('swap') && i.swap) return i.swap;
  if (p.extras.includes('compact')) return i.side.length ? 'Eat the main part first. If you fill up, have the rest an hour or two later, but do have it.' : 'Eat the protein first. Save the rest for later if you fill up quickly.';
  return '';
}
const itemList = items => `<ul>${items.map(([id, , q]) => `<li><span>${INGREDIENTS[id].label}</span><span>${q}</span></li>`).join('')}</ul>`;
function ideaCard(base, p) {
  const i = mealById(base.id);
  const t = L.totals(i, INGREDIENTS), shops = Array.isArray(i.shops) ? i.shops : (i.shops || {})[S.profile.country], tip = ideaTip(i, p), place = ui.place;
  return `<article class="idea"><h3>${i.name}</h3>
  <p class="meta">${numbers() ? `<b>${t.protein} g</b> protein` : ''}${L.showKcal(S.profile, p) ? `, about ${t.kcal} calories` : ''}${numbers() ? ', ' : ''}${i.min} min${i.at.includes(place) ? '' : `. Best ${i.at.includes('home') ? 'at home' : i.at.includes('shop') ? 'from a shop' : 'at work'}`}</p>
  ${itemList(i.items.slice(0, i.items.length - i.side.length))}
  <p>${i.how}</p>${i.side.length ? `<div><h4>To make it a full meal, add</h4>${itemList(i.side)}</div>` : ''}${shops && (place === 'shop' || !i.at.includes('home')) ? `<p class="soft">Try ${shops.join(', ')}.</p>` : ''}${tip ? `<p class="tip">${tip}</p>` : ''}
  <div class="row"><button class="main" data-act="eat" data-v="${i.id}">I'm having this</button>${i.side.length ? `<button class="line" data-act="eat-part" data-v="${i.id}">Without the extra</button>` : ''}${i.at.includes('home') ? `<button class="line" data-act="shop" data-v="${i.id}">Add to list</button>` : ''}</div></article>`;
}
function eat() {
  const p = persona(); ui.place ??= p.place; ui.minutes ??= p.minutes;
  const recent = [...S.logs].sort((a, b) => b.t - a.t).map(l => l.idea).filter(Boolean).slice(0, 4);
  const r = L.suggest({ ideas: IDEAS, ING: INGREDIENTS, profile: S.profile, persona: p, place: ui.place, minutes: ui.minutes, shift: p.extras.includes('shift') ? S.shift : null, recent, skip: ui.skip });
  const night = p.extras.includes('shift') && S.shift === 'night';
  return top(p.eatTitle, proteinLine(), share()) + `<div class="boost"><div class="wrap"><p>${L.boost(p, Date.now(), L.startHour(S.profile))}</p></div></div>
  <main class="wrap sect stackv">${lowBox()}${L.keepCarbs(S.profile.health) ? '<p class="note">With your diabetes medicine, keep some bread, rice, potato or fruit in every meal, and do not skip meals. Check changes with your diabetes team. <a href="#help">Signs to watch for</a></p>' : ''}
  <div class="row" style="gap:12px 28px">${p.extras.includes('shift') ? seg('shift', [['day', 'Day shift'], ['night', 'Night shift'], ['off', 'Day off']], S.shift, 'Today I am on') : ''}${seg('place', PLACES, ui.place, 'Where are you?')}${seg('minutes', [[5, '5 min'], [15, '15 min'], [30, '30 min']], ui.minutes, 'How long have you got?')}</div>
  ${r.relaxed ? '<p class="note">Not enough ideas fit that place and time with your food choices, so some take longer or suit another place. Your diet and allergy settings always apply.</p>' : ''}
  <div class="ideas">${r.picks.map(i => ideaCard(i, p)).join('') || '<p class="note">Nothing here fits everything you leave out. You can change that in My settings.</p>'}</div>
  ${r.more ? '<div class="row"><button class="line" data-act="more">Show me others</button></div>' : ''}
  ${snackBox(p)}
  ${night ? '<section class="note"><h3>On nights</h3><p>Have your main meal before you start and something small in the middle. Try to stop caffeine about six hours before you plan to sleep.</p></section>' : ''}
  ${p.extras.includes('reset') ? resetBox() : ''}${shoppingList(p)}
  <p class="soft small">Allergies: ingredients vary by brand and canteen, so check the label or ask.${['celery', 'mustard'].some(a => (S.profile.avoid || []).includes(a)) ? ' When you cook at home, check your stock cubes and spice mixes for celery and mustard.' : ''}</p></main>` + tabs('eat');
}
function snackBox(p) {
  const list = L.snacks(S.profile, INGREDIENTS, SNACKS, ui.snack || 0);
  return `<section class="stackv"><div><h2>Snacks</h2><p class="soft">${mode() === 'ideas' ? 'Have one whenever you are hungry. If you are pregnant, breastfeeding or recovering, regular snacks can help.' : 'Three full meals are the least to aim for. Most men, and anyone who is active or on their feet all day, should add one or two snacks. So should you if you are hungry.'}</p></div>
  <div class="ideas">${list.map(i => { const t = L.totals(i, INGREDIENTS); return `<article class="idea"><h3>${i.name}</h3>${numbers() ? `<p class="meta"><b>${t.protein} g</b> protein${L.showKcal(S.profile, p) ? `, about ${t.kcal} calories` : ''}</p>` : ''}${itemList(i.items)}<div class="row"><button class="line" data-act="eat" data-v="${i.id}">I'm having this</button></div></article>`; }).join('')}</div>
  <div class="row"><button class="line" data-act="snacks">Show other snacks</button></div></section>`;
}
function lowBox() {
  if (ui.low) return `<section class="note stackv" id="lowbox"><h2>Let's get you eating enough</h2><p>Eating too little makes you tired and costs you muscle, and it is hard to keep up. Have your next meal soon, with everything on the card, and add a snack today.</p><p>If you have no appetite, are being sick, or feel afraid to eat more, please talk to your doctor or a pharmacist.</p><div class="row"><button class="main" data-act="low-done">Show me meals</button><button class="line" data-act="go" data-v="help">Get help</button></div></section>`;
  return L.eatingLittle(S, Date.now()) ? `<section class="note stackv" id="lowbox"><h2>Have you been eating enough?</h2><p>Your last few days look light. That may just be meals you did not log.</p><div class="row"><button class="line" data-act="low-no">I ate more than I logged</button><button class="main" data-act="low-yes">That is all I ate</button></div></section>` : '';
}
function resetBox() {
  return ui.reset ? `<section class="note stackv" id="resetbox"><h2>That is done. Here is what to do now.</h2><ol style="padding-left:1.3em;display:grid;gap:6px"><li>Have a glass of water and leave it there for now.</li><li>Eat your next meal as normal. Do not skip it or make it smaller to pay this back.</li><li>Leave the scales alone for a few days. A jump is mostly water and salt.</li></ol><p>Everything you logged this week still counts. If eating often feels out of control, your doctor can help, and it is a good thing to ask about.</p>${L.manyResets(S.resets, Date.now()) ? '<p><b>You have used this a few times this week.</b> If food is on your mind a lot, or you feel out of control when you eat, you deserve support. <a href="#help">See who can help</a></p>' : ''}<div class="row"><button class="main" data-act="reset-done">Carry on</button></div></section>`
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
function weightBox() {
  if (!S.profile.height) return '<section class="stackv"><h2>Weight</h2><p class="soft">Add your height in My settings first. It lets the app check that losing weight is safe for you.</p><div class="row"><button class="line" data-act="go" data-v="you">Add my height</button></div></section>';
  const st = weightStatus(), fast = L.fastLoss(S.weights);
  if (st === 'under') return `<section class="note stackv"><h2>Weight</h2><p>${WEIGHT_NOTES.under}</p><div class="row"><button class="line" data-act="go" data-v="help">Get help</button><button class="line" data-act="go" data-v="you">Correct my height or weight</button></div></section>`;
  return `<div class="stackv">${fast ? '<section class="note stackv"><h2>You are losing weight quickly</h2><p>It has been more than about 1 kg a week for three weeks or longer. Eat a little more, and talk to your doctor or pharmacist, especially if you are not trying to lose weight or feel unwell.</p><div class="row"><button class="line" data-act="go" data-v="help">Get help</button></div></section>' : ''}${measure('weights', 'Weight', 'kg', 'Today, in kg')}${st === 'healthy' ? `<p class="soft">${WEIGHT_NOTES.healthy}</p>` : ''}</div>`;
}
function week() {
  const p = persona(), w = L.week(S, Date.now()), g = L.proteinGoal(S.profile, p), kc = L.showKcal(S.profile, p), tgt = weightStatus() === 'over' && !L.fastLoss(S.weights) ? S.profile.kcalTarget : null;
  const strength = w.days.filter(d => d.habits.includes('strength')).length, walks = w.days.filter(d => d.habits.includes('walk')).length;
  const line = w.active === 0 ? 'Your week starts with whatever you do next' : `You showed up on ${w.active} of 7 days`;
  return top(line, '<p>There is no streak to lose. Empty days are just empty days.</p>', share()) + `<main class="wrap sect stackv" style="gap:32px">${lowBox()}
  <div class="days">${w.days.map(d => { const on = d.logs.length || d.habits.length, dt = new Date(d.key + 'T12:00'); return `<div class="${on ? 'on' : ''}"><i></i><span class="small">${dt.toLocaleDateString([], { weekday: 'short' })}</span><span style="position:absolute;clip-path:inset(50%)">${on ? 'logged' : 'nothing logged'}</span></div>`; }).join('')}</div>
  <div class="two">${numbers() ? `<section class="stackv" style="gap:8px"><h2>Your average</h2>${w.counted ? `<p><span class="big">${w.avgProtein} g</span> protein a day${g ? `, aiming for about ${g} g` : ''}</p>${kc ? `<p><span class="big">${w.avgKcal}</span> calories a day${tgt ? `, against your target of ${tgt}` : ''}</p>` : ''}<p class="soft">From the ${w.counted} finished ${w.counted === 1 ? 'day' : 'days'} with meals logged.${kc ? ' One big dinner is spread across the week, so there is nothing to make up for.' : ''}</p>` : '<p class="soft">This fills in once you have finished a day with meals logged.</p>'}</section>` : ''}
  ${p.extras.includes('move') ? `<section class="stackv" style="gap:8px"><h2>Strength and walking</h2><p><span class="big">${strength}</span> strength ${strength === 1 ? 'day' : 'days'} and <span class="big">${walks}</span> walking ${walks === 1 ? 'day' : 'days'} this week</p><p class="soft">Two strength days a week is a good aim. Try standing up from a chair 8 to 10 times, or pressing against a wall. Stop if anything hurts.</p><div class="row"><button class="line" data-act="did" data-v="strength">Did strength today</button><button class="line" data-act="did" data-v="walk">Walked today</button></div></section>` : ''}
  ${p.extras.includes('hunger') ? `<section class="stackv"><h2>How loud is hunger today?</h2>${seg('hunger', [['quiet', 'Quiet'], ['normal', 'Normal'], ['loud', 'Loud']], S.hunger[today()], 'Hunger today')}<p class="soft">${{ quiet: 'Small meals are fine, but try not to skip them. Protein first, and keep sipping fluids.', normal: 'Steady. Carry on with regular meals.', loud: 'This is common when a dose goes down. Eat a full meal with protein and vegetables. If it lasts or worries you, tell your prescriber.' }[S.hunger[today()]] || 'A quick note each day helps you and your prescriber spot a pattern.'}</p>${Object.keys(S.hunger).length > 1 ? `<p>Last entries: ${Object.entries(S.hunger).sort().slice(-7).map(e => e[1]).join(', ')}</p>` : ''}</section>` : ''}
  ${resetBox()}
  ${numbers() ? weightBox() : ''}${numbers() && p.extras.includes('waist') ? measure('waist', 'Waist', 'cm', 'Today, in cm') : ''}</div></main>` + tabs('week');
}

/* ---------- help ---------- */
const HELP = {
  uk: { urgent: 'Call 999 or go to A&E', soon: 'Call 111, or contact your GP or a pharmacist', people: [
    ['Beat, for eating disorders', '0808 801 0677', '08088010677', 'For you, or for someone you are worried about.'],
    ['Samaritans', '116 123', '116123', 'Free, day or night, if you are struggling to cope.'],
    ['NHS 111', '111', '111', 'When you need medical help today but it is not an emergency.']] },
  in: { urgent: 'Call 112 or go to the nearest hospital', soon: 'Contact your doctor or a pharmacist', people: [
    ['Tele MANAS, for mental health', '14416', '14416', 'Free government helpline, day or night, including worries about food and eating.'],
    ['Emergency services', '112', '112', 'For any emergency.']] },
};
function help() {
  const c = ui.helpAt || S.profile?.country || S.draft.country || 'uk', h = HELP[c];
  return top('Get help', '<p>You do not need to be sure that something is wrong before you ask.</p>', 0, true) + `<main class="wrap sect stackv" style="gap:28px">
  ${seg('help-at', [['uk', 'United Kingdom'], ['in', 'India']], c, 'Which country are you in?')}
  <section class="stackv"><h2>${h.urgent} if</h2><ul class="bul"><li>you have severe stomach pain that does not go away, or spreads to your back, especially if you use weight loss medication</li><li>someone with diabetes is very confused, cannot swallow safely or passes out. Do not give them food or drink</li><li>you take tablets ending in "gliflozin" and are being sick, have stomach pain, or are breathing fast</li><li>you suddenly lose some or all of your sight</li><li>your lips, face or throat swell, or it is hard to breathe</li><li>you might harm yourself</li></ul></section>
  <section class="stackv"><h2>${h.soon} if</h2><ul class="bul"><li>you keep being sick or cannot keep fluids down</li><li>you are losing weight without trying, or faster than about 1 kg a week</li><li>you often feel dizzy, faint or very weak</li><li>you think you may be pregnant and use weight loss medication</li><li>eating, or not eating, often feels out of your control</li></ul></section>
  <section class="stackv"><h2>Low blood sugar</h2><p>Shaking, sweating, sudden hunger, dizziness or confusion can be signs. If you have diabetes and can swallow safely, have something sugary now, such as a small glass of fruit juice, and check your blood sugar after 10 to 15 minutes. Then eat a snack or meal.</p></section>
  <section class="stackv"><h2>People to call</h2><ul class="list">${h.people.map(([n, t, tel, d]) => `<li><span><b>${n}</b><br><span class="soft">${d}</span></span><a class="tel" href="tel:${tel}">${t}</a></li>`).join('')}</ul></section>
  <p class="soft small">Weightless gives general food ideas. It cannot tell you what is wrong, and nobody is watching what you enter.</p></main>${S.profile ? tabs('') : ''}`;
}

/* ---------- wiring ---------- */
function render(keep) {
  document.documentElement.classList.toggle('large', !!(S.profile && persona().large));
  const v = location.hash.slice(1), id = document.activeElement?.id, y = scrollY;
  $('#app').innerHTML = v === 'help' ? help() : !S.profile ? setup(true) : v === 'you' ? setup(false) : v === 'log' ? log() : v === 'week' ? week() : eat();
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
  eat: v => { const i = mealById(v); add({ name: i.name, idea: i.id, ...L.totals(i, INGREDIENTS) }); ui.skip = 0; toast('Logged. Enjoy it.'); },
  'eat-part': v => { const i = IDEAS.find(x => x.id === v); add({ name: `${i.name} (without the extra)`, idea: i.id, ...L.totals(i, INGREDIENTS) }); ui.skip = 0; toast('Logged. Have a snack later so you eat enough.'); },
  snacks: () => { ui.snack = (ui.snack || 0) + 3; }, 'help-at': v => { ui.helpAt = v; },
  'low-no': () => { S.lowAsked = Date.now(); save(); toast('Thanks. We will not ask again this week.'); },
  'low-yes': () => { S.lowAsked = Date.now(); ui.low = true; save(); }, 'low-done': () => { ui.low = false; go('eat'); return 'still'; },
  shop: v => { const i = mealById(v); for (const [id, , q] of i.items) { const x = S.list.find(y => y.id === id); if (x) { x.q.push(q); x.got = false; } else S.list.push({ id, q: [q], got: false }); } save(); toast('Added to your shopping list below.'); },
  tick: (v, el) => { S.list.find(x => x.id === v).got = el.checked; save(); return 'still'; },
  clear: () => { S.list = []; save(); },
  copy: () => { const t = Object.entries(listByAisle()).map(([a, xs]) => a + '\n' + xs.map(x => `- ${INGREDIENTS[x.id].label}: ${x.q.join(' + ')}`).join('\n')).join('\n\n');
    (navigator.clipboard?.writeText(t) ?? Promise.reject()).then(() => toast('List copied.'), () => toast('This browser would not copy it. Select the list and copy it by hand.')); return 'still'; },
  reset: () => { ui.reset = true; S.resets = [...S.resets, Date.now()].slice(-20); save(); }, 'reset-done': () => { ui.reset = false; },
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
  if (r !== 'still' && act !== 'go') { render(true); refocus(act, v || ''); if (act === 'low-yes') $('#lowbox')?.scrollIntoView({ block: 'nearest' }); if (act === 'reset') $('#resetbox')?.scrollIntoView({ block: 'nearest' }); }
});
const TYPED = ['proteinGoal', 'kcalTarget', 'height', 'kg'];
document.addEventListener('input', e => {
  if (e.target.id === 'mealname') form.name = e.target.value;
  if (TYPED.includes(e.target.id)) { S.draft[e.target.name] = e.target.value; save(); }
});
document.addEventListener('change', e => {
  const t = e.target; if (!t.closest('#setup') || !t.name || TYPED.includes(t.name)) return;
  if (t.type === 'checkbox') { const s = new Set(S.draft[t.name] || []); t.checked ? s.add(t.value) : s.delete(t.value);
    // "None of these" and a health answer cannot both be true.
    if (t.name === 'health' && t.checked) { if (t.value === 'none') { s.clear(); s.add('none'); } else s.delete('none'); }
    S.draft[t.name] = [...s]; } else S.draft[t.name] = t.value;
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
    const d = S.draft, p = PERSONAS.find(x => x.id === d.persona), miss = !d.persona ? 'Pick the description that sounds most like you.' : !d.country ? 'Choose where you shop.' : !d.diet ? 'Choose what you eat.' : !(d.health || []).length ? 'Answer the health questions, or tick "None of these".' : '';
    if (!miss && L.mode(d.health) === 'stop') return;
    const track = ['full', 'ownGoal'].includes(L.mode(d.health)), num = x => Number(String(x ?? '').trim().replace(',', '.')) || null;
    const height = track ? num(d.height) : null, typed = track ? num(d.kg) : null, kg = typed ?? latestKg();
    const range = height && !(height >= 120 && height <= 230) ? 'Enter your height in cm, between 120 and 230, or leave it empty.' : typed && !(typed >= 30 && typed <= 350) ? 'Enter your weight in kg, between 30 and 350, or leave it empty.' : typed && !height ? 'Add your height too, so the app can check your weight safely.' : '';
    const st = height && kg ? L.weightStatus({ height, kg, lower: (d.lower || []).length > 0 }) : null;
    const wants = track && p?.showKcal && d.kcalTarget;
    const target = !wants || st === 'over' ? '' : st ? `${WEIGHT_NOTES[st]} Leave the calorie target empty to continue.` : 'Add your height and weight to use a calorie target, or leave the target empty.';
    const k = track && p?.showKcal ? L.checkTarget(d.kcalTarget) : { ok: true, value: null }, g = d.proteinGoal ? Number(d.proteinGoal) : null;
    ui.err = miss || range || target || (k.ok ? '' : k.msg) || (g !== null && !(g >= 30 && g <= 250) ? 'Enter a protein goal between 30 and 250 g, or leave it empty.' : '');
    if (ui.err) return render(true);
    const changed = S.profile?.persona !== d.persona;
    S.profile = { ...structuredClone(d), kcalTarget: k.value, proteinGoal: g, height, kg: '', checked: true }; askAgain = false;
    if (typed) S.weights = [...S.weights.filter(r => r.d !== today()), { d: today(), v: typed }]; if (changed) { ui.place = ui.minutes = null; } ui.skip = 0;
    S.draft = structuredClone(S.profile); save(); toast(k.msg || (typed && WEIGHT_NOTES[st]) || 'Saved.'); go('eat');
  }
});
addEventListener('hashchange', () => { if (S.profile && location.hash === '#you') S.draft = structuredClone(S.profile); ui.reset = false; render(); });
if (S.profile && location.hash === '#you') S.draft = structuredClone(S.profile);
render();
}
