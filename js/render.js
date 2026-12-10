// 렌더러: 세로(440×880) / 가로(1280×720) 두 레이아웃. 논리 격자 4×6을 화면에 맞게 변환.
import { GRID_W, GRID_H, SLOTS, STATIONS, ST_ORDER, CROPS, CROP_SPRITE, UNITS, CHEMS, WEATHERS, POND, TROUGH, CART, GRASS_CELLS, RULES } from './data.js';
import { SPRITES } from './sprites.js';
import { evalAll, summaryOf } from './guide.js';

// 스테이션 색상: 어두운 셀 위에서 읽히도록 밝은 톤
const ST_COLOR = { sow: '#e8a05c', water: '#6ec0f0', guard: '#c0dc5e', harvest: '#f0c84e', haul: '#e08ad0' };

// 첫 플레이 안내(코치 마크) 단계
const TUT = [
  { key: 'place_first', title: '① 일꾼 배치하기', body: '' }, // 본문은 동물 이름을 넣어 동적 생성
  { key: 'place_more', title: '② 더 배치하기', body: '작물은 아래 순서대로 자라요. 번호가 빛나는 빈 슬롯에 일꾼을 배치해 보세요!', legend: true },
  { key: 'watch', title: '③ 관찰 & 깨우기', body: '이제 관찰만 하면 돼요! 잠들거나 이탈한 일꾼은 탭해서 깨우고, 버릇 설명은 길게 눌러 보세요.' },
  { key: 'goal', title: '④ 시즌 목표', body: `하루가 끝나면 자동 정산! 5일간 ${RULES.goals[1].toLocaleString()}G 이상 팔면 풍작, ${RULES.goals[0].toLocaleString()}G 이상이면 대박!` },
];

export class Renderer {
  constructor(canvas, spritesImg) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.img = spritesImg;
    this.buttons = [];   // {id, x, y, w, h} — 매 프레임 재구성
    this.time = 0;
  }

  // 화면 크기에 맞춰 모드/스케일 결정
  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.portrait = h >= w;
    const lw = this.portrait ? 440 : 1280;
    const lh = this.portrait ? 880 : 720;
    const scale = Math.min(w / lw, h / lh);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(lw * scale * dpr);
    this.canvas.height = Math.round(lh * scale * dpr);
    this.canvas.style.width = `${Math.round(lw * scale)}px`;
    this.canvas.style.height = `${Math.round(lh * scale)}px`;
    this.scale = scale * dpr;
    this.lw = lw; this.lh = lh;
    // 격자 레이아웃
    if (this.portrait) {
      this.cell = 88; this.gap = 6;
      this.gridX = Math.round((lw - (GRID_W * this.cell + (GRID_W - 1) * this.gap)) / 2);
      this.gridY = 96;
    } else {
      this.cell = 104; this.gap = 8;
      this.gridX = 320;
      this.gridY = Math.round((lh - (GRID_H * this.cell + (GRID_H - 1) * this.gap)) / 2) + 40;
    }
  }

  // 논리 좌표 → 화면 셀 rect
  cellRect(gx, gy) {
    let c = gx, r = gy;
    if (!this.portrait) { c = gy; r = GRID_W - 1 - gx; }  // 90° 회전
    const x = this.gridX + c * (this.cell + this.gap);
    const y = this.gridY + r * (this.cell + this.gap);
    return { x, y, w: this.cell, h: this.cell };
  }
  // 화면 좌표(논리 px) → 논리 셀
  cellAt(px, py) {
    for (let gy = 0; gy < GRID_H; gy++) for (let gx = 0; gx < GRID_W; gx++) {
      const r = this.cellRect(gx, gy);
      if (px >= r.x && px < r.x + r.w && py >= r.y && py < r.y + r.h) return { gx, gy };
    }
    return null;
  }
  toLogical(e) {
    const b = this.canvas.getBoundingClientRect();
    return { x: (e.clientX - b.left) * this.lw / b.width, y: (e.clientY - b.top) * this.lh / b.height };
  }

  font(px, bold = false) { return `${px}px ${bold ? 'Galmuri11-Bold' : 'Galmuri11'}, monospace`; }
  wrap(s, maxChars) {
    const out = []; let line = '';
    for (const ch of s) { line += ch; if (line.length >= maxChars) { out.push(line); line = ''; } }
    if (line) out.push(line);
    return out;
  }
  text(s, x, y, px = 14, color = '#fff', align = 'left', bold = false) {
    const c = this.ctx;
    c.font = this.font(px, bold);
    c.fillStyle = color;
    c.textAlign = align;
    c.textBaseline = 'top';
    c.fillText(s, x, y);
  }
  sprite(name, x, y, scale = 3) {
    const p = SPRITES[name];
    if (!p) return;
    const c = this.ctx;
    c.imageSmoothingEnabled = false;
    c.drawImage(this.img, p[0] * 16, p[1] * 16, 16, 16, x, y, 16 * scale, 16 * scale);
  }
  rrect(x, y, w, h, r, fill, stroke = null) {
    const c = this.ctx;
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = 2; c.stroke(); }
  }
  button(id, x, y, w, h, label, opts = {}) {
    this.rrect(x, y, w, h, 6, opts.bg || '#3a4a5a', opts.border || '#6a8aaa');
    this.text(label, x + w / 2, y + h / 2 - (opts.px || 14) / 2 - 1, opts.px || 14, opts.color || '#fff', 'center', true);
    this.buttons.push({ id, x, y, w, h, data: opts.data });
  }
  hitButton(p) {
    // 나중에 그린 버튼이 시각적으로 위에 있으므로 뒤에서부터 검사한다
    // (트레이 카드 위에 겹쳐 그린 하단 버튼이 트레이에 가려지지 않게)
    for (let i = this.buttons.length - 1; i >= 0; i--) {
      const b = this.buttons[i];
      if (p.x >= b.x && p.x < b.x + b.w && p.y >= b.y && p.y < b.y + b.h) return b;
    }
    return null;
  }

  bg(sim) {
    const c = this.ctx;
    c.setTransform(this.scale, 0, 0, this.scale, 0, 0);
    const sky = { sunny: '#79b5d8', cloudy: '#8d9aa5', rain: '#5d6d7e', heat: '#d8a079' }[sim.weather] || '#79b5d8';
    const g = c.createLinearGradient(0, 0, 0, this.lh);
    g.addColorStop(0, sky);
    g.addColorStop(1, '#3d5a3d');
    c.fillStyle = g;
    c.fillRect(0, 0, this.lw, this.lh);
    if (sim.weather === 'heat') { c.fillStyle = 'rgba(255,180,80,0.12)'; c.fillRect(0, 0, this.lw, this.lh); }
  }

  // 스테이션 라벨 칩: 흐름 번호 + 단축 글자, 어두운 배지 위 밝은 색
  slotLabel(r, s) {
    const idx = ST_ORDER.indexOf(s.st);
    const label = `${idx + 1}·${STATIONS[s.st].short}`;
    const px = 14;
    const c = this.ctx;
    c.font = this.font(px, true);
    const tw = Math.ceil(c.measureText(label).width);
    this.rrect(r.x + 4, r.y + 4, tw + 10, 20, 5, 'rgba(8,12,18,0.88)', ST_COLOR[s.st]);
    this.text(label, r.x + 9, r.y + 7, px, ST_COLOR[s.st], 'left', true);
  }

  // 대기 작물 아이콘: 크게 2개까지, 그 이상은 ×N 배지
  slotCrops(r, s, slot) {
    slot.in.slice(0, 2).forEach((crop, i) => {
      const spr = `${crop}_${CROP_SPRITE[s.st] || 'crate'}`;
      this.sprite(spr, r.x + r.w - 27 - i * 26, r.y + 4, 1.4);
    });
    if (slot.in.length > 2) {
      const cnt = `×${slot.in.length}`;
      const c = this.ctx;
      c.font = this.font(12, true);
      const cw = Math.ceil(c.measureText(cnt).width);
      this.rrect(r.x + r.w - cw - 14, r.y + 32, cw + 10, 17, 5, 'rgba(8,12,18,0.88)', '#ffd76a');
      this.text(cnt, r.x + r.w - cw - 9, r.y + 35, 12, '#ffd76a', 'left', true);
    }
  }

  drawCell(sim, s) {
    const r = this.cellRect(s.gx, s.gy);
    const slot = sim.slots[s.id];
    this.rrect(r.x, r.y, r.w, r.h, 8, 'rgba(30,40,30,0.55)', ST_COLOR[s.st]);
    this.slotLabel(r, s);
    if (!sim.unitOn(s.id)) this.slotCrops(r, s, slot); // 점유 슬롯은 유닛 위에 다시 그림
    // 진행 바
    const u = sim.unitOn(s.id);
    if (u && slot.prog > 0.02) {
      const bw = r.w - 12;
      this.rrect(r.x + 6, r.y + r.h - 10, bw, 5, 2, 'rgba(0,0,0,0.5)');
      this.rrect(r.x + 6, r.y + r.h - 10, bw * Math.min(1, slot.prog), 5, 2, '#7ddf6a');
    }
    return r;
  }

  drawUnit(sim, u, cx, cy, scale = 3.2, dragging = false) {
    const bob = (u.state === 'work' || u.state === 'tell') ? Math.sin(this.time * 6 + u.id.length) * 2 : 0;
    const sleepBob = u.state === 'sleep' ? Math.sin(this.time * 1.5) * 1.5 : 0;
    const y = cy + bob + sleepBob;
    const c = this.ctx;
    if (dragging) { c.save(); c.globalAlpha = 0.8; }
    this.sprite(u.sprite, cx - 8 * scale, y - 8 * scale, scale);
    // 상태 표시
    if (u.state === 'sleep') this.text('Zzz', cx + 6, y - 34, 15, '#aaccff', 'left', true);
    if (u.state === 'tell') {
      const msg = u.id === 'goat' ? '꼬리 파닥!' : '하품~';
      this.rrect(cx - 30, y - 46, 64, 18, 4, 'rgba(20,20,30,0.85)', '#ffd76a');
      this.text(msg, cx + 2, y - 43, 11, '#ffd76a', 'center');
    }
    if (u.state === 'wander') this.text('풀 뜯는 중', cx, y - 40, 11, '#9f9', 'center');
    if (u.state === 'pond') this.text('첨벙!', cx, y - 40, 11, '#9cf', 'center');
    if (u.state === 'brawl') this.text('💢', cx, y - 40, 16, '#fff', 'center');
    if (u.state === 'startled') this.text('!', cx, y - 42, 18, '#ff6a6a', 'center', true);
    // 하트
    if (u.hearts > 0 && !dragging) {
      for (let i = 0; i < u.hearts; i++) this.text('♥', cx - 8 * scale + i * 10, y + 8 * scale - 2, 10, '#ff7a9a');
    }
    if (dragging) c.restore();
  }

  chemLines(sim) {
    const c = this.ctx;
    c.save();
    c.setLineDash([6, 5]);
    c.lineWidth = 3;
    c.strokeStyle = 'rgba(255,215,106,0.9)';
    for (const id of Object.keys(sim.activeChems)) {
      const chem = sim.activeChems[id];
      const [a, b] = chem.pair;
      const sa = sim.slotOf(a), sb = sim.slotOf(b);
      if (!sa || !sb) continue;
      const ra = this.cellRect(sa.gx, sa.gy), rb = this.cellRect(sb.gx, sb.gy);
      c.beginPath();
      c.moveTo(ra.x + ra.w / 2, ra.y + ra.h / 2);
      c.lineTo(rb.x + rb.w / 2, rb.y + rb.h / 2);
      c.stroke();
      const mx = (ra.x + rb.x) / 2 + ra.w / 2, my = (ra.y + rb.y) / 2 + ra.h / 2;
      this.rrect(mx - 22, my - 14, 44, 24, 6, 'rgba(40,30,10,0.9)', '#ffd76a');
      this.text(chem.icon, mx, my - 9, 15, '#ffd76a', 'center');
    }
    c.restore();
  }

  hud(sim, save, ui) {
    const c = this.ctx;
    const shownTotal = (ui && ui.goalTotal != null) ? ui.goalTotal : sim.totalSales + sim.daySales;
    const rem = Math.max(0, RULES.dayLength - sim.t);
    const mm = String(Math.floor(rem / 60)).padStart(1, '0');
    const ss = String(Math.floor(rem % 60)).padStart(2, '0');
    if (this.portrait) {
      this.rrect(8, 8, this.lw - 16, 76, 10, 'rgba(15,25,35,0.75)');
      this.text(`${sim.day}일차`, 22, 18, 20, '#fff', 'left', true);
      this.text(`${mm}:${ss}`, 96, 20, 18, sim.chiefState === 'warn' ? '#ff6a6a' : '#cfe3ff');
      const w = WEATHERS[sim.weather];
      this.text(`${w.name}`, 170, 20, 16, '#ffe9a8');
      this.text(`${shownTotal}G`, this.lw - 22, 20, 18, '#ffd76a', 'right', true);
      this.text(`평판 ${'★'.repeat(sim.rep()) || '—'}`, 22, 48, 13, '#ffb0b0');
      this.text(`오늘 +${sim.daySales}G`, 130, 48, 13, '#b0ffb0');
      this.text(`내일 예보: ${WEATHERS[sim.forecast].name}`, this.lw - 22, 48, 12, '#aaccdd', 'right');
      // 이장님 경고
      if (sim.chiefState === 'warn') {
        const blink = Math.sin(this.time * 12) > 0;
        this.text('이장님 순찰 임박!', this.lw / 2, 86, 14, blink ? '#ff4a4a' : '#ffd76a', 'center', true);
      }
    } else {
      this.rrect(8, 8, 296, this.lh - 16, 10, 'rgba(15,25,35,0.75)');
      this.text(`${sim.day}일차  ${mm}:${ss}`, 24, 22, 22, '#fff', 'left', true);
      this.text(`날씨: ${WEATHERS[sim.weather].name}`, 24, 54, 15, '#ffe9a8');
      this.text(`내일 예보: ${WEATHERS[sim.forecast].name}`, 24, 76, 13, '#aaccdd');
      this.text(`총 판매 ${shownTotal}G`, 24, 100, 18, '#ffd76a', 'left', true);
      this.text(`오늘 +${sim.daySales}G`, 24, 124, 14, '#b0ffb0');
      this.text(`평판 ${'★'.repeat(sim.rep()) || '—'}`, 24, 146, 14, '#ffb0b0');
      if (sim.chiefState === 'warn') {
        const blink = Math.sin(this.time * 12) > 0;
        this.text('이장님 순찰 임박!', 24, 172, 15, blink ? '#ff4a4a' : '#ffd76a', 'left', true);
      }
    }
  }

  logPanel(sim, y0, h) {
    const lines = sim.journal.slice(-4);
    lines.forEach((l, i) => {
      const alpha = 0.5 + 0.5 * (i + 1) / lines.length;
      this.text(`${l.t} ${l.msg}`, 14, y0 + i * 18, 12, `rgba(230,240,255,${alpha})`);
    });
  }

  tray(sim, drag) {
    const n = sim.units.length;
    if (this.portrait) {
      const cw = 66, gap = 6, ch = 92;
      const x0 = Math.round((this.lw - (n * cw + (n - 1) * gap)) / 2);
      const y0 = this.lh - 134;
      this.text('농장 일꾼들 (드래그해서 배치 / 탭하면 깨우기)', this.lw / 2, y0 - 22, 12, '#dfe9f5', 'center');
      sim.units.forEach((u, i) => {
        const x = x0 + i * (cw + gap);
        const onGrid = u.slotId != null;
        this.rrect(x, y0, cw, ch, 8, onGrid ? 'rgba(40,60,45,0.85)' : 'rgba(30,42,58,0.9)', onGrid ? '#4a6a55' : '#5a7a9a');
        this.sprite(u.sprite, x + cw / 2 - 24, y0 + 5, 3);
        this.text(u.name, x + cw / 2, y0 + 55, 13, '#fff', 'center', true);
        this.text(u.quirk, x + cw / 2, y0 + 69, 10, '#ffd76a', 'center');
        this.text(u.quirkHint, x + cw / 2, y0 + 81, 9, '#9fc3e8', 'center');
        this.buttons.push({ id: 'tray', x, y: y0, w: cw, h: ch, data: u.id });
        u._trayRect = { x, y: y0, w: cw, h: ch };
      });
    } else {
      const x0 = this.lw - 168, y0 = 120;
      this.text('농장 일꾼들', x0 + 76, y0 - 26, 14, '#dfe9f5', 'center', true);
      sim.units.forEach((u, i) => {
        const x = x0 + (i % 2) * 80, y = y0 + Math.floor(i / 2) * 108;
        const onGrid = u.slotId != null;
        this.rrect(x, y, 72, 100, 8, onGrid ? 'rgba(40,60,45,0.85)' : 'rgba(30,42,58,0.9)', onGrid ? '#4a6a55' : '#5a7a9a');
        this.sprite(u.sprite, x + 12, y + 4, 3);
        this.text(u.name, x + 36, y + 54, 13, '#fff', 'center', true);
        this.text(u.quirk, x + 36, y + 68, 10, '#ffd76a', 'center');
        this.text(u.quirkHint, x + 36, y + 80, 9, '#9fc3e8', 'center');
        this.buttons.push({ id: 'tray', x, y, w: 72, h: 100, data: u.id });
        u._trayRect = { x, y, w: 72, h: 100 };
      });
    }
  }

  overlays(sim) {
    // 연못/물통/수레/풀밭
    const pond = this.cellRect(POND.gx, POND.gy);
    this.rrect(pond.x, pond.y, pond.w, pond.h, 8, 'rgba(40,90,140,0.7)', '#5aa0d0');
    this.text('연못', pond.x + pond.w / 2, pond.y + pond.h - 20, 11, '#cfe9ff', 'center');
    if (sim.frog) this.sprite('frog', pond.x + 6, pond.y + 6, 2.2);
    const duck = sim.units.find((u) => u.id === 'duck');
    if (duck && duck.state === 'pond') this.drawUnit(sim, duck, pond.x + pond.w / 2 + 14, pond.y + pond.h / 2, 2.6);
    const tr = this.cellRect(TROUGH.gx, TROUGH.gy);
    this.rrect(tr.x, tr.y, tr.w, tr.h, 8, 'rgba(60,45,30,0.55)', '#8a6a45');
    this.sprite('trough', tr.x + tr.w / 2 - 24, tr.y + tr.h / 2 - 26, 3);
    this.text('물통', tr.x + tr.w / 2, tr.y + tr.h - 20, 11, '#d8c9a8', 'center');
    const ct = this.cellRect(CART.gx, CART.gy);
    this.rrect(ct.x, ct.y, ct.w, ct.h, 8, 'rgba(60,45,30,0.4)', '#8a6a45');
    this.sprite('crate', ct.x + ct.w / 2 - 24, ct.y + ct.h / 2 - 26, 3);
    this.text('수레', ct.x + ct.w / 2, ct.y + ct.h - 20, 11, '#d8c9a8', 'center');
    const goat = sim.units.find((u) => u.id === 'goat');
    GRASS_CELLS.forEach(([gx, gy], gi) => {
      const r = this.cellRect(gx, gy);
      this.rrect(r.x, r.y, r.w, r.h, 8, 'rgba(50,90,50,0.5)', '#4a7a4a');
      this.text('풀밭', r.x + r.w / 2, r.y + r.h / 2 - 7, 12, '#b8d8a8', 'center');
      if (gi === 0 && goat && goat.state === 'wander') this.drawUnit(sim, goat, r.x + r.w / 2, r.y + r.h / 2 + 4, 2.8);
    });
    // 까마귀
    if (sim.crow) {
      const slot = sim.slots[sim.crow.slotId];
      const r = this.cellRect(slot.gx, slot.gy);
      const fy = Math.sin(this.time * 8) * 4;
      this.sprite('crow', r.x + r.w / 2 - 18, r.y - 26 + fy, 2.4);
    }
    // 이장님
    if (sim.chiefState === 'warn' || sim.chiefState === 'walk') {
      const prog = sim.chiefState === 'warn' ? 0 : 1 - sim.chiefT / RULES.chiefWalk;
      if (this.portrait) {
        const x = 40 + prog * (this.lw - 120);
        this.sprite('chief', x, this.lh - 190, 3);
      } else {
        const y = 60 + prog * (this.lh - 260);
        this.sprite('chief', this.gridX - 56, y, 3);
      }
    }
  }

  // 배치 가이드: 슬롯별 ▲▼ 배지, 추천 칸 금색 강조, 비추천 칸 어둡게, 이유 한 줄
  guideLayer(sim, g) {
    const u = sim.units.find((x) => x.id === g.unitId);
    if (!u) return;
    const all = evalAll(sim, u);
    const c = this.ctx;
    const pulse = 0.55 + 0.45 * Math.sin(performance.now() / 260);
    for (const s of SLOTS) {
      const e = all.map[s.id];
      const r = this.cellRect(s.gx, s.gy);
      if (e.bad) this.rrect(r.x, r.y, r.w, r.h, 8, 'rgba(10,12,18,0.42)');
      if (e.best) {
        c.save(); c.globalAlpha = 0.75 + 0.25 * pulse;
        this.rrect(r.x - 1, r.y - 1, r.w + 2, r.h + 2, 9, 'rgba(255,215,106,0.16)', '#ffd76a');
        c.lineWidth = 4; c.strokeStyle = "#ffe08a";
        c.strokeRect(r.x + 1.5, r.y + 1.5, r.w - 3, r.h - 3);
        c.restore();
      }
      if (g.slotId === s.id) { c.save(); c.lineWidth = 3; c.strokeStyle = '#ffffff'; c.strokeRect(r.x + 2, r.y + 2, r.w - 4, r.h - 4); c.restore(); }
      const col = e.score > 0 ? '#7ddf6a' : (e.score < 0 ? '#ff7a7a' : '#9aa7b5');
      const bw = e.badge.length > 1 && e.badge !== '―' ? 34 : 24;
      const bx = r.x + r.w - bw - 4, by = r.y + r.h - 28;
      this.rrect(bx, by, bw, 20, 6, 'rgba(8,12,18,0.9)', col);
      this.text(e.badge, bx + bw / 2, by + 3, 13, col, 'center', true);
    }
    // 이유 패널
    const pw = this.portrait ? this.lw - 28 : 296, px = this.portrait ? 14 : 12;
    const ph = this.portrait ? 72 : 150;
    const py = this.portrait ? 648 : this.lh - 52 - ph - 10;
    this.rrect(px, py, pw, ph, 8, 'rgba(12,18,28,0.95)', '#ffd76a');
    const sd = g.slotId ? SLOTS.find((s) => s.id === g.slotId) : null;
    const lines = [];
    let head;
    if (sd) {
      const e = all.map[sd.id];
      head = `${u.name} → ${STATIONS[sd.st].label} ${e.badge}`;
      if (!e.items.length) lines.push(['n', '특별한 이득도 손해도 없어요']);
      e.items.forEach((it) => lines.push([it.k, it.t]));
    } else {
      head = '배치 가이드';
      lines.push(['n', summaryOf(u, all)]);
    }
    this.text(head, px + 10, py + 7, 13, '#ffd76a', 'left', true);
    const maxc = this.portrait ? 34 : 17;
    let ly = py + 27;
    for (const [k, t] of lines) {
      const mark = k === '+' ? '▲ ' : (k === '-' ? '▼ ' : '· ');
      const col = k === '+' ? '#9ff08a' : (k === '-' ? '#ff9a9a' : '#dfe9f5');
      let rest = mark + t, first = true;
      while (rest.length && ly < py + ph - 12) {
        const line = rest.slice(0, maxc); rest = rest.slice(maxc);
        this.text(first ? line : '  ' + line, px + 10, ly, 11, col);
        ly += 14; first = false;
      }
    }
  }

  drawGame(sim, save, drag, ui) {
    this.buttons = [];
    this.bg(sim);
    // 슬롯
    for (const s of SLOTS) this.drawCell(sim, s);
    this.overlays(sim);
    this.chemLines(sim);
    // 배치된 유닛
    for (const u of sim.units) {
      if (!u.slotId) continue;
      if (u.state === 'wander' || u.state === 'pond') continue; // overlays에서 그림
      const slot = sim.slots[u.slotId];
      const r = this.cellRect(slot.gx, slot.gy);
      this.drawUnit(sim, u, r.x + r.w / 2, r.y + r.h / 2 + 2, this.portrait ? 3.2 : 3.6);
      this.buttons.push({ id: 'unit', x: r.x, y: r.y, w: r.w, h: r.h, data: u.id });
    }
    // 점유된 슬롯의 라벨 칩·작물 아이콘은 스프라이트 위에 다시 그려 가려지지 않게 한다
    for (const s of SLOTS) {
      if (sim.unitOn(s.id)) {
        const r = this.cellRect(s.gx, s.gy);
        this.slotLabel(r, s);
        this.slotCrops(r, s, sim.slots[s.id]);
      }
    }
    if (ui && ui.guide) this.guideLayer(sim, ui.guide);
    if (ui && ui.fxHook) ui.fxHook(this);
    this.hud(sim, save, ui);
    // 시즌 목표 진행 바 (화면 최상단 얇은 바)
    const goalTotal = (ui && ui.goalTotal != null) ? ui.goalTotal : sim.totalSales + sim.daySales;
    this.rrect(0, 0, this.lw, 4, 0, 'rgba(0,0,0,0.35)');
    this.rrect(0, 0, Math.round(this.lw * Math.min(1, goalTotal / RULES.goals[1])), 4, 0, goalTotal >= RULES.goals[1] ? '#ffd76a' : '#7ddf6a');
    if (this.portrait) {
      if (!ui || !(ui.tutActive || ui.guide)) this.logPanel(sim, 652, 4); // 튜토리얼 말풍선 자리와 겹치지 않게
    } else {
      // 가로: 좌측 패널 하단에 일지 (버튼 위까지만)
      const lines = sim.journal.slice(-6);
      let y = this.lh - 76 - lines.length * 17;
      this.text('— 농장 일지 —', 24, y - 20, 12, '#8aa0b5', 'left', true);
      lines.forEach((l) => { this.text(`${l.t} ${l.msg}`, 24, y, 12, '#cfe0ee'); y += 17; });
    }
    this.tray(sim, drag);
    // 드래그 고스트
    if (drag && drag.unitId) {
      const u = sim.units.find((x) => x.id === drag.unitId);
      if (u) this.drawUnit(sim, u, drag.x, drag.y, 3.4, true);
    }
    // 상단 버튼
    const by = this.portrait ? this.lh - 40 : 16;
    if (this.portrait) {
      this.button('ency', 8, by, 92, 30, '도감', { px: 13 });
      this.button('mute', 108, by, 64, 30, save.muted ? '무음' : '소리', { px: 13 });
      this.button('speed', 180, by, 64, 30, ui.speed > 1 ? '2배속' : '1배속', { px: 13 });
      this.button('endday', this.lw - 100, by, 92, 30, '하루 종료', { px: 13, bg: '#5a4a3a' });
    } else {
      this.button('ency', 24, this.lh - 52, 88, 32, '도감', { px: 13 });
      this.button('mute', 120, this.lh - 52, 64, 32, save.muted ? '무음' : '소리', { px: 13 });
      this.button('speed', 192, this.lh - 52, 64, 32, ui.speed > 1 ? '2배속' : '1배속', { px: 13 });
      this.button('endday', this.lw - 120, 16, 104, 32, '하루 종료', { px: 13, bg: '#5a4a3a' });
    }
  }

  dim(alpha = 0.72) {
    const c = this.ctx;
    c.fillStyle = `rgba(8,12,18,${alpha})`;
    c.fillRect(0, 0, this.lw, this.lh);
  }
  modal(x, y, w, h, title) {
    this.rrect(x, y, w, h, 12, 'rgba(20,30,42,0.97)', '#5a7a9a');
    if (title) this.text(title, x + w / 2, y + 16, 20, '#ffd76a', 'center', true);
  }

  drawTitle(sim, save) {
    this.buttons = [];
    this.bg(sim);
    const cx = this.lw / 2;
    // 장식: 유닛들 늘어놓기
    UNITS.forEach((u, i) => {
      const x = cx - 150 + i * 60;
      const bob = Math.sin(this.time * 3 + i) * 5;
      this.sprite(u.sprite, x - 24, this.lh * 0.36 + bob, 3);
    });
    this.text('제멋대로 농장', cx, this.lh * 0.14, 44, '#fff', 'center', true);
    this.text('Quirky Farm', cx, this.lh * 0.14 + 52, 16, '#ffd76a', 'center');
    this.text('버릇 있는 동물 일꾼들과 함께하는 5일간의 농사', cx, this.lh * 0.24, 14, '#dfe9f5', 'center');
    this.text(`목표: 5일 동안 ${RULES.goals[1].toLocaleString()}G 이상 판매하기`, cx, this.lh * 0.24 + 24, 14, '#ffd76a', 'center', true);
    this.text('드래그: 배치 · 탭: 깨우기 · 길게 누르기: 버릇 보기', cx, this.lh * 0.24 + 46, 11, '#9fc3e8', 'center');
    const by = this.lh * 0.48;
    this.button('start', cx - 90, by, 180, 52, '시작하기', { px: 20, bg: '#3f6a45', border: '#7ab87a' });
    this.button('ency', cx - 90, by + 64, 180, 40, '일꾼 도감', { px: 15 });
    this.button('mute', cx - 90, by + 116, 180, 34, save.muted ? '소리 켜기' : '소리 끄기', { px: 13 });
    if (save.best > 0) this.text(`최고 기록: ${save.best}G`, cx, by + 168, 14, '#ffd76a', 'center');
    this.text('v1.0 · neko-no-te 오마주', cx, this.lh - 60, 11, '#8aa0b5', 'center');
    this.text('에셋: Kenney / Clint Bellanger / Galmuri / pixelFX', cx, this.lh - 40, 10, '#6a8090', 'center');
  }

  drawDayEnd(sim, info) {
    this.dim();
    const w = Math.min(400, this.lw - 40), h = Math.min(560, this.lh - 80);
    const x = (this.lw - w) / 2, y = (this.lh - h) / 2;
    this.modal(x, y, w, h, `${info.day}일차 수확 정산`);
    let ty = y + 52;
    this.text(`오늘 판매: +${info.sales}G`, x + w / 2, ty, 18, '#b0ffb0', 'center', true); ty += 28;
    this.text(`시즌 누계 ${sim.totalSales}G / 목표 ${RULES.goals[1].toLocaleString()}G`, x + w / 2, ty, 13, '#ffd76a', 'center'); ty += 26;
    const cropLines = Object.entries(info.salesCount || {});
    if (cropLines.length) {
      this.text(cropLines.map(([c, n]) => `${CROPS.find((k) => k.id === c).name}×${n}`).join('  '), x + w / 2, ty, 13, '#cfe0ee', 'center');
      ty += 26;
    }
    this.text('— 오늘의 농장 일지 —', x + w / 2, ty, 13, '#8aa0b5', 'center'); ty += 22;
    const lines = info.journal.slice(-8);
    for (const l of lines) { this.text(`${l.t} ${l.msg}`, x + 22, ty, 12, '#dfe9f5'); ty += 17; }
    if (info.day === 1) this.text('이렇게 매일 밤 자동으로 정산돼요', x + w / 2, y + h - 78, 11, '#8aa0b5', 'center');
    this.button('nextday', x + w / 2 - 80, y + h - 56, 160, 40, info.day >= 5 ? '결과 보기' : '다음 날로', { px: 15, bg: '#3f6a45', border: '#7ab87a' });
  }

  drawSeasonEnd(sim, save) {
    this.buttons = [];
    this.bg(sim);
    this.dim(0.5);
    const grade = sim.grade();
    const mvp = sim.mvp();
    const cx = this.lw / 2;
    const w = Math.min(420, this.lw - 40), h = 460;
    const x = (this.lw - w) / 2, y = (this.lh - h) / 2;
    this.modal(x, y, w, h, '시즌 결산');
    let ty = y + 56;
    this.text(grade.name, cx, ty, 28, grade.tier === 2 ? '#ffd76a' : grade.tier === 1 ? '#b0ffb0' : '#cfe0ee', 'center', true); ty += 40;
    this.text(grade.desc, cx, ty, 13, '#dfe9f5', 'center'); ty += 34;
    this.text(`시즌 총 판매: ${sim.totalSales}G`, cx, ty, 18, '#ffd76a', 'center', true); ty += 28;
    this.text(`(목표: 풍작 ${RULES.goals[1].toLocaleString()}G / 대박 ${RULES.goals[0].toLocaleString()}G)`, cx, ty, 11, '#8aa0b5', 'center'); ty += 30;
    if (mvp) {
      this.sprite(mvp.sprite, cx - 90, ty - 6, 2.4);
      this.text(`이번 시즌 MVP: ${mvp.name} (${sim.mvpWork[mvp.id] || 0}회 작업)`, cx + 10, ty + 6, 14, '#fff', 'center', true);
      ty += 48;
    }
    this.text(`발견한 케미: ${save.chems.length}/${CHEMS.length}`, cx, ty, 14, '#ffb0d0', 'center'); ty += 26;
    this.text(`최고 기록: ${save.best}G`, cx, ty, 12, '#8aa0b5', 'center'); ty += 40;
    this.button('restart', cx - 90, y + h - 60, 180, 42, '새 시즌 시작', { px: 16, bg: '#3f6a45', border: '#7ab87a' });
  }

  // 첫 플레이 안내: 하이라이트 + 화살표/경로 유도 + 말풍선 (버튼은 buttons에 추가돼 탭 가능)
  drawTutorial(tut, sim) {
    const step = TUT[tut.step];
    if (!step) return;
    const pulse = 0.55 + 0.45 * Math.sin(this.time * 5);
    const hl = `rgba(255,215,106,${pulse.toFixed(3)})`;

    if (step.key === 'place_first') {
      for (const u of sim.units) {
        if (u.slotId || !u._trayRect) continue;
        const r = u._trayRect;
        this.rrect(r.x - 3, r.y - 3, r.w + 6, r.h + 6, 10, null, hl);
      }
      // 카드 → 목표 씨 슬롯: 펄스 하이라이트 + 점선 경로 + 화살표 + 손가락
      const u = sim.units.find((x) => !x.slotId && x._trayRect);
      const target = SLOTS.find((s) => s.st === 'sow' && !sim.unitOn(s.id));
      if (u && target) {
        const a = u._trayRect, b = this.cellRect(target.gx, target.gy);
        const ax = a.x + a.w / 2, ay = a.y + a.h / 2;
        const bx = b.x + b.w / 2, by = b.y + b.h / 2;
        this.rrect(b.x - 4, b.y - 4, b.w + 8, b.h + 8, 10, null, hl);
        this.rrect(b.x - 9, b.y - 9, b.w + 18, b.h + 18, 12, null, `rgba(255,215,106,${(pulse * 0.45).toFixed(3)})`);
        const c = this.ctx;
        c.save();
        c.setLineDash([8, 6]);
        c.lineWidth = 3;
        c.strokeStyle = `rgba(255,255,255,${(0.35 + 0.4 * pulse).toFixed(3)})`;
        c.beginPath(); c.moveTo(ax, ay); c.lineTo(bx, by); c.stroke();
        c.restore();
        // 목표 위 화살표(통통 튐). 최상단 슬롯은 HUD와 겹치므로 셀 안쪽에 표시
        const bob = Math.sin(this.time * 6) * 5;
        if (b.y - 40 > 100) this.text('▼', bx, b.y - 36 + bob, 26, '#ffd76a', 'center', true);
        else this.text('▼', bx, b.y + 30 + bob * 0.5, 26, '#ffd76a', 'center', true);
        const ph = (this.time % 1.8) / 1.8;
        const e = ph < 0.7 ? ph / 0.7 : 1;
        const ex = ax + (bx - ax) * e;
        const ey = ay + (by - ay) * e;
        this.rrect(ex - 7, ey - 7, 14, 14, 7, `rgba(255,255,255,${(0.75 * (1 - e * 0.5)).toFixed(3)})`);
        this.text('👆', ex - 11, ey - 4, 22, '#fff');
      }
    } else if (step.key === 'place_more') {
      // 스테이션 순서(씨→물→새→수→짐)대로 빈 슬롯 하나씩 추천 하이라이트
      for (const st of ST_ORDER) {
        const s = SLOTS.find((x) => x.st === st && !sim.unitOn(x.id));
        if (!s) continue;
        const r = this.cellRect(s.gx, s.gy);
        this.rrect(r.x - 3, r.y - 3, r.w + 6, r.h + 6, 10, null, hl);
      }
    }

    // 말풍선 (place_first 본문은 동물 이름을 넣어 동적 생성)
    let body = step.body;
    if (step.key === 'place_first') {
      const u = sim.units.find((x) => !x.slotId && x._trayRect);
      body = `${u ? u.name + ' ' : ''}카드를 꾹 눌러 빛나는 1·씨 슬롯으로 끌어 놓으세요!`;
    }
    const w = Math.min(this.lw - 40, 400);
    const lines = this.wrap(body, this.portrait ? 27 : 34);
    const h = 46 + lines.length * 17 + (step.legend ? 26 : 0) + (step.key === 'goal' ? 40 : 0);
    const x = Math.round((this.lw - w) / 2);
    const y = this.portrait ? this.lh - 166 - h : 150;
    this.rrect(x, y, w, h, 10, 'rgba(15,22,32,0.95)', '#ffd76a');
    this.text(step.title, x + 14, y + 10, 14, '#ffd76a', 'left', true);
    this.button('tutskip', x + w - 78, y + 8, 66, 22, '건너뛰기', { px: 10 });
    lines.forEach((ln, i) => this.text(ln, x + 14, y + 36 + i * 17, 12, '#dfe9f5'));
    if (step.legend) {
      // 작업 흐름 범례: 스테이션 색상 칩으로 번호 + 전체 이름 표시
      const ly = y + 36 + lines.length * 17 + 6;
      let lx = x + 14;
      const c = this.ctx;
      ST_ORDER.forEach((st, i) => {
        const label = `${i + 1} ${STATIONS[st].label}`;
        c.font = this.font(11, true);
        const tw = Math.ceil(c.measureText(label).width);
        this.rrect(lx, ly - 3, tw + 8, 17, 4, 'rgba(8,12,18,0.9)', ST_COLOR[st]);
        this.text(label, lx + 4, ly, 11, ST_COLOR[st], 'left', true);
        lx += tw + 8 + 7;
      });
    }
    if (step.key === 'goal') {
      this.button('tutok', x + w / 2 - 60, y + h - 38, 120, 30, '알겠어요!', { px: 13, bg: '#3f6a45', border: '#7ab87a' });
    }
  }

  drawEncy(sim, save) {
    this.dim();
    const w = Math.min(430, this.lw - 24), h = Math.min(640, this.lh - 48);
    const x = (this.lw - w) / 2, y = (this.lh - h) / 2;
    this.modal(x, y, w, h, '일꾼 도감');
    let ty = y + 48;
    for (const u of sim.units) {
      this.sprite(u.sprite, x + 16, ty, 2.2);
      this.text(`${u.name} (${u.species}) · 속도 ${u.speed} · ${u.quirk}`, x + 56, ty + 2, 13, '#ffd76a', 'left', true);
      const desc = u.quirkDesc.length > 34 ? u.quirkDesc.slice(0, 34) + '…' : u.quirkDesc;
      this.text(desc, x + 56, ty + 20, 11, '#cfe0ee');
      ty += 46;
    }
    this.text('— 케미 —', x + w / 2, ty, 13, '#8aa0b5', 'center'); ty += 22;
    for (const ch of CHEMS) {
      if (save.chems.includes(ch.id)) {
        this.text(`${ch.icon} ${ch.name}: ${ch.desc}`, x + 20, ty, 11, '#ffd76a');
      } else {
        this.text('??? (아직 발견하지 못한 케미)', x + 20, ty, 11, '#5a6a7a');
      }
      ty += 18;
    }
    ty += 8;
    this.text('— 크레딧 —', x + w / 2, ty, 13, '#8aa0b5', 'center'); ty += 20;
    for (const line of [
      '스프라이트: Kenney (Tiny Farm), Clint Bellanger (Tiny Creatures) — CC0',
      '폰트: Galmuri11 (이민서/quiple) — OFL-1.1',
      '음악: Meadow Thoughts, 비 소리: mikhog — CC0',
      '이펙트: pixelFX (Patch / Hugo Duprez) — MIT',
      '원작 오마주: neko-no-te (akariyachan)',
    ]) { this.text(line, x + 20, ty, 10, '#9ab0c0'); ty += 15; }
    this.button('close', x + w / 2 - 70, y + h - 48, 140, 34, '닫기', { px: 14 });
  }
}
