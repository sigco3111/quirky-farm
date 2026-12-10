// 시뮬레이션: 밭 칸 단위 3단계 루프 (심기 → 물주기 → 수확)
import { COLS, CROPS, STAGES, GROW_TIME, RULES, SHOP, animalInfo, ALL_ANIMALS, START_ANIMALS, MAX_PLOTS } from './data.js';

export class Sim {
  constructor(save) {
    this.save = save;
    this.listeners = [];
    this.phase = 'idle';   // idle | play | over
    this.plots = [];
    this.animals = [];
    this.coins = 0; this.timeLeft = 0; this.time = 0;
    this.auto = save.auto !== false;
    this.frozen = false;   // 튜토리얼 중 정지
  }
  on(fn) { this.listeners.push(fn); }
  emit(type, p = {}) { for (const fn of this.listeners) fn(type, p); }

  get season() { return this.save.season; }
  get round() { return this.save.round; }
  crop() { return CROPS[(this.save.season - 1) % CROPS.length]; }
  goals() {
    const m = Math.pow(RULES.seasonGoalGrowth, this.save.season - 1);
    return RULES.goals.map((g) => Math.round(g * m / 10) * 10);
  }
  lv(id) { return this.save.shop[id] || 0; }
  roundTime() { return RULES.roundTime + 5 * this.lv('time'); }

  startRound() {
    this.plots = Array.from({ length: this.save.plots }, () => ({ stage: 0, p: 0, a: null }));
    this.animals = this.save.animals.map((id) => ({ ...animalInfo(id), plot: -1, bob: Math.random() * 6, vx: null, vy: null }));
    this.coins = 40 * this.lv('coin');
    this.sold = 0;
    this.timeLeft = this.roundTime();
    this.time = 0;
    this.phase = 'play';
    this.fishes = 0;
    if (this.auto) this.autoPlace();
    this.emit('start');
  }
  setAuto(v) { this.auto = v; this.save.auto = v; if (v && this.phase === 'play') this.autoPlace(); }

  autoPlace() {
    for (const a of this.animals) {
      if (a.plot >= 0) continue;
      const free = this.plots.findIndex((p) => !p.a);
      if (free < 0) break;
      this.place(a, free, true);
    }
  }
  neighbors(i) {
    const out = [], r = Math.floor(i / COLS), c = i % COLS;
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const rr = r + dr, cc = c + dc;
      if (cc < 0 || cc >= COLS || rr < 0) continue;
      const j = rr * COLS + cc;
      if (j < this.plots.length) out.push(j);
    }
    return out;
  }
  // 동물을 칸에 배치. 이미 있으면 맞교환. 반환: 성공 여부
  place(a, i, silent = false) {
    if (i < 0 || i >= this.plots.length) return false;
    const other = this.plots[i].a;
    const from = a.plot;
    if (other === a) return false;
    if (from >= 0) this.plots[from].a = null;
    if (other) { other.plot = from; if (from >= 0) this.plots[from].a = other; }
    a.plot = i; this.plots[i].a = a;
    if (!silent) this.emit('place', { animal: a, plot: i });
    return true;
  }
  unplace(a) {
    if (a.plot < 0) return;
    this.plots[a.plot].a = null; a.plot = -1;
    this.emit('unplace', { animal: a });
  }
  speedOf(a, stageKey) {
    let s = 1 + 0.05 * this.lv('speed');
    const b = a.id.replace('+', '');
    if (b === 'goat') s *= 1.35;
    if (b === 'turtle' && stageKey === 'water') s *= 2;
    if (b === 'turtle' && stageKey !== 'water') s *= 0.8;
    if (b === 'chicken' && stageKey === 'sow') s *= 1.8;
    if (b === 'cow') s *= 0.9;
    if (a.rare) s *= RULES.rareSpeed;
    if (a.plot >= 0) {
      for (const j of this.neighbors(a.plot)) {
        const n = this.plots[j].a;
        if (n && n !== a && n.id.replace('+', '') === 'sheep') s *= 1 + RULES.cheer * (n.rare ? 1.25 : 1);
      }
    }
    return s;
  }
  update(dt) {
    if (this.phase !== 'play' || this.frozen) return;
    dt = Math.min(dt, 0.1);
    this.time += dt;
    this.timeLeft -= dt;
    for (let i = 0; i < this.plots.length; i++) {
      const p = this.plots[i];
      const st = STAGES[p.stage];
      if (st.key === 'grow') {
        p.p += dt / GROW_TIME;
      } else if (p.a) {
        p.p += dt * this.speedOf(p.a, st.key) / st.work;
      }
      if (p.p >= 1) {
        p.p = 0;
        if (st.key === 'harvest') this.harvest(i);
        else p.stage++;
      }
    }
    if (this.timeLeft <= 0) { this.timeLeft = 0; this.finish(); }
  }
  harvest(i) {
    const p = this.plots[i], a = p.a;
    p.stage = 0;
    let n = a && a.id.replace('+', '') === 'cow' ? 2 : 1;
    let gain = this.crop().price * n;
    let fish = false;
    if (a && a.id.replace('+', '') === 'duck' && Math.random() < RULES.fishChance) { gain += RULES.fishBonus; fish = true; this.fishes++; }
    this.coins += gain; this.sold += n;
    this.emit('sell', { plot: i, gain, fish });
  }
  stars() {
    const g = this.goals();
    return this.coins >= g[2] ? 3 : this.coins >= g[1] ? 2 : this.coins >= g[0] ? 1 : 0;
  }
  finish() {
    this.phase = 'over';
    const stars = this.stars();
    const sv = this.save;
    sv.stars += stars;
    sv.best = Math.max(sv.best || 0, this.coins);
    this.result = { stars, coins: this.coins, season: sv.season, round: sv.round, seasonDone: sv.round >= RULES.roundsPerSeason, firstClear: false };
    if (this.result.seasonDone && !sv.cleared) { sv.cleared = true; this.result.firstClear = true; }
    this.emit('over', this.result);
  }
  // 보상 후보 (판 종료 후 1개 선택)
  rewardOptions() {
    const sv = this.save, opts = [];
    const owned = new Set(sv.animals);
    let pool = ALL_ANIMALS.filter((id) => !owned.has(id) && !id.endsWith('+'));
    if (!pool.length) pool = ALL_ANIMALS.filter((id) => !owned.has(id) && owned.has(id.replace('+', '')));
    pool = pool.sort(() => Math.random() - 0.5);
    const n = 2 + this.lv('pick') - (sv.plots < MAX_PLOTS ? 1 : 0);
    for (const id of pool.slice(0, Math.max(1, n))) opts.push({ type: 'animal', id });
    if (sv.plots < MAX_PLOTS) opts.push({ type: 'plots' });
    return opts;
  }
  applyReward(o) {
    const sv = this.save;
    if (o.type === 'animal') sv.animals.push(o.id);
    else if (o.type === 'plots') sv.plots = Math.min(MAX_PLOTS, sv.plots + 2);
  }
  // 다음 판으로 진행 (시즌 넘김 포함)
  advance() {
    const sv = this.save;
    if (sv.round >= RULES.roundsPerSeason) { sv.season++; sv.round = 1; } else sv.round++;
  }
  buy(id) {
    const it = SHOP.find((x) => x.id === id);
    const lv = this.lv(id);
    if (it.max && lv >= it.max) return false;
    const cost = it.base + it.step * lv;
    if (this.starsAvail() < cost) return false;
    this.save.spent += cost;
    this.save.shop[id] = lv + 1;
    return true;
  }
  starsAvail() { return this.save.stars - this.save.spent; }
}
export const SAVE0 = () => ({
  stars: 0, spent: 0, season: 1, round: 1, animals: [...START_ANIMALS], plots: RULES.startPlots,
  shop: {}, best: 0, cleared: false, muted: false, auto: true, tutDone: false, pendingReward: null,
});
