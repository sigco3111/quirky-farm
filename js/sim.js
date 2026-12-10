// 시뮬레이션 코어: 상태 + 규칙. 렌더링/입력과 분리.
// 슬롯 모델: 각 슬롯은 in[](작업 대기 작물) + prog(현재 작업 진행률)만 가진다.
// 작업 완료 시 다음 스테이션 슬롯의 in으로 자동 이동(공간 없으면 보류). 짐나르기 완료 = 즉시 판매.
import { SLOTS, STATIONS, CROPS, UNITS, CHEMS, WEATHER_ROLL, RULES, adjacent, TROUGH } from './data.js';

function rollWeather(rng) {
  const r = rng();
  let acc = 0;
  for (const [w, p] of WEATHER_ROLL) { acc += p; if (r < acc) return w; }
  return 'sunny';
}

export class Sim {
  constructor(save) {
    this.save = save;
    this.listeners = [];
    this.resetSeason();
  }
  on(fn) { this.listeners.push(fn); }
  emit(type, payload = {}) { for (const fn of this.listeners) fn(type, payload); }

  resetSeason() {
    this.day = 1;
    this.totalSales = 0;
    this.caughtTotal = 0;
    this.mvpWork = {};
    this.activeChems = {};
    this.rng = Math.random;
    this.units = UNITS.map((u) => ({
      ...u,
      state: 'tray',              // tray | work | tell | sleep | wander | pond | startled | brawl
      slotId: null,
      quirkT: u.quirkInterval,
      sleepT: 0, wanderT: 0, pondT: 0,
      placedToday: 0,
      hearts: this.save.hearts?.[u.id] || 0,
      workDone: 0,
    }));
    this.startDay();
  }

  startDay() {
    this.t = 0;
    this.daySales = 0;
    this.journal = [];
    this.salesCount = {};
    this.slots = {};
    for (const s of SLOTS) this.slots[s.id] = { in: [], prog: 0, ...s };
    if (this.day === 1) {
      this.weather = rollWeather(this.rng);
    } else {
      this.weather = (this.rng() < 0.8) ? this.forecast : rollWeather(this.rng);
    }
    this.forecast = rollWeather(this.rng);
    this.frog = (this.weather === 'rain');
    if (this.frog) this.log('개구리가 놀러왔어요! 전원 +10%');
    for (const u of this.units) {
      u.sleepT = 0; u.wanderT = 0; u.pondT = 0; u.placedToday = 0;
      u.quirkT = this.quirkInterval(u);
      u.state = u.slotId ? 'work' : 'tray';
    }
    const [c0, c1] = RULES.chiefWindow;
    this.chiefAt = c0 + this.rng() * (c1 - c0);
    this.chiefState = 'none';    // none | warn | walk | done
    this.chiefT = 0;
    this.crowT = RULES.crowEvery[0] + this.rng() * (RULES.crowEvery[1] - RULES.crowEvery[0]);
    this.crow = null;            // {slotId, t}
    this.rivalT = 9 + this.rng() * 5;
    this.log(`${this.day}일차, ${this.weatherName()} 날씨로 시작`);
  }

  weatherName(w = this.weather) {
    return { sunny: '맑음', cloudy: '흐림', rain: '비', heat: '폭염' }[w];
  }
  rep() { return Math.max(0, 3 - this.caughtTotal); }
  priceMult() { return 0.85 + 0.05 * this.rep(); }
  quirkInterval(u) {
    return u.quirkInterval * (1 + 0.2 * u.hearts) * (u.id === 'goat' && this.chemOn('anchor') ? 2 : 1);
  }
  log(msg) {
    const mm = String(Math.floor(this.t / 60)).padStart(2, '0');
    const ss = String(Math.floor(this.t % 60)).padStart(2, '0');
    this.journal.push({ t: `${mm}:${ss}`, msg });
    this.emit('log', { t: `${mm}:${ss}`, msg });
  }
  chemOn(id) { return !!this.activeChems[id]; }
  unitOn(slotId) { return this.units.find((u) => u.slotId === slotId && u.state !== 'tray'); }
  slotOf(unitId) {
    const u = this.units.find((x) => x.id === unitId);
    return u && u.slotId ? this.slots[u.slotId] : null;
  }

  updateChems() {
    const now = {};
    for (const c of CHEMS) {
      const [a, b] = c.pair;
      const sa = this.slotOf(a), sb = this.slotOf(b);
      if (sa && sb && adjacent(sa, sb)) now[c.id] = c;
    }
    for (const id of Object.keys(now)) {
      if (!this.chemOn(id)) {
        const c = now[id];
        this.emit('chem', c);
        this.log(`${c.icon} 케미 발동: ${c.name}`);
        if (!this.save.chems.includes(id)) {
          this.save.chems.push(id);
          this.emit('chemNew', c);
        }
      }
    }
    this.activeChems = now;
  }

  speedOf(u) {
    let s = u.speed * (1 + 0.03 * u.hearts);
    if (this.weather === 'heat') {
      const slot = this.slots[u.slotId];
      const nearTrough = slot && (Math.abs(slot.gx - TROUGH.gx) + Math.abs(slot.gy - TROUGH.gy) === 1);
      if (!nearTrough) s *= 0.9;
    }
    if (this.frog) s *= 1.1;
    if (u.id === 'chicken') {
      const slot = this.slots[u.slotId];
      const near = slot && this.units.some((o) => o.id !== u.id && o.slotId && o.state !== 'tray' && adjacent(slot, this.slots[o.slotId]));
      s *= (this.chemOn('hurry') && this.slotOf('turtle')) ? 1.1 : (near ? 1.3 : 0.9);
    }
    if (this.chemOn('rival') && (u.id === 'chicken' || u.id === 'goat')) s *= 1.3;
    return s;
  }

  place(unitId, slotId) {
    const u = this.units.find((x) => x.id === unitId);
    if (!u) return false;
    if (slotId && this.unitOn(slotId)) return false;
    u.slotId = slotId;
    u.state = slotId ? 'work' : 'tray';
    u.quirkT = this.quirkInterval(u);
    this.emit('place', { unit: u });
    return true;
  }
  swap(unitId, slotId) {
    const u = this.units.find((x) => x.id === unitId);
    const other = this.unitOn(slotId);
    if (!other) return this.place(unitId, slotId);
    const prevSlot = u.slotId;
    other.slotId = prevSlot; other.state = prevSlot ? 'work' : 'tray';
    u.slotId = slotId; u.state = 'work';
    this.emit('place', { unit: u });
    return true;
  }
  poke(unitId) {
    const u = this.units.find((x) => x.id === unitId);
    if (!u) return;
    if (u.state === 'sleep') {
      u.state = 'work'; u.sleepT = 0; u.quirkT = this.quirkInterval(u) * 0.6;
      this.log(`${u.name}를 깨웠어요!`);
      this.emit('wake', { unit: u });
    } else if (u.state === 'wander' || u.state === 'pond') {
      u.state = 'work'; u.quirkT = this.quirkInterval(u);
      this.log(`${u.name}가 작업에 복귀했어요`);
      this.emit('wake', { unit: u });
    } else {
      this.emit('poke', { unit: u });
    }
  }

  // 다음 스테이션 중 가장 한가한 슬롯 찾기
  nextSlot(stType) {
    const next = STATIONS[stType].next;
    if (!next) return null;
    const targets = SLOTS.filter((s) => s.st === next)
      .map((s) => this.slots[s.id])
      .filter((s) => s.in.length < RULES.slotCap);
    if (!targets.length) return undefined;  // 전부 포화
    targets.sort((a, b) => a.in.length - b.in.length);
    return targets[0];
  }

  update(dt) {
    if (this.t >= RULES.dayLength) return;
    this.t += dt;
    this.updateChems();

    for (const u of this.units) {
      if (u.state === 'tray') continue;
      u.placedToday += dt;
      const slot = this.slots[u.slotId];
      if (!slot) { u.state = 'tray'; u.slotId = null; continue; }

      if (u.state === 'brawl' || u.state === 'startled') {
        u.sleepT -= dt; if (u.sleepT <= 0) u.state = 'work';
        continue;
      }

      if (u.state === 'work' || u.state === 'tell') {
        if (u.quirkInterval > 0) {
          u.quirkT -= dt;
          const tell = u.id === 'goat' ? RULES.goatTell : (u.id === 'sheep' ? RULES.sheepYawn : 0);
          u.state = (u.quirkT <= tell && tell > 0) ? 'tell' : 'work';
          if (u.quirkT <= 0) this.fireQuirk(u);
        }
      } else if (u.state === 'sleep') {
        if (this.chemOn('peck') && this.slotOf('duck')) {
          u.sleepT += dt;
          if (u.sleepT > 1) {
            u.state = 'work'; u.sleepT = 0; u.quirkT = this.quirkInterval(u) * 0.6;
            this.log('꽥꽥이 솜솜을 쪼아 깨웠어요!');
            this.emit('wake', { unit: u });
          }
        }
      } else if (u.state === 'wander') {
        u.wanderT -= dt;
        if (u.wanderT <= 0) { u.state = 'work'; u.quirkT = this.quirkInterval(u); this.log('번개가 배가 부른지 돌아왔어요'); }
        continue;
      } else if (u.state === 'pond') {
        u.pondT -= dt;
        if (u.pondT <= 0) {
          if (this.rng() < RULES.fishChance) {
            const gain = Math.round(RULES.fishPrice * this.priceMult());
            this.daySales += gain;
            this.log(`꽥꽥이 물고기를 물어왔어요! +${gain}G`);
            this.emit('fish', { unit: u, gain });
          }
          u.state = 'work'; u.quirkT = this.quirkInterval(u);
        }
        continue;
      }

      const sleepWorking = (u.state === 'sleep' && this.chemOn('lullaby') && u.id === 'sheep' && this.slotOf('turtle'));
      if (u.state === 'work' || u.state === 'tell' || sleepWorking) {
        this.workOn(u, slot, this.speedOf(u) * (sleepWorking ? 1.5 : 1), dt);
      }
    }

    if (this.chemOn('rival')) {
      this.rivalT -= dt;
      if (this.rivalT <= 0) {
        this.rivalT = 9 + this.rng() * 5;
        for (const id of ['chicken', 'goat']) {
          const u = this.units.find((x) => x.id === id);
          if (u && u.state !== 'tray') { u.state = 'brawl'; u.sleepT = RULES.rivalStop; }
        }
        this.log('꼬꼬×번개 옥신각신! 잠깐 멈췄어요');
        this.emit('brawl');
      }
    }

    // 비: 유닛 없는 물주기 슬롯도 천천히 자동 진행
    if (this.weather === 'rain') {
      for (const s of SLOTS.filter((x) => x.st === 'water')) {
        const slot = this.slots[s.id];
        if (this.unitOn(s.id) || !slot.in.length) continue;
        slot.prog += dt * 0.8 / STATIONS.water.work;
        if (slot.prog >= 1) {
          slot.prog = 0;
          this.completeAndRoute('water', slot, 1);
        }
      }
    }

    // 까마귀
    this.crowT -= dt;
    if (this.crowT <= 0 && !this.crow) {
      const targets = SLOTS.filter((s) => (s.st === 'guard' || s.st === 'harvest'))
        .map((s) => this.slots[s.id]).filter((s) => s.in.length > 0);
      if (targets.length) {
        const slot = targets[Math.floor(this.rng() * targets.length)];
        this.crow = { slotId: slot.id, t: RULES.crowStealDelay };
        this.emit('crow', { slotId: slot.id });
      }
      this.crowT = RULES.crowEvery[0] + this.rng() * (RULES.crowEvery[1] - RULES.crowEvery[0]);
    }
    if (this.crow) {
      this.crow.t -= dt;
      if (this.crow.t <= 0) {
        const slot = this.slots[this.crow.slotId];
        const guarded = this.units.some((u) => {
          const us = u.slotId ? this.slots[u.slotId] : null;
          return us && us.st === 'guard' && (u.state === 'work' || u.state === 'tell');
        });
        if (guarded) {
          this.log('새쫓기가 까마귀를 쫓았어요!');
          this.emit('crowChased', { slotId: this.crow.slotId });
        } else {
          slot.in.pop();
          this.log('까마귀가 작물을 뜯어갔어요…');
          this.emit('crowSteal', { slotId: this.crow.slotId });
        }
        this.crow = null;
      }
    }

    // 이장님
    if (this.chiefState === 'none' && this.t >= this.chiefAt) {
      this.chiefState = 'warn'; this.chiefT = RULES.chiefWarn;
      this.emit('chiefWarn');
      this.log('이장님 순찰 경보!');
    } else if (this.chiefState === 'warn') {
      this.chiefT -= dt;
      if (this.chiefT <= 0) {
        this.chiefState = 'walk'; this.chiefT = RULES.chiefWalk;
        let caught = 0;
        for (const u of this.units) {
          if (u.state === 'sleep' || u.state === 'wander' || u.state === 'pond') caught++;
        }
        if (caught) {
          this.caughtTotal += caught;
          this.log(`이장님에게 ${caught}마리 적발! 평판 하락 (판매가 -5%)`);
          this.emit('chiefCatch', { count: caught });
        } else {
          this.log('이장님 순찰 — 모두 근무 중!');
          this.emit('chiefOk');
        }
      }
    } else if (this.chiefState === 'walk') {
      this.chiefT -= dt;
      if (this.chiefT <= 0) this.chiefState = 'done';
    }

    if (this.t >= RULES.dayLength) this.endDay();
  }

  fireQuirk(u) {
    if (u.id === 'goat') {
      u.state = 'wander'; u.wanderT = RULES.goatWander;
      this.log('번개가 풀을 뜯으러 갔어요');
      this.emit('quirk', { unit: u });
    } else if (u.id === 'sheep') {
      u.state = 'sleep'; u.sleepT = 0;
      this.log('솜솜이 쿨쿨 잠들었어요');
      this.emit('sleep', { unit: u });
    } else if (u.id === 'duck') {
      u.state = 'pond'; u.pondT = RULES.duckDash;
      this.log('꽥꽥이 연못으로 첨벙!');
      this.emit('pond', { unit: u });
      const cow = this.units.find((x) => x.id === 'cow');
      const ds = this.slotOf('duck'), cs = this.slotOf('cow');
      if (cow && cow.state === 'work' && ds && cs && adjacent(ds, cs)) {
        cow.state = 'startled'; cow.sleepT = 1;
        this.emit('startle', { unit: cow });
      }
    }
    u.quirkT = this.quirkInterval(u);
  }

  // 완료된 작물 1개를 다음 스테이션으로. 공간 없으면 false (현 슬롯에 보류).
  completeAndRoute(stType, slot, n) {
    const crop = slot.in[0];
    if (stType === 'haul') {
      slot.in.shift();
      return true;
    }
    const target = this.nextSlot(stType);
    if (target === undefined) return false;
    slot.in.shift();
    target.in.push(crop);
    return true;
  }

  workOn(u, slot, speed, dt) {
    const st = STATIONS[slot.st];
    if (slot.st === 'sow') {
      // 씨앗은 무한. 다음 스테이션 공간이 있을 때만 생산.
      const target = this.nextSlot('sow');
      if (target === undefined) { slot.prog = 0; return; }
      slot.prog += dt * speed / st.work;
      if (slot.prog >= 1) {
        slot.prog = 0;
        const crop = CROPS[Math.floor(this.rng() * CROPS.length)].id;
        target.in.push(crop);
        this.emit('produce', { slot, crop });
        this.doneWork(u, slot);
      }
      return;
    }
    if (!slot.in.length) { slot.prog = 0; return; }
    slot.prog += dt * speed / st.work;
    if (slot.prog >= 1) {
      const crop = slot.in[0];
      if (slot.st === 'haul') {
        slot.prog = 0;
        slot.in.shift();
        let crates = (u.id === 'cow' ? 2 : 1) + (u.id === 'cow' && this.chemOn('anchor') ? 1 : 0);
        for (let i = 0; i < crates; i++) this.sell(crop);
        this.doneWork(u, slot);
        this.emit('haul', { unit: u, slot });
        return;
      }
      // 물 특화 만복이: 물주기 50% 확률 +1 (같은 작물 추가 처리)
      let n = 1;
      if (u.id === 'turtle' && slot.st === 'water' && this.rng() < 0.5) n = 2;
      const first = this.completeAndRoute(slot.st, slot, 1);
      if (!first) { slot.prog = 0.99; return; }  // 다음 스테이션 포화 — 보류
      slot.prog = 0;
      for (let i = 1; i < n && slot.in.length; i++) this.completeAndRoute(slot.st, slot, 1);
      this.doneWork(u, slot);
      this.emit('workDone', { unit: u, slot, crop });
    }
  }

  sell(cropId) {
    const crop = CROPS.find((c) => c.id === cropId);
    const gain = Math.round(crop.price * this.priceMult());
    this.daySales += gain;
    this.salesCount[cropId] = (this.salesCount[cropId] || 0) + 1;
    this.emit('sell', { crop: cropId, gain });
  }

  doneWork(u, slot) {
    u.workDone++;
    this.mvpWork[u.id] = (this.mvpWork[u.id] || 0) + 1;
  }

  endDay() {
    this.totalSales += this.daySales;
    for (const u of this.units) {
      if (u.placedToday >= 30 && u.hearts < RULES.heartCap) {
        u.hearts++;
        this.save.hearts[u.id] = u.hearts;
        this.emit('heart', { unit: u });
      }
    }
    this.emit('dayEnd', { day: this.day, sales: this.daySales, journal: this.journal, salesCount: this.salesCount });
  }

  nextDay() {
    this.day++;
    if (this.day > RULES.daysPerSeason) {
      this.emit('seasonEnd');
      return false;
    }
    this.startDay();
    return true;
  }

  grade() {
    if (this.totalSales >= RULES.goals[0]) return { tier: 2, name: '수확제 대박!', desc: '마을에 소문난 최고의 농장!' };
    if (this.totalSales >= RULES.goals[1]) return { tier: 1, name: '풍작이에요!', desc: '오순도순 잘 지낸 한 시즌.' };
    return { tier: 0, name: '다음 시즌을 기약해요', desc: '개성 강한 일꾼들과는 원래 시간이 필요한 법.' };
  }

  mvp() {
    let best = null, n = -1;
    for (const u of this.units) {
      const w = this.mvpWork[u.id] || 0;
      if (w > n) { n = w; best = u; }
    }
    return best;
  }
}
