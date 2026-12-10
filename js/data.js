// 제멋대로 농장 — 데이터 정의 (유닛·스테이션·작물·케미·날씨)

// ---- 격자 슬롯 (논리 좌표, 4열×6행) ----
// 화면 방향에 따라 렌더러가 좌표만 변환한다. 시뮬레이션은 이 좌표로 고정.
export const GRID_W = 4, GRID_H = 6;

export const SLOTS = [
  // 씨뿌리기 3
  { id: 'sow0', st: 'sow', gx: 1, gy: 0 },
  { id: 'sow1', st: 'sow', gx: 2, gy: 0 },
  { id: 'sow2', st: 'sow', gx: 0, gy: 1 },
  // 물주기 4
  { id: 'water0', st: 'water', gx: 1, gy: 1 },
  { id: 'water1', st: 'water', gx: 2, gy: 1 },
  { id: 'water2', st: 'water', gx: 3, gy: 1 },
  { id: 'water3', st: 'water', gx: 0, gy: 4 },
  // 새쫓기 3
  { id: 'guard0', st: 'guard', gx: 0, gy: 2 },
  { id: 'guard1', st: 'guard', gx: 1, gy: 2 },
  { id: 'guard2', st: 'guard', gx: 1, gy: 4 },
  // 수확 4
  { id: 'harvest0', st: 'harvest', gx: 2, gy: 2 },
  { id: 'harvest1', st: 'harvest', gx: 3, gy: 2 },
  { id: 'harvest2', st: 'harvest', gx: 0, gy: 3 },
  { id: 'harvest3', st: 'harvest', gx: 1, gy: 3 },
  // 짐나르기 3
  { id: 'haul0', st: 'haul', gx: 2, gy: 3 },
  { id: 'haul1', st: 'haul', gx: 3, gy: 3 },
  { id: 'haul2', st: 'haul', gx: 2, gy: 4 },
];

export const POND = { gx: 0, gy: 0 };
export const TROUGH = { gx: 3, gy: 0 };
export const CART = { gx: 3, gy: 4 };
export const GRASS_CELLS = [ [0,5],[1,5],[2,5],[3,5] ];

// 인접(맨해튼 거리 1)
export function adjacent(a, b) {
  return Math.abs(a.gx - b.gx) + Math.abs(a.gy - b.gy) === 1;
}

// ---- 스테이션 ----
export const STATIONS = {
  sow:     { label: '씨뿌리기', short: '씨', work: 3.0, next: 'water'   },
  water:   { label: '물주기',   short: '물', work: 3.5, next: 'guard'   },
  guard:   { label: '새쫓기',   short: '새', work: 4.0, next: 'harvest' },
  harvest: { label: '수확',     short: '수', work: 3.5, next: 'haul'    },
  haul:    { label: '짐나르기', short: '짐', work: 3.0, next: null      },
};
export const ST_ORDER = ['sow', 'water', 'guard', 'harvest', 'haul'];

// ---- 작물 ----
export const CROPS = [
  { id: 'carrot',  name: '당근',   price: 100 },
  { id: 'turnip',  name: '순무',   price: 120 },
  { id: 'wheat',   name: '밀',     price: 130 },
  { id: 'cabbage', name: '양배추', price: 150 },
  { id: 'tomato',  name: '토마토', price: 180 },
];
// 스테이션별 작물 스프라이트 접미사
export const CROP_SPRITE = { sow: 'sprout', water: 'mid', guard: 'mature', harvest: 'crate' };

// ---- 유닛 ----
export const UNITS = [
  {
    id: 'goat', name: '번개', species: '염소', sprite: 'goat', speed: 1.5,
    quirk: '태업', quirkDesc: '최고 속도지만 10초쯤 일하면 풀을 뜯으러 새요. 이탈 전 2초간 꼬리를 파닥여요.',
    quirkHint: '곧 이탈해요',
    quirkInterval: 10,
  },
  {
    id: 'turtle', name: '만복', species: '거북', sprite: 'turtle', speed: 0.6,
    quirk: '물 특화', quirkDesc: '느리지만 물주기 특화. 만복이 준 물은 50% 확률로 한 개 더 자라요. 절대 태업 없음.',
    quirkHint: '느리지만 성실',
    quirkInterval: 0,
  },
  {
    id: 'sheep', name: '솜솜', species: '양', sprite: 'sheep', speed: 1.0,
    quirk: '수면', quirkDesc: '일하다가 수시로 쿨쿨 잠들어요. 탭해서 깨워주세요. 하품이 전조예요.',
    quirkHint: '자주 잠들어요',
    quirkInterval: 14,
  },
  {
    id: 'chicken', name: '꼬꼬', species: '닭', sprite: 'chicken', speed: 1.0,
    quirk: '승부욕', quirkDesc: '인접 칸에 동료가 있으면 승부욕으로 30% 가속. 혼자면 오히려 10% 느려져요.',
    quirkHint: '동료 옆에 두기',
    quirkInterval: 0,
  },
  {
    id: 'duck', name: '꽥꽥', species: '오리', sprite: 'duck', speed: 1.1,
    quirk: '산만', quirkDesc: '일하다 갑자기 연못으로 첨벙! 30% 확률로 물고기를 물어와요(+300G). 금방 돌아와요.',
    quirkHint: '가끔 연못으로',
    quirkInterval: 18,
  },
  {
    id: 'cow', name: '힘줄', species: '소', sprite: 'cow', speed: 1.0,
    quirk: '우직', quirkDesc: '우직한 일꾼. 짐나르기에서 상자를 2개씩 운반해요. 꽥꽥이 옆에 착지하면 놀라요.',
    quirkHint: '짐 2개 운반',
    quirkInterval: 0,
  },
];

// ---- 케미 (인접 배치 발동) ----
export const CHEMS = [
  {
    id: 'rival', pair: ['chicken', 'goat'], name: '승부 라이벌', icon: '💥',
    desc: '둘 다 속도 1.3배! 하지만 가끔 옥신각신 둘 다 3초 정지.',
  },
  {
    id: 'lullaby', pair: ['turtle', 'sheep'], name: '느린 자장가', icon: '♪',
    desc: '만복의 콧노래에 솜솜이 숙면 → 자면서도 1.5배 속도로 일해요!',
  },
  {
    id: 'peck', pair: ['duck', 'sheep'], name: '쪼아 깨우기', icon: '❤',
    desc: '꽥꽥이 자는 솜솜을 쪼아서 바로 깨워요.',
  },
  {
    id: 'anchor', pair: ['goat', 'cow'], name: '든든 콤비', icon: '⚓',
    desc: '힘줄이 옆에 있으면 번개의 태업 타이머 2배, 힘줄 운반 +1.',
  },
  {
    id: 'hurry', pair: ['turtle', 'chicken'], name: '느림보와 급한 성격', icon: '💧',
    desc: '꼬꼬가 만복을 재촉. 만복은 무던하고 꼬꼬만 10% 가속.',
  },
];

// ---- 날씨 ----
export const WEATHERS = {
  sunny:  { name: '맑음', icon: 'sun',  desc: '평년 기온, 일하기 좋은 날' },
  cloudy: { name: '흐림', icon: 'cloud', desc: '선선한 날씨' },
  rain:   { name: '비',   icon: 'rain', desc: '물주기 자동 · 개구리 출현 · 솜솜이 더 졸아요' },
  heat:   { name: '폭염', icon: 'heat', desc: '전원 -10% · 물통 인접 칸은 면역' },
};
export const WEATHER_ROLL = [ ['sunny', 0.45], ['cloudy', 0.2], ['rain', 0.25], ['heat', 0.1] ];

// ---- 규칙 상수 ----
export const RULES = {
  daysPerSeason: 5,
  dayLength: 75,           // 초
  slotCap: 4,              // 슬롯 입/출력 버퍼 상한
  fishPrice: 300,
  fishChance: 0.3,
  chiefWindow: [20, 50],   // 이장님 등장 시각 범위
  chiefWarn: 3,            // 경고 시간
  chiefWalk: 6,            // 순찰 걷는 시간
  crowEvery: [8, 14],      // 까마귀 출현 간격
  crowStealDelay: 2.5,
  goals: [5000, 2500],     // 대박/풍작 기준 (시즌 총 판매액)
  goatWander: 6,           // 번개 이탈 시간
  duckDash: 4,             // 꽥꽥 연못 체류
  sheepYawn: 2,            // 솜솜 하품 전조
  goatTell: 2,             // 번개 꼬리 전조
  rivalStop: 3,            // 라이벌 싸움 정지
  heartCap: 3,
};

export const SAVE_KEY = 'quirky-farm-save-v1';
