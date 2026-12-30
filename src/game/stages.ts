export type GameMode = 'stage' | 'endless';
export type StageAtmosphere = 'warm' | 'ding' | 'bsod' | 'deadline' | 'boss';
export type BossSpriteKey = 'boss' | 'boss_pm' | 'boss_hr' | 'boss_client';

export interface StageConfig {
  id: number; // 1..5, or 0 for endless
  mode: GameMode;
  name: string;
  shortTitle: string;
  subtitle: string;
  target: number; // 0 = endless; for Stage 5 BOSS this is BOSS max HP (240)
  colorCount: 3 | 4;
  atmosphere: StageAtmosphere;
  spawnStartMs: number;
  spawnMinMs: number;
  prefillCount: number;
  maxDemands: number;
  pushForce: number;
  restitution: number;
  obsPool: string[];
  rushIntervalMs: number;
  rushDurationMs: number;
  unreadLockCount: number; // Stage 2 initial unread dot locks
  iceLockCount: number; // Stage 3 initial 2-HP BSOD ice locks
  pancakeEvery: number; // Stage 4 heavy pancake every N spawns
  deadlineBombEvery: number; // Stage 4 & Endless 5s countdown bomb every N spawns
  megaCrateEvery: number; // Stage 5 BOSS mega crate every N spawns
  chainSkillIntervalMs: number; // Stage 5 BOSS active skill 1 (board chains)
  hammerSkillIntervalMs: number; // Stage 5 BOSS active skill 2 (red line + hammer slam)
  isBoss: boolean;
  bossSprite: BossSpriteKey;
  bossQuotes: string[];
  starThresholdsSec: [number, number];
}

const DEFAULT_BOSS_QUOTES = [
  '今晚必须上线！',
  '再改最后一版！',
  '这需求很简单！',
  '明天一早要！',
  '顺便做个PPT！',
];

const PM_QUOTES = [
  '对齐一下颗粒度！',
  '系统蓝屏重启下就行！',
  '拉个五分钟小会！',
  '这个排期不能动！',
];

const HR_QUOTES = [
  '年底给你画个大饼！',
  '死线前必须交付！',
  '年轻人多锻炼锻炼！',
  '公司不会亏待你的！',
];

const CLIENT_BOSS_QUOTES = [
  '再改最后一版！',
  '我要五彩斑斓的黑！',
  '预算砍半效果翻倍！',
  '感觉不对再换一版！',
  '先给我出十版方案！',
];

export const STAGES: StageConfig[] = [
  {
    id: 1,
    mode: 'stage',
    name: '需求轰炸',
    shortTitle: '第1关 · 需求轰炸',
    subtitle: '3色热身爽消，驳回日常需求！',
    target: 120,
    colorCount: 3,
    atmosphere: 'warm',
    spawnStartMs: 820,
    spawnMinMs: 620,
    prefillCount: 28,
    maxDemands: 65,
    pushForce: 0.00014,
    restitution: 0.28,
    obsPool: ['obs_urgent', 'obs_ppt', 'obs_99plus'],
    rushIntervalMs: 0,
    rushDurationMs: 0,
    unreadLockCount: 0,
    iceLockCount: 0,
    pancakeEvery: 0,
    deadlineBombEvery: 0,
    megaCrateEvery: 0,
    chainSkillIntervalMs: 0,
    hammerSkillIntervalMs: 0,
    isBoss: false,
    bossSprite: 'boss',
    bossQuotes: DEFAULT_BOSS_QUOTES,
    starThresholdsSec: [60, 95],
  },
  {
    id: 2,
    mode: 'stage',
    name: '钉钉轰炸',
    shortTitle: '第2关 · 钉钉轰炸',
    subtitle: '60秒语音条+高弹99+，消除相邻解未读锁！',
    target: 150,
    colorCount: 3,
    atmosphere: 'ding',
    spawnStartMs: 740,
    spawnMinMs: 560,
    prefillCount: 30,
    maxDemands: 65,
    pushForce: 0.000165,
    restitution: 0.54,
    obsPool: ['obs_99plus', 'obs_99plus', 'obs_voice60', 'obs_urgent'],
    rushIntervalMs: 0,
    rushDurationMs: 0,
    unreadLockCount: 6,
    iceLockCount: 0,
    pancakeEvery: 0,
    deadlineBombEvery: 0,
    megaCrateEvery: 0,
    chainSkillIntervalMs: 0,
    hammerSkillIntervalMs: 0,
    isBoss: false,
    bossSprite: 'boss',
    bossQuotes: ['钉钉已读快回！', '60秒语音听一下！', '群里@你了没看见？', '红点清一下！'],
    starThresholdsSec: [72, 110],
  },
  {
    id: 3,
    mode: 'stage',
    name: '系统蓝屏',
    shortTitle: '第3关 · 系统蓝屏',
    subtitle: '产品经理登场！2血蓝屏冰冻+12秒催命连发',
    target: 180,
    colorCount: 3,
    atmosphere: 'bsod',
    spawnStartMs: 680,
    spawnMinMs: 500,
    prefillCount: 30,
    maxDemands: 65,
    pushForce: 0.00017,
    restitution: 0.34,
    obsPool: ['obs_bsod_pc', 'obs_calendar', 'obs_urgent', 'obs_99plus'],
    rushIntervalMs: 12000,
    rushDurationMs: 3000,
    unreadLockCount: 0,
    iceLockCount: 6,
    pancakeEvery: 0,
    deadlineBombEvery: 0,
    megaCrateEvery: 0,
    chainSkillIntervalMs: 0,
    hammerSkillIntervalMs: 0,
    isBoss: false,
    bossSprite: 'boss_pm',
    bossQuotes: PM_QUOTES,
    starThresholdsSec: [85, 125],
  },
  {
    id: 4,
    mode: 'stage',
    name: '死线炸弹',
    shortTitle: '第4关 · 死线炸弹',
    subtitle: 'HR画大饼+5秒死线炸弹+4色红牛棋盘！',
    target: 210,
    colorCount: 4,
    atmosphere: 'deadline',
    spawnStartMs: 640,
    spawnMinMs: 470,
    prefillCount: 30,
    maxDemands: 65,
    pushForce: 0.000175,
    restitution: 0.3,
    obsPool: ['obs_urgent', 'obs_ppt', 'obs_calendar', 'obs_99plus'],
    rushIntervalMs: 0,
    rushDurationMs: 0,
    unreadLockCount: 0,
    iceLockCount: 0,
    pancakeEvery: 4,
    deadlineBombEvery: 6,
    megaCrateEvery: 0,
    chainSkillIntervalMs: 0,
    hammerSkillIntervalMs: 0,
    isBoss: false,
    bossSprite: 'boss_hr',
    bossQuotes: HR_QUOTES,
    starThresholdsSec: [95, 140],
  },
  {
    id: 5,
    mode: 'stage',
    name: '甲方爸爸',
    shortTitle: 'BOSS关 · 甲方爸爸',
    subtitle: '独立血条+铁链锁盘+红线重锤+终版巨箱！',
    target: 240,
    colorCount: 4,
    atmosphere: 'boss',
    spawnStartMs: 600,
    spawnMinMs: 440,
    prefillCount: 28,
    maxDemands: 65,
    pushForce: 0.00018,
    restitution: 0.32,
    obsPool: ['obs_urgent', 'obs_ppt', 'obs_99plus', 'obs_voice60'],
    rushIntervalMs: 0,
    rushDurationMs: 0,
    unreadLockCount: 0,
    iceLockCount: 0,
    pancakeEvery: 0,
    deadlineBombEvery: 0,
    megaCrateEvery: 5,
    chainSkillIntervalMs: 9000,
    hammerSkillIntervalMs: 11000,
    isBoss: true,
    bossSprite: 'boss_client',
    bossQuotes: CLIENT_BOSS_QUOTES,
    starThresholdsSec: [110, 155],
  },
];

export const ENDLESS_STAGE: StageConfig = {
  id: 0,
  mode: 'endless',
  name: '无尽摸鱼',
  shortTitle: '无尽摸鱼 · 挑战极限',
  subtitle: '3色升4色，混入未读锁与死线炸弹！',
  target: 0,
  colorCount: 3,
  atmosphere: 'warm',
  spawnStartMs: 760,
  spawnMinMs: 390,
  prefillCount: 28,
  maxDemands: 65,
  pushForce: 0.00016,
  restitution: 0.34,
  obsPool: ['obs_urgent', 'obs_ppt', 'obs_99plus', 'obs_voice60', 'obs_bsod_pc', 'obs_calendar'],
  rushIntervalMs: 22000,
  rushDurationMs: 3000,
  unreadLockCount: 3,
  iceLockCount: 0,
  pancakeEvery: 8,
  deadlineBombEvery: 9,
  megaCrateEvery: 0,
  chainSkillIntervalMs: 0,
  hammerSkillIntervalMs: 0,
  isBoss: false,
  bossSprite: 'boss',
  bossQuotes: [...DEFAULT_BOSS_QUOTES, ...PM_QUOTES, ...HR_QUOTES, ...CLIENT_BOSS_QUOTES],
  starThresholdsSec: [999, 999],
};

export function getStageConfig(stageId: number): StageConfig {
  if (stageId === 0) return ENDLESS_STAGE;
  return STAGES.find((s) => s.id === stageId) ?? STAGES[0];
}
