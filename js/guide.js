// 배치 가이드 — 동물을 고르면 슬롯마다 이득/손해를 미리 계산한다 (기존 규칙 데이터만 사용)
import { SLOTS, CHEMS, TROUGH, adjacent } from './data.js';

// 반환: { score, items:[{k:'+'|'-'|'n', t}] }
export function evalSlot(sim, unit, slotDef) {
  const items = [];
  let score = 0;
  const add = (k, t, w = 0) => { items.push({ k, t }); score += w; };
  const id = unit.id;
  const st = slotDef.st;
  const neighbors = sim.units.filter((o) => o.id !== id && o.slotId && o.state !== 'tray'
    && adjacent(slotDef, sim.slots[o.slotId]));
  const near = (oid) => neighbors.some((o) => o.id === oid);

  // 특화 / 스테이션
  if (id === 'turtle') {
    if (st === 'water') add('+', '물주기 특화: 물이 50% 확률로 한 개 더 자라요', 2);
    else add('-', '물주기가 아니라 특화 없이 느려요(0.6배)', -1);
  } else if (id === 'cow') {
    if (st === 'haul') add('+', '짐나르기: 상자를 2개씩 운반해요', 2);
    else add('n', '2개 운반은 짐나르기에서만 써먹어요');
  } else if (id === 'goat') {
    add('n', '가장 빠르지만 10초쯤 일하면 풀 뜯으러 6초 이탈');
  } else if (id === 'sheep') {
    add('n', '수시로 잠들어요. 탭해서 깨우기');
  } else if (id === 'duck') {
    add('n', '가끔 연못으로 첨벙, 30%로 물고기 +300G');
  }

  // 닭: 인접 동료
  if (id === 'chicken') {
    if (near('turtle')) add('n', '만복 옆: 가속이 +10%뿐 (케미)');
    else if (neighbors.length) add('+', '옆에 동료가 있어 승부욕 +30%', 2);
    else add('-', '혼자라 10% 느려져요. 동료 옆에 두세요', -1);
  }

  // 케미
  for (const c of CHEMS) {
    if (!c.pair.includes(id)) continue;
    const other = c.pair[0] === id ? c.pair[1] : c.pair[0];
    if (!near(other)) continue;
    const on = sim.units.find((u) => u.id === other);
    const nm = on ? on.name : '';
    if (c.id === 'rival') add('+', `${nm}와 승부 라이벌: 1.3배, 가끔 둘 다 3초 정지`, 1);
    else if (c.id === 'lullaby') add('+', `${nm}와 느린 자장가: 자면서도 1.5배 속도`, 2);
    else if (c.id === 'peck') add('+', `${nm}와 쪼아 깨우기: 잠든 솜솜을 바로 깨움`, 1);
    else if (c.id === 'anchor') add('+', `${nm}와 든든 콤비: 태업 2배 늦게, 운반 +1`, 1);
  }
  // 소 + 오리 인접: 놀람
  if ((id === 'cow' && near('duck')) || (id === 'duck' && near('cow'))) {
    add('-', '꽥꽥이 옆에서 힘줄이 놀라 1초씩 멈춰요', -1);
  }

  // 폭염
  if (sim.weather === 'heat') {
    const nt = Math.abs(slotDef.gx - TROUGH.gx) + Math.abs(slotDef.gy - TROUGH.gy) === 1;
    if (nt) add('+', '폭염: 물통 옆이라 -10%를 피해요', 1);
    else add('-', '폭염: 속도 -10% (물통 옆은 면역)', -1);
  }
  return { score, items };
}

export function badgeOf(score) {
  if (score >= 2) return '▲▲';
  if (score === 1) return '▲';
  if (score <= -2) return '▼▼';
  if (score === -1) return '▼';
  return '―';
}

// 모든 슬롯 평가 + 추천(최고 점수 > 0)/비추천(< 0) 분류
export function evalAll(sim, unit) {
  const map = {};
  let best = -99;
  for (const s of SLOTS) {
    map[s.id] = evalSlot(sim, unit, s);
    best = Math.max(best, map[s.id].score);
  }
  for (const s of SLOTS) {
    const e = map[s.id];
    e.badge = badgeOf(e.score);
    e.best = best > 0 && e.score === best;
    e.bad = e.score < 0;
  }
  return { map, best };
}

export function summaryOf(unit, all) {
  const tops = SLOTS.filter((s) => all.map[s.id].best);
  if (!tops.length) return `${unit.name}: 어디 둬도 큰 차이 없어요. 칸을 누르면 이유가 나와요`;
  const sts = [...new Set(tops.map((s) => s.st))];
  const names = { sow: '씨뿌리기', water: '물주기', guard: '새쫓기', harvest: '수확', haul: '짐나르기' };
  return `${unit.name}: 금색 칸이 추천(${sts.map((x) => names[x]).join('·')}). 칸을 누르면 이유가 나와요`;
}
