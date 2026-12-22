const test = require('node:test'), assert = require('node:assert/strict');
const L = require('../js/logic.js');
const { INGREDIENTS: ING } = require('../data/ingredients.js');
const { IDEAS, SIDES, SNACKS } = require('../data/ideas.js');
const { PERSONAS, PLACES } = require('../data/personas.js');
const at = (y, m, d, h) => new Date(y, m - 1, d, h).getTime();
const TAGS = { nomeat: ['meat'], eggveg: ['meat', 'fish', 'shellfish'], veg: ['meat', 'fish', 'shellfish', 'egg'], vegan: ['meat', 'fish', 'shellfish', 'egg', 'milk'], any: [] };

test('every idea uses known ingredients, has a unique id and at least 19 g protein', () => {
  assert.equal(new Set(IDEAS.map(i => i.id)).size, IDEAS.length);
  for (const i of IDEAS) {
    for (const [id] of i.items) assert.ok(ING[id], `${i.id}: ${id}`);
    const t = L.totals(i, ING);
    assert.ok(t.protein >= 19 && t.kcal >= 180 && t.kcal <= 720, `${i.id} ${JSON.stringify(t)}`);
    if (i.at.includes('shop')) assert.ok(i.shops, `${i.id} needs shops`);
  }
});

test('all six personas get three safe ideas in both countries, every diet and place', () => {
  assert.equal(PERSONAS.length, 6);
  for (const persona of PERSONAS) for (const country of ['uk', 'in']) for (const [diet] of L.DIETS) for (const [place] of PLACES) for (const minutes of [5, 15, 30]) for (const shift of ['day', 'night']) {
    const r = L.suggest({ ideas: IDEAS, ING, profile: { country, diet, avoid: [] }, persona, place, minutes, shift });
    const label = [persona.id, country, diet, place, minutes].join(' ');
    assert.equal(r.picks.length, 3, label);
    assert.equal(new Set(r.picks).size, 3, label);
    for (const i of r.picks) {
      assert.ok(i.in.includes(country), label);
      assert.ok(!L.contains(i, ING).some(t => TAGS[diet].includes(t)), `${label} got ${i.id}`);
    }
  }
});

test('an allergen is never suggested, even when nothing else fits', () => {
  for (const country of ['uk', 'in']) for (const [diet] of L.DIETS) for (const [avoid] of L.AVOIDS) for (let skip = 0; skip < 30; skip += 3) {
    const r = L.suggest({ ideas: IDEAS, ING, profile: { country, diet, avoid: [avoid] }, persona: PERSONAS[0], place: 'shop', minutes: 5, skip });
    for (const i of r.picks) assert.ok(!L.contains(i, ING).includes(avoid));
  }
  const all = L.suggest({ ideas: IDEAS, ING, profile: { country: 'uk', diet: 'vegan', avoid: L.AVOIDS.map(a => a[0]) }, persona: PERSONAS[0], place: 'shop', minutes: 5 });
  for (const i of all.picks) assert.deepEqual(L.contains(i, ING), []);
});

test('personas get different first ideas, and a meal just eaten drops down', () => {
  const profile = { country: 'uk', diet: 'any', avoid: [] };
  const first = p => L.suggest({ ideas: IDEAS, ING, profile, persona: p, place: p.place, minutes: p.minutes }).picks.map(i => i.id);
  assert.ok(new Set(PERSONAS.map(p => first(p).join())).size >= 5);
  const p = PERSONAS[0], [top] = first(p);
  const again = L.suggest({ ideas: IDEAS, ING, profile, persona: p, place: p.place, minutes: p.minutes, recent: [top] }).picks.map(i => i.id);
  assert.notEqual(again[0], top);
});

test('"show others" walks through the whole pool', () => {
  const profile = { country: 'in', diet: 'any', avoid: [] }, seen = new Set();
  for (let skip = 0; skip < 30; skip += 3) L.suggest({ ideas: IDEAS, ING, profile, persona: PERSONAS[1], place: 'home', minutes: 30, skip }).picks.forEach(i => seen.add(i.id));
  assert.equal(seen.size, IDEAS.filter(i => i.in.includes('in') && i.at.includes('home')).length);
});

test('a shift worker keeps a 3 am meal in the day they woke up', () => {
  assert.equal(L.dayKey(at(2026, 12, 23, 3), 15), '2026-12-22');
  assert.equal(L.dayKey(at(2026, 12, 23, 16), 15), '2026-12-23');
  assert.equal(L.dayKey(at(2027, 1, 1, 2), 4), '2026-12-31');
  assert.equal(L.startHour({ persona: 'shift', dayStart: 15 }), 15);
  assert.equal(L.startHour({ persona: 'family', dayStart: 15 }), 4);
});

test('the week averages finished days only and has no streak', () => {
  const log = (d, kcal, protein) => ({ t: at(2026, 12, d, 13), kcal, protein });
  const s = { profile: { persona: 'busy' }, habits: { '2026-12-19': ['walk'] }, logs: [log(18, 1500, 60), log(20, 2500, 90), log(22, 300, 20)] };
  const w = L.week(s, at(2026, 12, 22, 14));
  assert.equal(w.avgKcal, 2000); assert.equal(w.avgProtein, 75);
  assert.equal(w.active, 4); assert.equal(w.today.kcal, 300);
  assert.equal('streak' in w, false);
});

test('one heavy day barely moves the weight trend', () => {
  const t = L.trend([{ d: '2026-12-20', v: 80 }, { d: '2026-12-21', v: 82 }]);
  assert.equal(t[1].t, 80.2);
  assert.deepEqual(L.trend([]), []);
});

test('low calorie targets are refused', () => {
  assert.equal(L.checkTarget('1200').ok, false);
  assert.equal(L.checkTarget('1399').ok, false);
  assert.match(L.checkTarget('1400').msg, /most men/);
  assert.deepEqual(L.checkTarget('2000'), { ok: true, value: 2000, msg: '' });
  assert.equal(L.checkTarget('').value, null);
  assert.equal(L.checkTarget('abc').ok, false);
});

test('health answers switch numbers off', () => {
  const busy = PERSONAS[0];
  assert.equal(L.mode(['under18', 'condition']), 'stop');
  assert.equal(L.mode(['ed']), 'ideas'); assert.equal(L.mode(['pregnant', 'condition']), 'ideas');
  assert.equal(L.mode(['kidney']), 'stop'); assert.equal(L.mode(['none']), 'full'); assert.equal(L.mode(['glp1']), 'full');
  for (const h of ['hypo', 'sglt2', 'diabetes']) assert.equal(L.mode([h]), 'ownGoal');
  assert.ok(L.keepCarbs(['hypo']) && L.keepCarbs(['sglt2'])); assert.equal(L.keepCarbs(['diabetes']), false);
  assert.equal(L.proteinGoal({ health: ['ed'], proteinGoal: 90 }, busy), null);
  assert.equal(L.proteinGoal({ health: ['condition'] }, busy), null);
  assert.equal(L.proteinGoal({ health: ['condition'], proteinGoal: 60 }, busy), 60);
  assert.equal(L.proteinGoal({ health: [] }, busy), 75);
  assert.equal(L.showKcal({ health: ['ed'] }, busy), false);
  for (const id of ['restart', 'strong', 'maintain']) assert.equal(L.showKcal({ health: [] }, PERSONAS.find(p => p.id === id)), false);
});

test('each persona has its own boosts and a message for its hard hours', () => {
  for (const p of PERSONAS) {
    assert.equal(p.boosts.length, 4);
    assert.equal(L.boost(p, at(2026, 12, 22, p.window[0])), p.windowBoost);
    assert.ok(p.boosts.includes(L.boost(p, at(2026, 12, 22, 13))));
  }
});

test('any three meals reach the calorie floor, whatever the diet or allergy', () => {
  assert.ok(L.MIN_MEAL * 3 >= L.MIN_TARGET);
  for (const country of ['uk', 'in']) for (const [diet] of L.DIETS) for (const [avoid] of [['nothing'], ...L.AVOIDS]) {
    const p = { country, diet, avoid: [avoid] }, label = [country, diet, avoid].join(' ');
    const safe = IDEAS.filter(i => L.allowed(i, p, ING));
    assert.ok(safe.length >= 3, `${label}: only ${safe.length} ideas`);
    for (const i of safe) {
      const f = L.fill(i, p, ING, SIDES), k = L.totals(f, ING).kcal;
      assert.ok(k >= L.MIN_MEAL && k <= 720, `${label} ${i.id} ${k}`);
      assert.ok(L.allowed(f, p, ING), `${label} ${i.id} got an unsafe side`);
      assert.equal(f.items.length, i.items.length + f.side.length);
    }
    const snacks = L.snacks(p, ING, SNACKS);
    assert.ok(snacks.length >= 2, label);
    for (const n of snacks) assert.ok(L.allowed(n, p, ING), `${label} ${n.id}`);
  }
});

test('the allergy list covers the 14 UK allergens', () => {
  // Crustaceans and molluscs share one choice.
  const ids = L.AVOIDS.map(a => a[0]);
  for (const a of ['celery', 'gluten', 'shellfish', 'egg', 'fish', 'lupin', 'milk', 'mustard', 'peanut', 'sesame', 'soy', 'sulphites', 'nuts']) assert.ok(ids.includes(a), a);
  for (const g of Object.values(ING)) for (const t of g.may || []) assert.ok(ids.includes(t), t);
});

test('light days raise a question, unlogged days do not', () => {
  const now = at(2026, 12, 22, 14), log = (d, kcal) => ({ t: at(2026, 12, d, 13), kcal, protein: 20 });
  const s = logs => ({ profile: { persona: 'maintain' }, habits: {}, logs });
  assert.equal(L.eatingLittle(s([log(20, 900), log(21, 1000)]), now), true);
  assert.equal(L.eatingLittle(s([log(20, 900), log(21, 1500)]), now), false);
  assert.equal(L.eatingLittle(s([log(21, 900), log(22, 300)]), now), false);
  assert.equal(L.eatingLittle(s([]), now), false);
  assert.equal(L.eatingLittle({ ...s([log(20, 900), log(21, 1000)]), lowAsked: now - 864e5 }, now), false);
});

test('weight checks use lower limits for some backgrounds and spot fast loss', () => {
  assert.equal(L.weightStatus({ height: 170, kg: 53 }), 'under');
  assert.equal(L.weightStatus({ height: 170, kg: 70 }), 'healthy');
  assert.equal(L.weightStatus({ height: 170, kg: 70, lower: true }), 'over');
  assert.equal(L.weightStatus({ height: 170, kg: 75 }), 'over');
  assert.equal(L.weightStatus({ height: 0, kg: 75 }), null);
  assert.equal(L.fastLoss([{ d: '2026-12-01', v: 90 }, { d: '2026-12-22', v: 86 }]), true);
  assert.equal(L.fastLoss([{ d: '2026-12-01', v: 90 }, { d: '2026-12-22', v: 88 }]), false);
  assert.equal(L.fastLoss([{ d: '2026-12-15', v: 90 }, { d: '2026-12-22', v: 87 }]), false);
  assert.equal(L.fastLoss([]), false);
});

test('three resets in a week offer support', () => {
  const now = at(2026, 12, 22, 14), day = 864e5;
  assert.equal(L.manyResets([now, now - day, now - 2 * day], now), true);
  assert.equal(L.manyResets([now, now - day, now - 9 * day], now), false);
  assert.equal(L.manyResets(undefined, now), false);
});
