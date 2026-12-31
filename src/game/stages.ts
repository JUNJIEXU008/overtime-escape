export type GameMode = 'stage' | 'endless';
export type StageAtmosphere = 'warm' | 'ding' | 'bsod' | 'deadline' | 'boss';
export type BossSpriteKey = 'boss' | 'boss_pm' | 'boss_hr' | 'boss_client';

export type SubGoalKind = 'airdrop' | 'unread' | 'ice' | 'deadline' | 'boss_phases' | 'none';

export interface StageConfig {
  id: number; // 1..5, or 0 for endless
  mode: GameMode;
  name: string;
  shortTitle: string;
  subtitle: string;
  target: number; // 0 = endless; for Stage 5 BOSS this is BOSS max HP (650)
  subGoalKind: SubGoalKind;
  subGoalTarget: number;
  clusterBias: number; // 0..0.4 extra same-color clustering bias for smooth starter combos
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
    name: '早八咖啡局',
    shortTitle: '第1关 · 早八咖啡局',
    subtitle: '咖啡双倍充能+打爆2个冰美式空投箱！',
    target: 180,
    subGoalKind: 'airdrop',
    subGoalTarget: 2,
    clusterBias: 0.34,
    colorCount: 3,
    atmosphere: 'warm',
    spawnStartMs: 840,
    spawnMinMs: 620,
    prefillCount: 26,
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
    starThresholdsSec: [75, 115],
  },
  {
    id: 2,
    mode: 'stage',
    name: '钉钉已读不回',
    shortTitle: '第2关 · 钉钉已读不回',
    subtitle: '拆18个红点锁！每拆3个触发免打扰+天降激光',
    target: 240,
    subGoalKind: 'unread',
    subGoalTarget: 18,
    clusterBias: 0.14,
    colorCount: 3,
    atmosphere: 'ding',
    spawnStartMs: 640,
    spawnMinMs: 460,
    prefillCount: 28,
    maxDemands: 68,
    pushForce: 0.000175,
    restitution: 0.56,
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
    starThresholdsSec: [95, 140],
  },
  {
    id: 3,
    mode: 'stage',
    name: '蓝屏大抢修',
    shortTitle: '第3关 · 蓝屏大抢修',
    subtitle: '开局3×3冰核！碎24块冰+全清冰块系统重启反杀',
    target: 280,
    subGoalKind: 'ice',
    subGoalTarget: 24,
    clusterBias: 0.12,
    colorCount: 3,
    atmosphere: 'bsod',
    spawnStartMs: 640,
    spawnMinMs: 460,
    prefillCount: 28,
    maxDemands: 68,
    pushForce: 0.000175,
    restitution: 0.34,
    obsPool: ['obs_bsod_pc', 'obs_calendar', 'obs_urgent', 'obs_99plus'],
    rushIntervalMs: 9000,
    rushDurationMs: 3000,
    unreadLockCount: 0,
    iceLockCount: 9,
    pancakeEvery: 0,
    deadlineBombEvery: 0,
    megaCrateEvery: 0,
    chainSkillIntervalMs: 0,
    hammerSkillIntervalMs: 0,
    isBoss: false,
    bossSprite: 'boss_pm',
    bossQuotes: PM_QUOTES,
    starThresholdsSec: [105, 155],
  },
  {
    id: 4,
    mode: 'stage',
    name: '画饼与死线',
    shortTitle: '第4关 · 画饼与死线',
    subtitle: '4色全开！拆10颗彩色死线（同色秒拆晕HR）',
    target: 320,
    subGoalKind: 'deadline',
    subGoalTarget: 10,
    clusterBias: 0.12,
    colorCount: 4,
    atmosphere: 'deadline',
    spawnStartMs: 610,
    spawnMinMs: 440,
    prefillCount: 28,
    maxDemands: 68,
    pushForce: 0.00018,
    restitution: 0.3,
    obsPool: ['obs_urgent', 'obs_ppt', 'obs_calendar', 'obs_99plus'],
    rushIntervalMs: 0,
    rushDurationMs: 0,
    unreadLockCount: 0,
    iceLockCount: 0,
    pancakeEvery: 5,
    deadlineBombEvery: 4,
    megaCrateEvery: 0,
    chainSkillIntervalMs: 0,
    hammerSkillIntervalMs: 0,
    isBoss: false,
    bossSprite: 'boss_hr',
    bossQuotes: HR_QUOTES,
    starThresholdsSec: [115, 165],
  },
  {
    id: 5,
    mode: 'stage',
    name: '终极甲方爸爸',
    shortTitle: 'BOSS关 · 甲方爸爸',
    subtitle: '650HP三阶段锁血！P2破双巨箱护盾×2暴击',
    target: 650,
    subGoalKind: 'boss_phases',
    subGoalTarget: 3,
    clusterBias: 0.14,
    colorCount: 4,
    atmosphere: 'boss',
    spawnStartMs: 590,
    spawnMinMs: 420,
    prefillCount: 26,
    maxDemands: 68,
    pushForce: 0.000185,
    restitution: 0.32,
    obsPool: ['obs_urgent', 'obs_ppt', 'obs_99plus', 'obs_voice60'],
    rushIntervalMs: 0,
    rushDurationMs: 0,
    unreadLockCount: 0,
    iceLockCount: 0,
    pancakeEvery: 0,
    deadlineBombEvery: 0,
    megaCrateEvery: 0,
    chainSkillIntervalMs: 7000,
    hammerSkillIntervalMs: 7000,
    isBoss: true,
    bossSprite: 'boss_client',
    bossQuotes: CLIENT_BOSS_QUOTES,
    starThresholdsSec: [140, 200],
  },
];

export const ENDLESS_STAGE: StageConfig = {
  id: 0,
  mode: 'endless',
  name: '无尽摸鱼',
  shortTitle: '无尽摸鱼 · 周目挑战',
  subtitle: '每240份晋升周目！周一~周五轮番机制+Buff3选1',
  target: 0,
  subGoalKind: 'none',
  subGoalTarget: 0,
  clusterBias: 0.12,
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
