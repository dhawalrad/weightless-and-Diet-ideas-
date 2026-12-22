// Rules with no screen code, so they can be tested with `node --test`.
(function (root) {
  const L = {};
  L.MIN_TARGET = 1400;     // lowest calorie target the app will hold (saved safety limit)
  L.CAUTION_TARGET = 1900; // too low for most men
  L.AVOIDS = [['gluten', 'Gluten'], ['milk', 'Milk'], ['egg', 'Eggs'], ['nuts', 'Tree nuts'], ['peanut', 'Peanuts'], ['soy', 'Soya'], ['fish', 'Fish'], ['shellfish', 'Shellfish'], ['sesame', 'Sesame']];
  L.DIETS = [['any', 'I eat everything'], ['nomeat', 'No meat, fish is fine'], ['eggveg', 'Vegetarian, eggs are fine'], ['veg', 'Vegetarian, no eggs'], ['vegan', 'Vegan']];
  const BANS = { any: [], nomeat: ['meat'], eggveg: ['meat', 'fish', 'shellfish'], veg: ['meat', 'fish', 'shellfish', 'egg'], vegan: ['meat', 'fish', 'shellfish', 'egg', 'milk'] };

  L.totals = (idea, ING) => {
    let kcal = 0, protein = 0;
    for (const [id, g] of idea.items) { kcal += ING[id].kcal * g / 100; protein += ING[id].protein * g / 100; }
    return { kcal: Math.round(kcal / 10) * 10, protein: Math.round(protein) };
  };
  L.contains = (idea, ING) => [...new Set(idea.items.flatMap(([id]) => ING[id].tags))];
  L.allowed = (idea, p, ING) => {
    const bans = new Set([...(BANS[p.diet] || []), ...(p.avoid || [])]);
    return idea.in.includes(p.country) && !L.contains(idea, ING).some(t => bans.has(t));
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

  // full: everything. ownGoal: no automatic protein goal. ideas: food ideas and habits, no numbers.
  L.mode = health => {
    const h = health || [];
    if (h.includes('under18')) return 'stop';
    if (h.includes('pregnant') || h.includes('ed')) return 'ideas';
    if (h.includes('condition')) return 'ownGoal';
    return 'full';
  };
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
