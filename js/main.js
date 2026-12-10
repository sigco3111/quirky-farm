// 부트스트랩: 화면 상태머신 + 입력 + 이펙트/오디오 연결
import { Sim } from './sim.js';
import { Renderer } from './render.js';
import { FxManager } from './fxwrap.js';
import { AudioMan } from './audio.js';
import { SLOTS, SAVE_KEY, RULES, POND, CART } from './data.js';

const SAVE0 = { best: 0, chems: [], hearts: {}, muted: false, tutDone: false };

function loadSave() {
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (s && typeof s === 'object') return { ...SAVE0, ...s, hearts: { ...(s.hearts || {}) }, chems: [...(s.chems || [])] };
  } catch (e) { /* 새로 시작 */ }
  return { ...SAVE0, hearts: {}, chems: [] };
}

class Game {
  constructor() {
    this.canvas = document.getElementById('game');
    this.save = loadSave();
    this.sim = new Sim(this.save);
    this.renderer = new Renderer(this.canvas, window.SPRITES_IMG);
    window.__game = this;
    this.fx = new FxManager();
    this.audio = new AudioMan();
    this.screen = 'title';        // title | game | dayend | seasonend
    this.encyOpen = false;
    this.ui = { speed: 1, fxHook: (R) => this.drawWeatherFx(R) };
    this.drag = null;             // {unitId, x, y, moved}
    this.press = null;            // {unitId, x, y, t, holdShown}
    this.sel = null;              // 가이드용으로 선택한 동물 id
    this.selSlot = null;          // 가이드에서 이유를 보는 슬롯 id
    this.dayInfo = null;
    this.rainFx = null;
    this.sunFx = null;
    this.tut = null;             // 첫 플레이 안내 {step, t, placed}
    this.audio.setMuted(this.save.muted);
    this.hookEvents();
    window.addEventListener('resize', () => this.renderer.resize());
    this.renderer.resize();
    this.bindInput();
    this.last = performance.now();
    requestAnimationFrame((t) => this.loop(t));
  }

  persist() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(this.save)); } catch (e) {} }

  maybeStartTut() {
    if (!this.save.tutDone && !this.tut) this.tut = { step: 0, t: 0, placed: 0 };
  }
  finishTut() {
    this.tut = null;
    if (!this.save.tutDone) { this.save.tutDone = true; this.persist(); }
  }

  unitScreenPos(u) {
    if (!u.slotId) return { x: this.renderer.lw / 2, y: this.renderer.lh / 2 };
    const slot = this.sim.slots[u.slotId];
    const r = this.renderer.cellRect(slot.gx, slot.gy);
    return { x: r.x + r.w / 2, y: r.y + r.h / 2 };
  }
  slotScreenPos(slotId) {
    const slot = this.sim.slots[slotId];
    const r = this.renderer.cellRect(slot.gx, slot.gy);
    return { x: r.x + r.w / 2, y: r.y + r.h / 2 };
  }

  hookEvents() {
    this.sim.on((type, p) => {
      const A = this.audio;
      if (type === 'sell') {
        const r = this.renderer.cellRect(CART.gx, CART.gy);
        this.fx.spawn('coinCollect', {});
        this._lastFx = { name: 'coinCollect', x: r.x + r.w / 2, y: r.y, s: 1.6 };
        A.play('click2', 0.5, 1.4);
      } else if (type === 'chem') {
        const sa = this.sim.slotOf(p.pair[0]), sb = this.sim.slotOf(p.pair[1]);
        if (sa && sb) {
          const ra = this.renderer.cellRect(sa.gx, sa.gy), rb = this.renderer.cellRect(sb.gx, sb.gy);
          this.fx.spawn('confetti', {});
          this._lastFx = { name: 'confetti', x: (ra.x + rb.x) / 2 + ra.w / 2, y: (ra.y + rb.y) / 2, s: 1.5 };
        }
        A.jingle([659, 784, 1047], 0.1);
      } else if (type === 'chemNew') {
        this.fx.spawn('achievement', { text: 'NEW CHEM!' });
        this._lastFx = { name: 'achievement', x: this.renderer.lw / 2, y: 120, s: 2 };
        this.persist();
      } else if (type === 'heart') {
        const pos = this.unitScreenPos(p.unit);
        this.fx.spawn('heartPickup', {});
        this._lastFx = { name: 'heartPickup', ...pos, s: 2 };
        A.jingle([784, 1047], 0.1);
        this.persist();
      } else if (type === 'wake') {
        const pos = this.unitScreenPos(p.unit);
        this.fx.spawn('collectBurst', {});
        this._lastFx = { name: 'collectBurst', ...pos, s: 1.8 };
        A.play('switch2', 0.6, 1.3);
        if (this.tut && this.tut.step === 2) { this.tut.step = 3; this.tut.t = 0; }
      } else if (type === 'pond') {
        const r = this.renderer.cellRect(POND.gx, POND.gy);
        this.fx.spawn('splash', {});
        this._lastFx = { name: 'splash', x: r.x + r.w / 2, y: r.y + r.h / 2, s: 2 };
        A.play('mouserelease1', 0.7, 0.9);
      } else if (type === 'fish') {
        const r = this.renderer.cellRect(POND.gx, POND.gy);
        this.fx.spawn('coinCollect', {});
        this._lastFx = { name: 'coinCollect', x: r.x + r.w / 2, y: r.y, s: 1.8 };
        A.jingle([523, 659, 784, 1047, 1319], 0.09);
      } else if (type === 'crowSteal') {
        A.play('switch23', 0.7, 0.7);
      } else if (type === 'crowChased') {
        A.play('switch23', 0.7, 1.3);
      } else if (type === 'chiefWarn') {
        A.play('switch23', 0.8, 1.0);
      } else if (type === 'chiefCatch') {
        A.play('switch23', 0.9, 0.6);
      } else if (type === 'brawl') {
        A.play('click1', 0.7, 0.8);
      } else if (type === 'sleep') {
        A.play('rollover2', 0.4, 0.7);
      } else if (type === 'place') {
        A.play('click1', 0.5, 1.1);
        if (this.tut && p.unit && p.unit.slotId) {
          this.tut.placed++;
          if (this.tut.step === 0) { this.tut.step = 1; this.tut.t = 0; }
          else if (this.tut.step === 1 && this.tut.placed >= 3) { this.tut.step = 2; this.tut.t = 0; }
        }
      } else if (type === 'workDone' || type === 'produce') {
        const pos = this.slotScreenPos(p.slot.id);
        this.fx.spawn('collectBurst', {});
        this._lastFx = { name: 'collectBurst', ...pos, s: 1.2 };
      } else if (type === 'haul') {
        A.play('click2', 0.6, 1.0);
      } else if (type === 'dayEnd') {
        this.dayInfo = p;
        this.screen = 'dayend';
        A.jingle([523, 659, 784, 1047], 0.14);
        this.save.best = Math.max(this.save.best, this.sim.totalSales);
        this.persist();
      } else if (type === 'seasonEnd') {
        this.screen = 'seasonend';
        this.save.best = Math.max(this.save.best, this.sim.totalSales);
        this.persist();
        A.jingle([523, 659, 784, 1047, 1319, 1568], 0.12);
      }
    });
  }

  syncWeatherFx() {
    if (this.screen !== 'game' && this.screen !== 'dayend') return;
    if (this.sim.weather === 'rain' && !this.rainFx) {
      this.rainFx = this.fx.spawn('rain', {});
    } else if (this.sim.weather !== 'rain' && this.rainFx) {
      this.rainFx.stop(); this.rainFx = null;
    }
    if (this.sim.weather === 'sunny' && !this.sunFx) {
      this.sunFx = this.fx.spawn('godRays', {});
    } else if (this.sim.weather !== 'sunny' && this.sunFx) {
      this.sunFx.stop(); this.sunFx = null;
    }
    this.audio.setRain(this.sim.weather === 'rain');
  }

  bindInput() {
    const cv = this.canvas;
    cv.style.touchAction = 'none';
    cv.addEventListener('pointerdown', (e) => {
      this.audio.unlock();
      const p = this.renderer.toLogical(e);
      const b = this.renderer.hitButton(p);
      if (this.encyOpen) {
        if (b && b.id === 'close') { this.encyOpen = false; this.audio.play('click1'); }
        return;
      }
      if ((!b || b.id === 'unit') && this.sel && !this.tut) {
        const cell = this.renderer.cellAt(p.x, p.y);
        const sd = cell && SLOTS.find((s) => s.gx === cell.gx && s.gy === cell.gy);
        if (sd && !(b && b.data === this.sel)) this.selSlot = sd.id;
        else if (!b) { this.sel = null; this.selSlot = null; }
        if (!b) return;
      }
      if (!b) return;
      if (b.id === 'tray' || b.id === 'unit') {
        this.press = { kind: b.id, unitId: b.data, x: p.x, y: p.y, t: performance.now(), holdShown: false };
      } else {
        this.onButton(b);
      }
    });
    cv.addEventListener('pointermove', (e) => {
      if (!this.press) return;
      const p = this.renderer.toLogical(e);
      const dx = p.x - this.press.x, dy = p.y - this.press.y;
      if (!this.drag && Math.hypot(dx, dy) > 12) {
        this.drag = { unitId: this.press.unitId, x: p.x, y: p.y };
      }
      if (this.drag) { this.drag.x = p.x; this.drag.y = p.y; }
    });
    cv.addEventListener('pointerup', (e) => {
      const p = this.renderer.toLogical(e);
      if (this.drag) {
        this.dropUnit(this.drag.unitId, p);
        this.drag = null;
      } else if (this.press) {
        const held = performance.now() - this.press.t;
        if (held < 500) {
          this.sim.poke(this.press.unitId);
          const id = this.press.unitId;
          if (this.press.kind === 'tray') { this.sel = this.sel === id ? null : id; this.selSlot = null; }
          else if (this.sel === id) { this.sel = null; this.selSlot = null; }
          else if (!this.sel) { this.sel = id; this.selSlot = null; }
        }
        // 길게 누르기 정보는 홀드 중 이미 표시
      }
      this.press = null;
    });
    cv.addEventListener('pointercancel', () => { this.drag = null; this.press = null; });
  }

  dropUnit(unitId, p) {
    const cell = this.renderer.cellAt(p.x, p.y);
    if (cell) {
      const slot = SLOTS.find((s) => s.gx === cell.gx && s.gy === cell.gy);
      if (slot) { this.sim.swap(unitId, slot.id); return; }
    }
    // 트레이 영역에 놓으면 배치 해제
    this.sim.place(unitId, null);
  }

  onButton(b) {
    const A = this.audio;
    if (b.id === 'start') {
      this.screen = 'game';
      this.maybeStartTut();
      A.play('click1');
    } else if (b.id === 'tutskip' || b.id === 'tutok') {
      this.finishTut();
      A.play('click1');
    } else if (b.id === 'ency') {
      this.encyOpen = true;
      A.play('click1');
    } else if (b.id === 'mute') {
      this.save.muted = !this.save.muted;
      A.setMuted(this.save.muted);
      this.persist();
    } else if (b.id === 'speed') {
      this.ui.speed = this.ui.speed > 1 ? 1 : 2;
      A.play('click1');
    } else if (b.id === 'endday') {
      // t를 dayLength로만 설정하면 update()의 조기 return에 막혀 하루가 끝나지 않으므로 직접 종료
      if (this.screen === 'game') this.sim.endDay();
    } else if (b.id === 'nextday') {
      A.play('click1');
      const more = this.sim.nextDay();
      if (more) this.screen = 'game';
    } else if (b.id === 'restart') {
      this.sim.resetSeason();
      this.screen = 'game';
      this.maybeStartTut();
      A.play('click1');
    }
  }

  loop(now) {
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    this.renderer.time += dt;
    const R = this.renderer;

    if (this.screen === 'game') {
      this.sim.update(dt * this.ui.speed);
      this.syncWeatherFx();
      if (this.tut) {
        this.tut.t += dt;
        if (this.tut.step === 1 && this.tut.t > 25) { this.tut.step = 2; this.tut.t = 0; }
        else if (this.tut.step === 2 && this.tut.t > 9) { this.tut.step = 3; this.tut.t = 0; }
      }
    }
    this.fx.update(dt);
    this.ui.goalTotal = this.sim.totalSales + (this.screen === 'dayend' ? 0 : this.sim.daySales);
    this.ui.tutActive = !!this.tut;
    if (this.screen !== 'game' || this.tut) { this.sel = null; this.selSlot = null; }
    const gu = this.drag ? this.drag.unitId : this.sel;
    if (gu) {
      let hs = this.selSlot;
      if (this.drag) {
        const cell = this.renderer.cellAt(this.drag.x, this.drag.y);
        const sd = cell && SLOTS.find((q) => q.gx === cell.gx && q.gy === cell.gy);
        hs = sd ? sd.id : null;
      }
      this.ui.guide = { unitId: gu, slotId: hs, dragging: !!this.drag };
    } else this.ui.guide = null;

    if (this.screen === 'title') R.drawTitle(this.sim, this.save);
    else if (this.screen === 'game') R.drawGame(this.sim, this.save, this.drag, this.ui);
    else if (this.screen === 'dayend') { R.drawGame(this.sim, this.save, null, this.ui); R.drawDayEnd(this.sim, this.dayInfo); }
    else if (this.screen === 'seasonend') R.drawSeasonEnd(this.sim, this.save);

    this.drawFx(R);
    if (this.screen === 'game' && this.tut) R.drawTutorial(this.tut, this.sim);
    if (this.encyOpen) R.drawEncy(this.sim, this.save);
    this.drawHoldInfo(R);
    requestAnimationFrame((t) => this.loop(t));
  }

  // 날씨 이펙트: 필드/유닛 위, HUD·트레이·버튼 아래에 그려서 UI를 가리지 않게 한다
  drawWeatherFx(R) {
    for (const f of this.fx.list) {
      if (f === this.rainFx) f.drawOn(R.ctx, R.lw / 2, R.lh - 20, this.rainScale(), 0.85);
      else if (f === this.sunFx) f.drawOn(R.ctx, R.lw / 2, R.lh - 20, this.rainScale(), 0.6);
    }
  }

  rainScale() {
    return Math.max(this.renderer.lw / 320, this.renderer.lh / 180);
  }

  drawFx(R) {
    for (const f of this.fx.list) {
      if (f === this.rainFx || f === this.sunFx) continue; // 날씨 이펙트는 UI 뒤(drawWeatherFx)에서 그림
      const tag = this.fxTag(f);
      if (tag) f.drawOn(R.ctx, tag.x, tag.y, tag.s);
    }
  }
  fxTag(f) {
    // 스폰 순서대로 태그 매칭
    if (!this._fxQueue) this._fxQueue = [];
    if (!f._tagged) {
      f._tagged = true;
      if (this._lastFx) { f._tag = this._lastFx; this._lastFx = null; }
    }
    return f._tag;
  }

  drawHoldInfo(R) {
    if (!this.press || this.drag) return;
    const held = performance.now() - this.press.t;
    if (held < 500) return;
    const u = this.sim.units.find((x) => x.id === this.press.unitId);
    if (!u) return;
    const w = 300, h = 96;
    const x = Math.min(Math.max(12, this.press.x - w / 2), R.lw - w - 12);
    const y = Math.max(12, this.press.y - h - 20);
    R.rrect(x, y, w, h, 8, 'rgba(15,22,32,0.95)', '#ffd76a');
    R.text(`${u.name} (${u.species}) — ${u.quirk}`, x + w / 2, y + 10, 14, '#ffd76a', 'center', true);
    // 긴 설명 줄바꿈
    const words = u.quirkDesc;
    let line = '', ly = y + 34;
    for (const ch of words) {
      line += ch;
      if (line.length >= 26) { R.text(line, x + 12, ly, 11, '#dfe9f5'); ly += 15; line = ''; }
    }
    if (line) R.text(line, x + 12, ly, 11, '#dfe9f5');
  }
}

function boot() {
  const img = new Image();
  img.onload = () => { window.SPRITES_IMG = img; new Game(); };
  img.src = 'assets/sprites.png';
}
document.fonts.ready.then(boot);
