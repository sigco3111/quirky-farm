// 렌더러: 세로(440×880) / 가로(1280×720) 두 레이아웃
import { COLS, STAGES, SHOP, RULES, shopCost, animalInfo, MAX_PLOTS } from './data.js';
import { SPRITES } from './sprites.js';

const STAGE_COLOR = ['#8a5a3b', '#3b6f8a', '#5f8a3b', '#b8862f'];

export class Renderer {
  constructor(canvas, img) {
    this.canvas = canvas; this.ctx = canvas.getContext('2d'); this.img = img;
    this.buttons = []; this.time = 0;
  }
  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.portrait = h >= w;
    const lw = this.portrait ? 440 : 1280, lh = this.portrait ? 880 : 720;
    const scale = Math.min(w / lw, h / lh);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(lw * scale * dpr);
    this.canvas.height = Math.round(lh * scale * dpr);
    this.canvas.style.width = `${Math.round(lw * scale)}px`;
    this.canvas.style.height = `${Math.round(lh * scale)}px`;
    this.scale = scale * dpr; this.lw = lw; this.lh = lh;
  }
  toLogical(e) {
    const b = this.canvas.getBoundingClientRect();
    return { x: (e.clientX - b.left) * this.lw / b.width, y: (e.clientY - b.top) * this.lh / b.height };
  }
  // ---- 레이아웃 ----
  plotRect(i, n) {
    const rows = Math.ceil(n / COLS);
    let cw, ch, gap, x0, y0;
    if (this.portrait) {
      cw = 120; ch = rows > 3 ? 96 : 104; gap = 8;
      x0 = (this.lw - (COLS * cw + (COLS - 1) * gap)) / 2;
      const areaTop = 122, areaH = 440;
      y0 = areaTop + (areaH - (rows * ch + (rows - 1) * gap)) / 2;
    } else {
      cw = 170; ch = 120; gap = 10;
      x0 = 50;
      const areaTop = 100, areaH = 560;
      y0 = areaTop + (areaH - (rows * ch + (rows - 1) * gap)) / 2;
    }
    const r = Math.floor(i / COLS), c = i % COLS;
    return { x: x0 + c * (cw + gap), y: y0 + r * (ch + gap), w: cw, h: ch };
  }
  trayRect(i) {
    if (this.portrait) {
      const cw = 98, ch = 66, gap = 6, x0 = (this.lw - (4 * cw + 3 * gap)) / 2;
      return { x: x0 + (i % 4) * (cw + gap), y: 600 + Math.floor(i / 4) * (ch + 6), w: cw, h: ch };
    }
    const cw = 112, ch = 70, gap = 8;
    return { x: 640 + (i % 5) * (cw + gap), y: 110 + Math.floor(i / 5) * (ch + 8), w: cw, h: ch };
  }
  trayArea() {
    return this.portrait ? { x: 0, y: 590, w: this.lw, h: 230 } : { x: 630, y: 100, w: 640, h: 330 };
  }
  // ---- 기본 도구 ----
  font(px, bold = false) { return `${px}px ${bold ? 'Galmuri11-Bold' : 'Galmuri11'}, monospace`; }
  text(s, x, y, px = 14, color = '#fff', align = 'left', bold = false) {
    const c = this.ctx; c.font = this.font(px, bold); c.fillStyle = color; c.textAlign = align; c.textBaseline = 'top';
    c.fillText(s, x, y);
  }
  wrapText(s, x, y, maxW, px, color, lh, align = 'left') {
    const c = this.ctx; c.font = this.font(px);
    let line = '', yy = y;
    for (const ch of s) {
      if (ch === '\n' || c.measureText(line + ch).width > maxW) { this.text(line, x, yy, px, color, align); yy += lh; line = ch === '\n' ? '' : ch; }
      else line += ch;
    }
    if (line) { this.text(line, x, yy, px, color, align); yy += lh; }
    return yy;
  }
  sprite(name, cx, cy, size, rare = false, flip = false) {
    const p = SPRITES[name]; if (!p) return;
    const c = this.ctx; c.save(); c.imageSmoothingEnabled = false;
    if (rare && 'filter' in c) c.filter = 'hue-rotate(35deg) saturate(1.8) brightness(1.15)';
    if (flip) { c.translate(cx, 0); c.scale(-1, 1); c.translate(-cx, 0); }
    c.drawImage(this.img, p[0] * 16, p[1] * 16, 16, 16, cx - size / 2, cy - size / 2, size, size);
    c.restore();
  }
  rrect(x, y, w, h, r, fill, stroke = null, lw = 2) {
    const c = this.ctx; c.beginPath(); c.roundRect(x, y, w, h, r);
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw; c.stroke(); }
  }
  star(cx, cy, r, on) {
    const c = this.ctx; c.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r;
      c.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
    }
    c.closePath(); c.fillStyle = on ? '#ffd76a' : '#3a4452'; c.fill();
    c.strokeStyle = on ? '#b8862f' : '#242c36'; c.lineWidth = 2; c.stroke();
  }
  button(id, x, y, w, h, label, o = {}) {
    this.rrect(x, y, w, h, 6, o.bg || '#3a4a5a', o.border || '#6a8aaa');
    this.text(label, x + w / 2, y + h / 2 - (o.px || 14) / 2, o.px || 14, o.color || '#fff', 'center', true);
    this.buttons.push({ id, x, y, w, h, data: o.data });
  }
  hitButton(p) {
    for (let i = this.buttons.length - 1; i >= 0; i--) {
      const b = this.buttons[i];
      if (p.x >= b.x && p.x < b.x + b.w && p.y >= b.y && p.y < b.y + b.h) return b;
    }
    return null;
  }
  begin() {
    const c = this.ctx; c.setTransform(this.scale, 0, 0, this.scale, 0, 0);
    c.clearRect(0, 0, this.lw, this.lh);
    this.buttons = [];
  }
  bg() {
    const c = this.ctx;
    const g = c.createLinearGradient(0, 0, 0, this.lh);
    g.addColorStop(0, '#79b5d8'); g.addColorStop(0.18, '#a8d58a'); g.addColorStop(1, '#6f9a52');
    c.fillStyle = g; c.fillRect(0, 0, this.lw, this.lh);
    c.fillStyle = 'rgba(0,0,0,0.12)';
    for (let i = 0; i < 40; i++) c.fillRect((i * 97) % this.lw, 120 + (i * 53) % (this.lh - 130), 3, 3);
  }

  // ---- 화면: 플레이 ----
  hud(sim, ui) {
    const c = this.ctx, g = sim.goals(), w = this.lw;
    c.fillStyle = 'rgba(20,28,38,0.88)'; c.fillRect(0, 0, w, this.portrait ? 112 : 92);
    this.text(`시즌 ${sim.season}  ${sim.round}/${RULES.roundsPerSeason}판`, 14, 10, 14, '#dfe9f5', 'left', true);
    this.text(`${sim.crop().name} ${sim.crop().price}G`, 14, 30, 12, '#b9c8d8');
    this.text(`${Math.ceil(sim.timeLeft)}초`, w - 14, 8, 24, sim.timeLeft < 10 ? '#ff8a7a' : '#fff', 'right', true);
    this.text(`${sim.coins}G`, w / 2, 8, 28, '#ffd76a', 'center', true);
    // 목표 진행 바 (별 3칸)
    const bx = 14, bw = w - 28, by = this.portrait ? 62 : 44, bh = 16;
    this.rrect(bx, by, bw, bh, 8, '#27313d');
    const pr = Math.min(1, sim.coins / g[2]);
    if (pr > 0) this.rrect(bx, by, Math.max(bh, bw * pr), bh, 8, '#ffd76a');
    g.forEach((v, i) => {
      const x = bx + bw * v / g[2];
      c.fillStyle = 'rgba(0,0,0,0.35)'; c.fillRect(x - 1, by, 2, bh);
      this.star(x - (i === 2 ? 12 : 0), by + bh + 14, 9, sim.coins >= v);
      this.text(`${v}`, x - (i === 2 ? 12 : 0), by + bh + 25, 11, '#b9c8d8', 'center');
    });
  }
  plots(sim, ui) {
    const c = this.ctx, n = sim.plots.length, crop = sim.crop().id;
    for (let i = 0; i < n; i++) {
      const p = sim.plots[i], r = this.plotRect(i, n), st = STAGES[p.stage];
      const hot = ui.dragOver === i;
      this.rrect(r.x, r.y, r.w, r.h, 8, '#6b4a2f', hot ? '#fff' : '#3d2a19', hot ? 3 : 2);
      this.rrect(r.x + 5, r.y + 5, r.w - 10, r.h - 10, 6, '#8a6340');
      // 작물 스프라이트
      const sp = p.stage === 0 ? null : p.stage === 1 ? 'sprout' : p.stage === 2 ? 'mid' : 'mature';
      if (sp) this.sprite(`${crop}_${sp}`, r.x + r.w - 30, r.y + r.h / 2 - 8, 44);
      else this.text('빈 밭', r.x + r.w - 30, r.y + r.h / 2 - 14, 12, '#d9b78e', 'center');
      // 단계 라벨 + 진행 바
      this.text(!p.a && st.work ? '대기 중' : st.label, r.x + r.w / 2, r.y + r.h - 27, 11, '#fff', 'center');
      this.rrect(r.x + 10, r.y + r.h - 14, r.w - 20, 7, 3, '#2a1c10');
      if (p.p > 0.01) this.rrect(r.x + 10, r.y + r.h - 14, Math.max(7, (r.w - 20) * Math.min(1, p.p)), 7, 3, STAGE_COLOR[p.stage] === '#8a5a3b' ? '#e0a060' : '#9fd36a');
      if (!p.a && st.work) {
        this.text('동물을 놓아요', r.x + r.w / 2, r.y + 8, 11, '#ffe3a8', 'center');
      }
    }
  }
  animalDraw(a, x, y, size, t, working = false) {
    const bob = working ? Math.sin(t * 8 + a.bob) * 3 : Math.sin(t * 2 + a.bob) * 1.5;
    this.sprite(a.sprite, x, y + bob, size, a.rare);
    if (a.rare) this.star(x + size / 2 - 4, y - size / 2 + 6, 6, true);
  }
  tray(sim, ui) {
    const area = this.trayArea();
    this.rrect(area.x + (this.portrait ? 10 : 0), area.y, area.w - (this.portrait ? 20 : 0), area.h, 10, 'rgba(20,28,38,0.45)');
    this.text('일꾼 대기석 (끌어서 밭에 놓기)', area.x + (this.portrait ? 24 : 14), area.y - 16 + (this.portrait ? 0 : 0), 11, '#e8f0f8');
    let k = 0;
    for (const a of sim.animals) {
      const r = this.trayRect(k++);
      const sel = ui.selected === a;
      const placed = a.plot >= 0;
      this.rrect(r.x, r.y, r.w, r.h, 8, placed ? '#34414f' : '#475a6e', sel ? '#ffd76a' : '#6a8aaa', sel ? 3 : 2);
      a.trayX = r.x + 26; a.trayY = r.y + r.h / 2;
      this.text(a.name, r.x + 50, r.y + 8, a.rare ? 10 : 12, a.rare ? '#ffd76a' : '#fff', 'left', true);
      this.wrapText(placed ? '밭에서 일하는 중' : a.hint, r.x + 50, r.y + 25, r.w - 52, 10, placed ? '#8fa0b2' : '#cfe0f0', 12);
      a.trayRect = r;
    }
  }
  animalsLayer(sim, ui, dt) {
    for (const a of sim.animals) {
      let tx, ty;
      if (a.plot >= 0) {
        const r = this.plotRect(a.plot, sim.plots.length); tx = r.x + 34; ty = r.y + r.h / 2 - 12;
      } else { tx = a.trayX; ty = a.trayY; }
      if (a.vx == null) { a.vx = tx; a.vy = ty; }
      const k = Math.min(1, dt * 9);
      a.vx += (tx - a.vx) * k; a.vy += (ty - a.vy) * k;
      if (ui.drag && ui.drag.a === a) continue;
      const moving = Math.hypot(tx - a.vx, ty - a.vy) > 3;
      const working = a.plot >= 0 && sim.plots[a.plot] && STAGES[sim.plots[a.plot].stage].work > 0 && sim.phase === 'play' && !moving;
      this.animalDraw(a, a.vx, a.vy, a.plot >= 0 ? 46 : 40, this.time, working);
    }
    if (ui.drag && ui.drag.moved) this.animalDraw(ui.drag.a, ui.drag.x, ui.drag.y - 12, 60, this.time, true);
  }
  controls(sim, ui) {
    const y = this.portrait ? 826 : 664, w = this.portrait ? 132 : 150, gap = this.portrait ? 12 : 12;
    const x0 = this.portrait ? 14 : 640;
    this.button('auto', x0, y, w, 40, sim.auto ? '자동 배치 ON' : '자동 배치 OFF', { bg: sim.auto ? '#2f6f4a' : '#4a4f58', border: sim.auto ? '#7bd49a' : '#7a8490' });
    const sp = ui.speed;
    this.button('speed', x0 + w + gap, y, w, 40, sp === 0 ? '일시정지 x0' : `속도 x${sp}`);
    this.button('home', x0 + (w + gap) * 2, y, this.portrait ? 440 - 28 - (w + gap) * 2 : 100, 40, '나가기');
  }
  // ---- 튜토리얼 ----
  coach(tut, sim) {
    const steps = [
      { t: '① 끌어놓기', b: '아래 동물 카드를 꾹 눌러 빈 밭으로 끌어 놓으세요. 동물이 알아서 심고, 물 주고, 수확해요!' },
      { t: '② 자동 배치', b: '"자동 배치"를 켜 두면 남는 동물을 알아서 밭에 보내요. 구경만 해도 한 판이 진행돼요.' },
      { t: '③ 별 목표', b: `90초 동안 코인을 모으세요. ${sim.goals()[0]} / ${sim.goals()[1]} / ${sim.goals()[2]}G를 넘으면 별 1 / 2 / 3개!` },
    ];
    const s = steps[tut.step]; if (!s) return;
    const w = this.lw - 40, x = 20, y = this.portrait ? 474 : 440, h = 108;
    this.rrect(x, y, w, h, 10, 'rgba(12,18,28,0.95)', '#ffd76a');
    this.text(s.t, x + 16, y + 10, 15, '#ffd76a', 'left', true);
    this.wrapText(s.b, x + 16, y + 34, w - 32, 12, '#e8f0f8', 17);
    if (tut.step > 0) this.button('tut_next', x + w - 116, y + h - 36, 100, 30, tut.step === 2 ? '시작!' : '다음', { bg: '#ffd76a', border: '#b8862f', color: '#2a1c10' });
    this.button('tut_skip', x + 16, y + h - 36, 90, 30, '건너뛰기', { bg: '#3a4452', border: '#6a7686', px: 12 });
    // 손가락 애니메이션 (1단계: 대기석 → 빈 밭)
    if (tut.step === 0 && sim.animals[0] && sim.animals[0].trayRect) {
      const a = sim.animals[0].trayRect, p = this.plotRect(0, sim.plots.length);
      const ph = (this.time % 1.8) / 1.8, e = ph < 0.2 ? 0 : ph > 0.85 ? 1 : (ph - 0.2) / 0.65;
      const fx = a.x + a.w / 2 + (p.x + p.w / 2 - a.x - a.w / 2) * e, fy = a.y + a.h / 2 + (p.y + p.h / 2 - a.y - a.h / 2) * e;
      this.ctx.fillStyle = 'rgba(255,255,255,0.85)'; this.ctx.beginPath(); this.ctx.arc(fx, fy, 14, 0, 7); this.ctx.fill();
      this.ctx.strokeStyle = '#ffd76a'; this.ctx.lineWidth = 3; this.ctx.stroke();
    }
  }

  // ---- 화면: 타이틀 ----
  title(sim, save) {
    const c = this.ctx, cx = this.lw / 2;
    this.bg();
    const top = this.portrait ? 120 : 70;
    this.text('제멋대로 농장', cx, top, 38, '#fff', 'center', true);
    this.text('동물 일꾼을 밭에 놓고 별을 모으세요', cx, top + 52, 14, '#2a3b22', 'center');
    const names = ['goat', 'turtle', 'chicken', 'duck', 'cow', 'sheep'];
    names.forEach((n, i) => this.sprite(n, cx + (i - 2.5) * 62, top + 130 + Math.sin(this.time * 3 + i) * 4, 48));
    const y = top + 200;
    this.rrect(cx - 170, y, 340, 150, 10, 'rgba(20,28,38,0.7)');
    this.text(`시즌 ${save.season} · ${save.round}/${RULES.roundsPerSeason}판`, cx, y + 14, 18, '#fff', 'center', true);
    this.text(`이번 시즌 작물  ${sim.crop().name}`, cx, y + 44, 13, '#b9c8d8', 'center');
    const g = sim.goals();
    this.text(`별 목표  ${g[0]} / ${g[1]} / ${g[2]}G`, cx, y + 66, 13, '#ffd76a', 'center');
    this.text(`보유 별 ${sim.starsAvail()}   동물 ${save.animals.length}마리   밭 ${save.plots}칸`, cx, y + 92, 13, '#dfe9f5', 'center');
    this.text(`최고 기록 ${save.best}G`, cx, y + 116, 12, '#8fa0b2', 'center');
    this.button('play', cx - 120, y + 176, 240, 54, '이어서 한 판!', { px: 20, bg: '#2f8a4a', border: '#8ee3a6' });
    this.button('shop', cx - 120, y + 244, 114, 44, '별 상점', { bg: '#6a4f8a', border: '#b49ad8' });
    this.button('mute', cx + 6, y + 244, 114, 44, save.muted ? '소리 OFF' : '소리 ON');
  }

  // ---- 화면: 결과 ----
  result(sim, ui) {
    const r = sim.result, cx = this.lw / 2;
    this.bg();
    this.rrect(cx - 200, 40, 400, this.portrait ? 560 : 600, 12, 'rgba(14,20,30,0.9)', '#6a8aaa');
    let y = 60;
    this.text(r.seasonDone ? `시즌 ${r.season} 마지막 판 끝!` : `시즌 ${r.season} · ${r.round}판 끝!`, cx, y, 20, '#fff', 'center', true);
    y += 50;
    for (let i = 0; i < 3; i++) this.star(cx + (i - 1) * 64, y + 26, 26, i < r.stars);
    y += 70;
    this.text(`${r.coins}G`, cx, y, 30, '#ffd76a', 'center', true);
    y += 40;
    this.text(`목표 ${sim.goals().join(' / ')}G · 별 +${r.stars}`, cx, y, 12, '#b9c8d8', 'center');
    y += 28;
    if (r.firstClear) { this.text('농장 완성! 다음 시즌은 목표가 30% 높아져요', cx, y, 13, '#8ee3a6', 'center', true); y += 26; }
    else if (r.seasonDone) { this.text('다음 시즌: 작물이 바뀌고 목표 +30%', cx, y, 13, '#8ee3a6', 'center'); y += 26; }
    y += 6;
    if (!ui.picked) {
      this.text('보상을 하나 고르세요', cx, y, 15, '#fff', 'center', true); y += 30;
      ui.opts.forEach((o, i) => {
        const h = 74, x = cx - 176, w = 352;
        this.rrect(x, y, w, h, 8, '#33475c', '#8ab0d8');
        if (o.type === 'animal') {
          const a = animalInfo(o.id);
          this.sprite(a.sprite, x + 40, y + h / 2, 46, a.rare);
          this.text(`${a.name} 영입${a.rare ? ' (희귀)' : ''}`, x + 80, y + 12, 15, '#fff', 'left', true);
          this.text(a.hint, x + 80, y + 38, 12, '#cfe0f0');
        } else {
          this.sprite('fence', x + 40, y + h / 2, 40);
          this.text('밭 +2칸', x + 80, y + 12, 15, '#fff', 'left', true);
          this.text('동물이 밭보다 많아지면 효과가 커요', x + 80, y + 38, 12, '#cfe0f0');
        }
        this.buttons.push({ id: 'reward', x, y, w, h, data: i });
        y += h + 10;
      });
      if (ui.tutHint) this.text('보상은 한 번에 하나만 고를 수 있어요', cx, y, 11, '#ffd76a', 'center');
    } else {
      this.text(ui.pickedText, cx, y + 10, 15, '#8ee3a6', 'center', true); y += 50;
      this.text(`보유 별 ${sim.starsAvail()}`, cx, y, 13, '#ffd76a', 'center'); y += 36;
      this.button('shop', cx - 150, y, 140, 46, '별 상점', { bg: '#6a4f8a', border: '#b49ad8' });
      this.button('next', cx + 10, y, 140, 46, '다음 판!', { bg: '#2f8a4a', border: '#8ee3a6', px: 16 });
    }
  }

  // ---- 화면: 별 상점 ----
  shop(sim) {
    const cx = this.lw / 2;
    this.bg();
    this.rrect(cx - 200, 30, 400, this.portrait ? 820 : 660, 12, 'rgba(14,20,30,0.92)', '#b49ad8');
    this.text('별 상점', cx, 48, 24, '#fff', 'center', true);
    this.text(`보유 별 ${sim.starsAvail()}`, cx, 84, 16, '#ffd76a', 'center', true);
    let y = 120;
    for (const it of SHOP) {
      const lv = sim.lv(it.id), maxed = it.max && lv >= it.max, cost = shopCost(it, lv);
      this.rrect(cx - 180, y, 360, 100, 8, '#2b3645', '#4a5a70');
      this.text(`${it.name}  Lv.${lv}${it.max ? '/' + it.max : ''}`, cx - 166, y + 10, 15, '#fff', 'left', true);
      this.text(it.desc, cx - 166, y + 36, 12, '#cfe0f0');
      this.text(it.max ? '' : '상한 없음', cx - 166, y + 56, 11, '#8fa0b2');
      const can = !maxed && sim.starsAvail() >= cost;
      this.button(can ? 'buy' : 'nobuy', cx + 50, y + 54, 120, 36, maxed ? '최대' : `별 ${cost}개`, { data: it.id, bg: can ? '#6a4f8a' : '#3a4452', border: can ? '#b49ad8' : '#555e6a', color: can ? '#fff' : '#8a94a2', px: 13 });
      y += 112;
    }
    this.button('shop_back', cx - 100, y + 8, 200, 46, '돌아가기', { px: 16 });
  }
}
