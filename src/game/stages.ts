export type GameMode = 'stage' | 'endless';

export interface StageConfig {
  id: number; // 1..5, or 0 for endless
  mode: GameMode;
  name: string;
  shortTitle: string;
  subtitle: string;
  target: number; // 0 = endless (no cap)
  spawnStartMs: number;
  spawnMinMs: number;
  prefillCount: number;
  maxDemands: number;
  pushForce: number;
  restitution: number;
  ping99Weight: number; // probability of obs_99plus
  rushIntervalMs: number; // >0 for Stage 3 periodic double-speed rush
  rushDurationMs: number;
  heavyFolderEvery: number; // >0 for Stage 4 (every Nth spawn drops 1.35x 2-HP folder)
  megaCrateEvery: number; // >0 for Stage 5 BOSS (every Nth spawn drops mega crate)
  isBoss: boolean;
  bossSprite: 'boss' | 'boss_client';
  bossQuotes: string[];
  starThresholdsSec: [number, number]; // [3-star max sec, 2-star max sec]
}

const DEFAULT_BOSS_QUOTES = [
  '今晚必须上线！',
  '再改最后一版！',
  '这需求很简单！',
  '明天一早要！',
  '顺便做个PPT！',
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
    subtitle: '常规需求密集来袭，热身反击！',
    target: 120,
    spawnStartMs: 800,
    spawnMinMs: 620,
    prefillCount: 30,
    maxDemands: 65,
    pushForce: 0.00014,
    restitution: 0.28,
    ping99Weight: 0.34,
    rushIntervalMs: 0,
    rushDurationMs: 0,
    heavyFolderEvery: 0,
    megaCrateEvery: 0,
    isBoss: false,
    bossSprite: 'boss',
    bossQuotes: DEFAULT_BOSS_QUOTES,
    starThresholdsSec: [60, 95],
  },
  {
    id: 2,
    mode: 'stage',
    name: '钉钉连环',
    shortTitle: '第2关 · 钉钉连环',
    subtitle: '高弹力 99+ 红点轰炸，推力升级！',
    target: 150,
    spawnStartMs: 720,
    spawnMinMs: 560,
    prefillCount: 32,
    maxDemands: 65,
    pushForce: 0.00017,
    restitution: 0.56,
    ping99Weight: 0.62,
    rushIntervalMs: 0,
    rushDurationMs: 0,
    heavyFolderEvery: 0,
    megaCrateEvery: 0,
    isBoss: false,
    bossSprite: 'boss',
    bossQuotes: ['钉钉已读快回！', '群里@你了没看见？', '红点清一下！', '马上拉个小会！'],
    starThresholdsSec: [70, 105],
  },
  {
    id: 3,
    mode: 'stage',
    name: '紧急开会',
    shortTitle: '第3关 · 紧急开会',
    subtitle: '每15秒触发3秒「催命连发」双倍吐出！',
    target: 180,
    spawnStartMs: 660,
    spawnMinMs: 500,
    prefillCount: 32,
    maxDemands: 65,
    pushForce: 0.000175,
    restitution: 0.34,
    ping99Weight: 0.4,
    rushIntervalMs: 15000,
    rushDurationMs: 3000,
    heavyFolderEvery: 0,
    megaCrateEvery: 0,
    isBoss: false,
    bossSprite: 'boss',
    bossQuotes: ['全员立刻进会议室！', '对齐一下颗粒度！', '这个会只开五分钟！', '复盘一下底层逻辑！'],
    starThresholdsSec: [80, 120],
  },
  {
    id: 4,
    mode: 'stage',
    name: '临时加急',
    shortTitle: '第4关 · 临时加急',
    subtitle: '掉落双血量「加急大文件」，需连击击碎！',
    target: 210,
    spawnStartMs: 600,
    spawnMinMs: 460,
    prefillCount: 34,
    maxDemands: 65,
    pushForce: 0.00018,
    restitution: 0.3,
    ping99Weight: 0.34,
    rushIntervalMs: 0,
    rushDurationMs: 0,
    heavyFolderEvery: 4,
    megaCrateEvery: 0,
    isBoss: false,
    bossSprite: 'boss',
    bossQuotes: ['领导临时要的！', '最高优先级插队！', '下班前给我一版！', '这个很急先做！'],
    starThresholdsSec: [90, 135],
  },
  {
    id: 5,
    mode: 'stage',
    name: '甲方爸爸',
    shortTitle: 'BOSS关 · 甲方爸爸',
    subtitle: '终版改稿巨箱降临！需6连消或炸弹击碎',
    target: 240,
    spawnStartMs: 560,
    spawnMinMs: 420,
    prefillCount: 32,
    maxDemands: 65,
    pushForce: 0.00019,
    restitution: 0.32,
    ping99Weight: 0.35,
    rushIntervalMs: 18000,
    rushDurationMs: 3000,
    heavyFolderEvery: 0,
    megaCrateEvery: 5,
    isBoss: true,
    bossSprite: 'boss_client',
    bossQuotes: CLIENT_BOSS_QUOTES,
    starThresholdsSec: [105, 150],
  },
];

export const ENDLESS_STAGE: StageConfig = {
  id: 0,
  mode: 'endless',
  name: '无尽摸鱼',
  shortTitle: '无尽摸鱼 · 挑战极限',
  subtitle: '无目标上限，节奏随时间平滑提速！',
  target: 0,
  spawnStartMs: 760,
  spawnMinMs: 380,
  prefillCount: 30,
  maxDemands: 65,
  pushForce: 0.000165,
  restitution: 0.34,
  ping99Weight: 0.38,
  rushIntervalMs: 22000,
  rushDurationMs: 3000,
  heavyFolderEvery: 7,
  megaCrateEvery: 0,
  isBoss: false,
  bossSprite: 'boss',
  bossQuotes: [...DEFAULT_BOSS_QUOTES, ...CLIENT_BOSS_QUOTES],
  starThresholdsSec: [999, 999],
};

export function getStageConfig(stageId: number): StageConfig {
  if (stageId === 0) return ENDLESS_STAGE;
  return STAGES.find((s) => s.id === stageId) ?? STAGES[0];
}
