// 부트스트랩: 화면 상태머신(title/play/result/shop) + 입력 + 이펙트/오디오
import { Sim, SAVE0 } from './sim.js';
import { Renderer } from './render.js';
import { FxManager } from './fxwrap.js';
import { AudioMan } from './audio.js';
import { SAVE_KEY, RULES } from './data.js';

function loadSave() {
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (s && typeof s === 'object') return { ...SAVE0(), ...s, shop: { ...(s.shop || {}) }, animals: [...(s.animals || SAVE0().animals)] };
  } catch (e) { /* 새 저장 */ }
  return SAVE0();
}

class Game {
  constructor() {
    this.canvas = document.getElementById('game');
    this.save = loadSave();
    this.sim = new Sim(this.save);
    this.R = new Renderer(this.canvas, window.SPRITES_IMG);
    this.fx = new FxManager();
    this.audio = new AudioMan();
    this.audio.setMuted(this.save.muted);
    this.screen = 'title';       // title | play | result | shop
    this.shopFrom = 'title';
    this.ui = { speed: 1, selected: null, drag: null, dragOver: -1, opts: [], picked: false, pickedText: '', tutHint: false };
    this.tut = null;
    window.__game = this;        // 검증용 훅
    this.hook();
    window.addEventListener('resize', () => this.R.resize());
    this.R.resize();
    this.bind();
    this.last = performance.now();
    requestAnimationFrame((t) => this.loop(t));
  }
  persist() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(this.save)); } catch (e) { /* 무시 */ } }

  fxAt(name, x, y, s = 1.6, opts = {}) {
    const f = this.fx.spawn(name, opts);
    if (f) f._tag = { x, y, s };
  }
  hook() {
    this.sim.on((type, p) => {
      const A = this.audio;
      if (type === 'sell') {
        const r = this.R.plotRect(p.plot, this.sim.plots.length);
        this.fxAt('coinCollect', r.x + r.w / 2, r.y + 10, 1.4);
        A.play('click2', 0.5, 1.4);
        if (p.fish) A.jingle([523, 784, 1047], 0.08);
      } else if (type === 'place') {
        const r = this.R.plotRect(p.plot, this.sim.plots.length);
        this.fxAt('collectBurst', r.x + 34, r.y + r.h / 2, 1.4);
        A.play('switch2', 0.6, 1.1);
        if (this.tut && this.tut.step === 0) { this.tut.step = 1; this.sim.frozen = false; }
      } else if (type === 'over') {
        this.fx.clear(); A.jingle(p.stars >= 2 ? [523, 659, 784, 1047] : [440, 523, 659], 0.14);
        this.ui.picked = false; this.ui.opts = this.sim.rewardOptions(); this.ui.tutHint = !this.save.tutDone;
        if (p.stars === 3 || p.firstClear) this.fxAt('confetti', this.R.lw / 2, 200, 2);
        this.persist();
      }
    });
  }

  startPlay() {
    this.screen = 'play';
    this.ui.selected = null; this.ui.drag = null; this.ui.speed = 1;
    this.sim.auto = this.save.auto !== false;
    if (!this.save.tutDone) { this.tut = { step: 0 }; this.sim.auto = false; }
    this.sim.startRound();
    if (this.tut) this.sim.frozen = true;
    this.audio.unlock();
  }
  finishTut() {
    this.tut = null; this.sim.frozen = false;
    this.save.tutDone = true; this.sim.setAuto(true); this.persist();
  }

  bind() {
    const c = this.canvas;
    c.addEventListener('pointerdown', (e) => { e.preventDefault(); this.audio.unlock(); this.down(this.R.toLogical(e)); });
    c.addEventListener('pointermove', (e) => this.move(this.R.toLogical(e)));
    c.addEventListener('pointerup', (e) => this.up(this.R.toLogical(e)));
    c.addEventListener('pointercancel', () => { this.ui.drag = null; this.ui.dragOver = -1; });
    c.style.touchAction = 'none';
  }
  plotAt(p) {
    const n = this.sim.plots.length;
    for (let i = 0; i < n; i++) { const r = this.R.plotRect(i, n); if (p.x >= r.x && p.x < r.x + r.w && p.y >= r.y && p.y < r.y + r.h) return i; }
    return -1;
  }
  animalAt(p) {
    for (const a of this.sim.animals) {
      if (a.trayRect && a.plot < 0 && p.x >= a.trayRect.x && p.x < a.trayRect.x + a.trayRect.w && p.y >= a.trayRect.y && p.y < a.trayRect.y + a.trayRect.h) return a;
      if (a.plot >= 0) {
        const r = this.R.plotRect(a.plot, this.sim.plots.length);
        if (p.x >= r.x && p.x < r.x + r.w && p.y >= r.y && p.y < r.y + r.h) return a;
        const t = a.trayRect;
        if (t && p.x >= t.x && p.x < t.x + t.w && p.y >= t.y && p.y < t.y + t.h) return a;
      }
    }
    return null;
  }
  down(p) {
    const b = this.R.hitButton(p);
    if (b) { this.press = { btn: b }; return; }
    if (this.screen !== 'play') return;
    const a = this.animalAt(p);
    if (a) this.ui.drag = { a, x: p.x, y: p.y, sx: p.x, sy: p.y, moved: false, t: performance.now() };
    else this.press = { empty: p };
  }
  move(p) {
    const d = this.ui.drag; if (!d) return;
    d.x = p.x; d.y = p.y;
    if (Math.hypot(p.x - d.sx, p.y - d.sy) > 8) d.moved = true;
    this.ui.dragOver = d.moved ? this.plotAt(p) : -1;
  }
  up(p) {
    const sim = this.sim, ui = this.ui;
    if (this.press && this.press.btn) {
      const b = this.R.hitButton(p);
      if (b && b.id === this.press.btn.id) this.click(b);
      this.press = null; return;
    }
    this.press = null;
    const d = ui.drag; ui.drag = null; ui.dragOver = -1;
    if (this.screen !== 'play') return;
    if (d && d.moved) {
      const i = this.plotAt(p);
      if (i >= 0) sim.place(d.a, i);
      else if (d.a.plot >= 0) sim.unplace(d.a);
    } else if (d) {
      // 탭: 동물 선택 → 밭 탭으로 배치 / 배치된 동물은 선택 해제
      ui.selected = ui.selected === d.a ? null : d.a;
    } else {
      const i = this.plotAt(p);
      if (i >= 0 && ui.selected) { sim.place(ui.selected, i); ui.selected = null; }
    }
  }
  click(b) {
    const A = this.audio, sim = this.sim, ui = this.ui;
    A.play('click1', 0.7);
    switch (b.id) {
      case 'play': this.startPlay(); break;
      case 'shop': this.fx.clear(); this.shopFrom = this.screen; this.screen = 'shop'; break;
      case 'shop_back': this.screen = this.shopFrom === 'result' ? 'result' : 'title'; this.persist(); break;
      case 'buy': if (sim.buy(b.data)) { A.jingle([659, 880], 0.08); this.persist(); } break;
      case 'mute': this.save.muted = !this.save.muted; A.setMuted(this.save.muted); this.persist(); break;
      case 'auto': sim.setAuto(!sim.auto); this.persist(); break;
      case 'speed': ui.speed = ui.speed === 1 ? 2 : ui.speed === 2 ? 0 : 1; break;
      case 'home': this.screen = 'title'; sim.phase = 'idle'; this.tut = null; sim.frozen = false; break;
      case 'tut_skip': this.finishTut(); break;
      case 'tut_next':
        if (this.tut.step === 1) { this.tut.step = 2; sim.setAuto(true); }
        else this.finishTut();
        break;
      case 'reward': {
        const o = ui.opts[b.data]; if (!o) break;
        sim.applyReward(o);
        ui.picked = true;
        ui.pickedText = o.type === 'plots' ? '밭이 2칸 넓어졌어요!' : '새 동물이 농장에 왔어요!';
        sim.advance(); this.persist(); A.jingle([784, 1047], 0.1);
        break;
      }
      case 'next': this.startPlay(); break;
      default: break;
    }
  }

  loop(t) {
    const dt = Math.min(0.1, (t - this.last) / 1000); this.last = t;
    const R = this.R, sim = this.sim;
    R.time += dt;
    if (this.screen === 'play') {
      sim.update(dt * this.ui.speed);
      if (sim.phase === 'over') this.screen = 'result';
    }
    this.fx.update(dt);
    R.begin();
    if (this.screen === 'title') R.title(sim, this.save);
    else if (this.screen === 'shop') R.shop(sim);
    else if (this.screen === 'result') R.result(sim, this.ui);
    else {
      R.bg(); R.plots(sim, this.ui); R.tray(sim, this.ui); R.animalsLayer(sim, this.ui, dt); R.hud(sim, this.ui); R.controls(sim, this.ui);
      if (this.tut) R.coach(this.tut, sim);
    }
    for (const f of this.fx.list) if (f._tag) f.drawOn(R.ctx, f._tag.x, f._tag.y, f._tag.s);
    requestAnimationFrame((tt) => this.loop(tt));
  }
}

function boot() {
  const img = new Image();
  img.onload = () => { window.SPRITES_IMG = img; new Game(); };
  img.src = 'assets/sprites.png';
}
document.fonts.ready.then(boot);
