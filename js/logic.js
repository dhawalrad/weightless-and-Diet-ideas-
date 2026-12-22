// Rules with no screen code, so they can be tested with `node --test`.
(function (root) {
  const L = {};
  L.MIN_TARGET = 1400;     // lowest calorie target the app will hold (saved safety limit)
  L.CAUTION_TARGET = 1900; // too low for most men
  L.AVOIDS = [['gluten', 'Gluten'], ['milk', 'Milk'], ['egg', 'Eggs'], ['nuts', 'Tree nuts'], ['peanut', 'Peanuts'], ['soy', 'Soya'], ['fish', 'Fish'], ['shellfish', 'Shellfish (such as prawns or mussels)'], ['sesame', 'Sesame'], ['celery', 'Celery'], ['mustard', 'Mustard'], ['lupin', 'Lupin'], ['sulphites', 'Sulphites']];
  L.DIETS = [['any', 'I eat everything'], ['nomeat', 'No meat, fish is fine'], ['eggveg', 'Vegetarian, eggs are fine'], ['veg', 'Vegetarian, no eggs'], ['vegan', 'Vegan']];
  const BANS = { any: [], nomeat: ['meat'], eggveg: ['meat', 'fish', 'shellfish'], veg: ['meat', 'fish', 'shellfish', 'egg'], vegan: ['meat', 'fish', 'shellfish', 'egg', 'milk'] };

  L.totals = (idea, ING) => {
    let kcal = 0, protein = 0;
    for (const [id, g] of idea.items) { kcal += ING[id].kcal * g / 100; protein += ING[id].protein * g / 100; }
    return { kcal: Math.round(kcal / 10) * 10, protein: Math.round(protein) };
  };
  L.contains = (idea, ING) => [...new Set([...(idea.may || []), ...idea.items.flatMap(([id]) => [...ING[id].tags, ...(ING[id].may || [])])])];
  L.allowed = (idea, p, ING) => {
    const bans = new Set([...(BANS[p.diet] || []), ...(p.avoid || [])]);
    return idea.in.includes(p.country) && !L.contains(idea, ING).some(t => bans.has(t));
  };

  // Three meals always reach MIN_TARGET, because each one is topped up to MIN_MEAL.
  // Returns the meal with up to two sides that respect the same diet and allergy choices.
  L.MIN_MEAL = Math.ceil(L.MIN_TARGET / 3 / 10) * 10 + 10; // the extra 10 covers rounding
  const STARCH = ['bread', 'pitta', 'wrap', 'roti', 'pasta', 'rice', 'potato', 'quinoa', 'poha', 'oats'], SWEET = ['berries', 'banana', 'guava'];
  L.fill = (idea, p, ING, sides) => {
    const has = idea.items.map(x => x[0]), kcal = items => L.totals({ items }, ING).kcal;
    if (kcal(idea.items) >= L.MIN_MEAL) return { ...idea, side: [] };
    const starchy = has.some(id => STARCH.includes(id)), sweet = has.some(id => SWEET.includes(id)), carry = !idea.at.every(a => a === 'home');
    const ok = sides.filter(s => !has.includes(s.item[0]) && L.allowed({ in: s.in, items: [s.item] }, p, ING) && (s.carry || !carry) && (s.kind === 'after' || !(starchy || sweet)));
    const sets = ok.flatMap((a, n) => [[a], ...ok.slice(n + 1).filter(b => !(a.kind === 'starch' && b.kind === 'starch')).map(b => [a, b])]);
    const rated = sets.map(set => { const k = kcal([...idea.items, ...set.map(s => s.item)]);
      // Closest to the minimum wins, with a nudge towards one side and towards a starch on plates that have none.
      return { set, k, cost: k - L.MIN_MEAL + (set.length - 1) * 40 - (set[0].kind === 'starch' ? 90 : 0) }; }).filter(x => x.k >= L.MIN_MEAL).sort((a, b) => a.cost - b.cost);
    const side = rated.length ? rated[0].set.map(s => s.item) : [];
    return { ...idea, items: [...idea.items, ...side], side };
  };
  L.snacks = (p, ING, snacks, skip = 0, count = 3) => {
    const ok = snacks.filter(s => L.allowed(s, p, ING)), n = ok.length ? skip % ok.length : 0;
    return [...ok.slice(n), ...ok.slice(0, n)].slice(0, count);
  };

  // Up to `count` ideas. Place and time may be relaxed when little fits, and the
  // caller is told. Diet, allergies and country are never relaxed.
  L.suggest = ({ ideas, ING, profile, persona, place, minutes, shift, recent = [], skip = 0, count = 3 }) => {
    const safe = ideas.filter(i => L.allowed(i, profile, ING));
    const exact = i => i.at.includes(place) && i.min <= minutes;
    const prefers = shift === 'night' ? [...persona.prefers, 'night', 'night', 'compact'] : persona.prefers;
    const score = i => {
      let s = prefers.filter(t => i.tags.includes(t)).length * 3;
      if (persona.prefers.includes('high')) s += Math.min(L.totals(i, ING).protein, 40) / 20;
      const seen = recent.indexOf(i.id);          // newest first
      if (seen >= 0) s -= Math.max(2, 9 - seen * 2); // keep meals varied
      return s;
    };
    const rank = list => list.map((i, n) => [i, score(i), n]).sort((a, b) => b[1] - a[1] || a[2] - b[2]).map(x => x[0]);
    const main = rank(safe.filter(exact));
    const rest = rank(safe.filter(i => !exact(i)));
    const near = rest.filter(i => i.at.includes(place)), far = rest.filter(i => !i.at.includes(place));
    const need = Math.max(0, count - main.length);
    const pool = [...main, ...[...near, ...far].slice(0, need)];
    const start = pool.length ? skip % pool.length : 0;
    const picks = [...pool.slice(start), ...pool.slice(0, start)].slice(0, count);
    return { picks, relaxed: picks.some(i => !exact(i)), more: pool.length > count, isExact: exact };
  };

  // A day starts at `startHour`, so a 3 am meal belongs to the day the person woke up in.
  L.dayKey = (ms, startHour = 4) => {
    const d = new Date(ms);
    if (d.getHours() < startHour) d.setDate(d.getDate() - 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  L.addDays = (key, n) => {
    const [y, m, d] = key.split('-').map(Number);
    return L.dayKey(new Date(y, m - 1, d + n, 12).getTime(), 0);
  };

  L.week = (state, now) => {
    const start = L.startHour(state.profile), today = L.dayKey(now, start);
    const days = Array.from({ length: 7 }, (_, i) => {
      const key = L.addDays(today, i - 6);
      const logs = state.logs.filter(l => L.dayKey(l.t, start) === key);
      return { key, logs, habits: state.habits[key] || [],
        protein: logs.reduce((s, l) => s + l.protein, 0), kcal: logs.reduce((s, l) => s + l.kcal, 0) };
    });
    // Today is still in progress, so averages use finished days with meals on them.
    const done = days.slice(0, 6).filter(d => d.logs.length);
    const avg = f => done.length ? Math.round(done.reduce((s, d) => s + d[f], 0) / done.length) : null;
    return { days, today: days[6], active: days.filter(d => d.logs.length || d.habits.length).length,
      counted: done.length, avgProtein: avg('protein'), avgKcal: avg('kcal') };
  };
  L.startHour = p => p && p.persona === 'shift' ? Number(p.dayStart ?? 4) : 4;

  // Smoothed weight. Each reading moves the line by a share that depends on the gap in days.
  L.trend = readings => {
    const r = [...readings].sort((a, b) => a.d < b.d ? -1 : 1);
    let t = null, last = null;
    return r.map(({ d, v }) => {
      const gap = last ? Math.max(1, Math.round((new Date(d) - new Date(last)) / 864e5)) : 0;
      t = t === null ? v : t + (1 - Math.pow(0.9, gap)) * (v - t);
      last = d;
      return { d, v, t: Math.round(t * 10) / 10 };
    });
  };

  L.checkTarget = raw => {
    if (raw === '' || raw === null || raw === undefined) return { ok: true, value: null };
    const v = Number(raw);
    if (!Number.isFinite(v)) return { ok: false, msg: 'Enter a number, or leave it empty.' };
    if (v < L.MIN_TARGET) return { ok: false, msg: `This app does not track targets under ${L.MIN_TARGET} a day. Please talk to your doctor about a plan that low.` };
    if (v > 6000) return { ok: false, msg: 'That looks too high. Check the number.' };
    return { ok: true, value: Math.round(v), msg: v < L.CAUTION_TARGET ? `Under ${L.CAUTION_TARGET} is too low for most men.` : '' };
  };

  // Two or more of the last three finished days have food logged, and all of them are under the floor.
  L.eatingLittle = (state, now) => {
    if (state.lowAsked && now - state.lowAsked < 7 * 864e5) return false;
    const d = L.week(state, now).days.slice(3, 6).filter(x => x.logs.length);
    return d.length >= 2 && d.every(x => x.kcal < L.MIN_TARGET);
  };

  // Body mass index is only used for these checks and is never shown.
  // lower: family background where weight affects health sooner, so the healthy range ends at 23.
  L.weightStatus = ({ height, kg, lower }) => {
    if (!(height >= 120 && height <= 230 && kg >= 30 && kg <= 350)) return null;
    const bmi = kg / (height / 100) ** 2;
    return bmi < 18.5 ? 'under' : bmi < (lower ? 23 : 25) ? 'healthy' : 'over';
  };
  // Over about 1 kg a week, kept up for three weeks or more.
  L.fastLoss = readings => {
    const r = [...readings].sort((a, b) => a.d < b.d ? -1 : 1), last = r.at(-1);
    if (!last) return false;
    const days = q => Math.round((new Date(last.d) - new Date(q.d)) / 864e5);
    const from = r.filter(q => days(q) >= 21 && days(q) <= 56).at(-1);
    return !!from && (from.v - last.v) / (days(from) / 7) > 1;
  };
  L.manyResets = (resets, now) => (resets || []).filter(t => now - t < 7 * 864e5).length >= 3;

  // full: everything. ownGoal: no automatic protein goal. ideas: food ideas and habits, no numbers.
  L.mode = health => {
    const h = health || [];
    // Nearly every idea is high in protein, which can be wrong for kidney disease.
    if (h.includes('under18') || h.includes('kidney')) return 'stop';
    if (h.includes('pregnant') || h.includes('ed')) return 'ideas';
    if (['hypo', 'sglt2', 'diabetes', 'condition'].some(x => h.includes(x))) return 'ownGoal';
    return 'full';
  };
  // Tips to eat less bread, rice or potato can be unsafe with these medicines.
  L.keepCarbs = health => ['hypo', 'sglt2'].some(x => (health || []).includes(x));
  L.proteinGoal = (profile, persona) => {
    const m = L.mode(profile.health);
    if (m === 'ideas' || m === 'stop') return null;
    if (profile.proteinGoal) return Number(profile.proteinGoal);
    return m === 'full' ? persona.meals * persona.perMeal : null;
  };
  L.showKcal = (profile, persona) => persona.showKcal && ['full', 'ownGoal'].includes(L.mode(profile.health));

  L.boost = (persona, now, startHour = 4) => {
    const h = new Date(now).getHours(), [a, b] = persona.window;
    if (h >= a && h < b) return persona.windowBoost;
    const n = Math.floor(new Date(L.dayKey(now, startHour)).getTime() / 864e5);
    return persona.boosts[n % persona.boosts.length];
  };
  root.Logic = L;
  if (typeof module !== 'undefined') module.exports = L;
})(typeof window === 'undefined' ? globalThis : window);
