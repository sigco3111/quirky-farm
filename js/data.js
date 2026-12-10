// 제멋대로 농장 — 데이터 정의 (쉬운 룰 버전)
// 한 줄 목표: 90초 안에 코인 목표를 채워 별 3개!

export const COLS = 3;
export const MAX_PLOTS = 12;

// 시즌 작물 (시즌마다 하나씩 바뀜, 5종 순환)
export const CROPS = [
  { id: 'carrot',  name: '당근',   price: 35 },
  { id: 'turnip',  name: '순무',   price: 42 },
  { id: 'wheat',   name: '밀',     price: 48 },
  { id: 'cabbage', name: '양배추', price: 55 },
  { id: 'tomato',  name: '토마토', price: 65 },
];

// 밭 한 칸의 작업 단계: 심기 → 물주기 → (자라기) → 수확
export const STAGES = [
  { key: 'sow',     label: '심는 중',   work: 3.0 },
  { key: 'water',   label: '물 주는 중', work: 3.5 },
  { key: 'grow',    label: '자라는 중', work: 0 },
  { key: 'harvest', label: '수확 중',   work: 3.0 },
];
export const GROW_TIME = 3.0;

// 동물 6종 (특기는 모두 플러스 효과) + 희귀 변종(같은 특기 +25% 속도, 금빛)
export const SPECIES = [
  { id: 'goat',    name: '번개', species: '염소', sprite: 'goat',    hint: '모든 일이 빨라요' },
  { id: 'turtle',  name: '만복', species: '거북', sprite: 'turtle',  hint: '물주기 2배 빠름' },
  { id: 'chicken', name: '꼬꼬', species: '닭',   sprite: 'chicken', hint: '심기가 빨라요' },
  { id: 'duck',    name: '꽥꽥', species: '오리', sprite: 'duck',    hint: '가끔 물고기 +40' },
  { id: 'cow',     name: '힘줄', species: '소',   sprite: 'cow',     hint: '수확량 2배' },
  { id: 'sheep',   name: '솜솜', species: '양',   sprite: 'sheep',   hint: '옆 동물 응원 +15%' },
];
// 동물 id: 기본 'goat', 희귀 'goat+' (금빛)
export function animalInfo(id) {
  const rare = id.endsWith('+');
  const base = SPECIES.find((s) => s.id === id.replace('+', ''));
  return { ...base, id, rare, name: rare ? `금빛 ${base.name}` : base.name };
}
export const START_ANIMALS = ['goat', 'turtle', 'chicken'];
export const ALL_ANIMALS = [...SPECIES.map((s) => s.id), ...SPECIES.map((s) => s.id + '+')];

export const RULES = {
  roundTime: 90,
  roundsPerSeason: 5,
  goals: [300, 600, 1000],     // 별 1/2/3 (1시즌 기준)
  seasonGoalGrowth: 1.3,       // 시즌마다 목표 +30%
  startPlots: 6,
  fishBonus: 40, fishChance: 0.2,
  cheer: 0.15,
  rareSpeed: 1.25,
};

// 별 상점 (4종). max=0은 상한 없음
export const SHOP = [
  { id: 'speed', name: '튼튼한 일꾼', desc: '모든 동물 속도 +5%', base: 3, step: 1, max: 0 },
  { id: 'coin',  name: '든든한 씨앗 주머니', desc: '판 시작 코인 +40', base: 4, step: 2, max: 5 },
  { id: 'time',  name: '긴 해', desc: '한 판 시간 +5초', base: 5, step: 2, max: 6 },
  { id: 'pick',  name: '넓은 시야', desc: '보상 선택지 +1', base: 8, step: 0, max: 1 },
];
export function shopCost(it, lv) { return it.base + it.step * lv; }

export const SAVE_KEY = 'quirky-farm-save-v2';
