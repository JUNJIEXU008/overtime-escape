import Phaser from 'phaser';
import { AUDIO_ASSETS } from './audioAssets';
import { getStageConfig, type StageConfig } from './stages';
import { DEFAULT_SETTINGS, type UserSettings } from './storage';
import { createProceduralParticleTextures } from './textures';
import type {
  EndlessBuffId,
  EndlessBuffOption,
  GameCallbacks,
  LockType,
  SpecialType,
  TileColor,
} from './types';

const COLS = 9;
const ROWS = 9;
const COMBO_WINDOW_MS = 3000;
const IDLE_HINT_MS = 3000;
const FREEZE_DURATION_MS = 8000;
const SFX_MASTER_SCALE = 0.28;
const SHORT_SFX_WINDOW_MS = 75;
const SHORT_SFX_MAX_CONCURRENT = 2;
const SINGLE_SLOT_SFX = new Set([
  'laser',
  'blast',
  'resign',
  'powerup',
  'boost',
  'epic_sparkle',
  'boss_rage',
  'freeze',
  'ice_snap',
]);

const ALL_COLORS: TileColor[] = ['coffee', 'fish', 'leave', 'redbull'];
const TILE_TEXTURES: Record<TileColor, string> = {
  coffee: 'tile_coffee',
  fish: 'tile_fish',
  leave: 'tile_leave',
  redbull: 'tile_redbull',
};
const TILE_TINTS: Record<TileColor, number> = {
  coffee: 0xf59e0b,  // 琥珀金
  fish: 0x0ea5e9,    // 电光蓝
  leave: 0x10b981,   // 翡翠绿
  redbull: 0xef4444, // 炽烈红
};
const COLOR_LABELS: Record<TileColor, string> = {
  coffee: '咖啡',
  fish: '摸鱼',
  leave: '假条',
  redbull: '红牛',
};
const COLOR_BADGE_BG: Record<TileColor, string> = {
  coffee: '#b45309',
  fish: '#0369a1',
  leave: '#047857',
  redbull: '#b91c1c',
};
const SPECIAL_SPRITES: Record<Exclude<SpecialType, 'none'>, string> = {
  laser: 'special_laser',
  bomb: 'special_bomb',
  resign: 'special_resign',
};
const COMIC_WORDS = ['驳回需求！', '已读不回！', '准点下班！', '需求打回！', '拒绝画饼！'];
const WORKER_QUOTES = ['救命要通宵了！', '我还没吃晚饭！', '别再提需求了！', '我想准点下班！'];

type HapticTier = 'small' | 'combo34' | 'combo5plus' | 'laser' | 'bomb' | 'ultimate';
type BubbleMood = 'normal' | 'angry' | 'hype';
type ClearTier = 1 | 2 | 3 | 4;

interface VfxSheetDef {
  key: string;
  file: string;
  fw: number;
  fh: number;
  frames: number;
  fps: number;
  repeat?: number;
}

const VFX_SHEETS: readonly VfxSheetDef[] = [
  { key: 'vfx_explosion_6x5', file: 'assets/vfx/vfx_explosion_6x5.png', fw: 355, fh: 355, frames: 30, fps: 42 },
  { key: 'vfx_star_explosion_6x5', file: 'assets/vfx/vfx_star_explosion_6x5.png', fw: 140, fh: 130, frames: 30, fps: 40 },
  { key: 'vfx_big_hit_6x5', file: 'assets/vfx/vfx_big_hit_6x5.png', fw: 557, fh: 553, frames: 30, fps: 48 },
  { key: 'vfx_impact_white_6x4', file: 'assets/vfx/vfx_impact_white_6x4.png', fw: 291, fh: 376, frames: 24, fps: 48 },
  { key: 'vfx_electric_ring_6x5', file: 'assets/vfx/vfx_electric_ring_6x5.png', fw: 265, fh: 265, frames: 30, fps: 42 },
  { key: 'vfx_fire_ring_6x5', file: 'assets/vfx/vfx_fire_ring_6x5.png', fw: 421, fh: 425, frames: 30, fps: 42 },
  { key: 'vfx_lightstreaks_6x5', file: 'assets/vfx/vfx_lightstreaks_6x5.png', fw: 517, fh: 515, frames: 30, fps: 38 },
  { key: 'vfx_charge_7x6', file: 'assets/vfx/vfx_charge_7x6.png', fw: 321, fh: 371, frames: 42, fps: 48 },
  { key: 'vfx_wavy_blue_6x5', file: 'assets/vfx/vfx_wavy_blue_6x5.png', fw: 437, fh: 437, frames: 30, fps: 34 },
  { key: 'vfx_wavy_purple_6x5', file: 'assets/vfx/vfx_wavy_purple_6x5.png', fw: 453, fh: 337, frames: 30, fps: 34 },
  { key: 'vfx_vortex_6x5', file: 'assets/vfx/vfx_vortex_6x5.png', fw: 427, fh: 431, frames: 30, fps: 30, repeat: -1 },
  { key: 'vfx_freezing_10x9', file: 'assets/vfx/vfx_freezing_10x9.png', fw: 100, fh: 111, frames: 90, fps: 48 },
];

const ENDLESS_BOSS_ROTATION: Array<{
  day: string;
  sprite: 'boss' | 'boss_pm' | 'boss_hr' | 'boss_client';
  atmosphere: 'ding' | 'bsod' | 'deadline' | 'boss';
  title: string;
  quote: string;
  voice: string;
}> = [
  { day: '周一', sprite: 'boss', atmosphere: 'ding', title: '加班老板(红点)', quote: '周一早会，未读红点全员清掉！', voice: 'voice_boss_angry1' },
  { day: '周二', sprite: 'boss_pm', atmosphere: 'bsod', title: '产品经理(蓝屏)', quote: '周二系统蓝屏，临时插个急单！', voice: 'voice_pm_rush' },
  { day: '周三', sprite: 'boss_hr', atmosphere: 'deadline', title: '画饼HR(死线)', quote: '周三死线冲刺，年底给你画大饼！', voice: 'voice_hr_deadline' },
  { day: '周四', sprite: 'boss_client', atmosphere: 'boss', title: '甲方爸爸(巨箱)', quote: '周四终版巨箱，我要五彩斑斓的黑！', voice: 'voice_client_rage' },
  { day: '周五', sprite: 'boss_client', atmosphere: 'boss', title: '全员大乱斗', quote: '周五通宵决战，全员机制齐发！', voice: 'voice_client_shield' },
];

const ENDLESS_BUFF_POOL: readonly EndlessBuffOption[] = [
  { id: 'double_espresso', name: '双倍浓缩', desc: '咖啡消除充能+80%，更快触发6秒摸鱼暴走', tag: '暴走充能' },
  { id: 'read_no_reply', name: '已读不回', desc: '需求山推进推力降低18%，工位更稳固', tag: '防推稳盘' },
  { id: 'paid_poop', name: '带薪拉屎', desc: '每次消除额外向右拉回安全区+8px', tag: '回撤续航' },
  { id: 'rectify_office', name: '整顿职场', desc: '所有攻击溅射半径+25%，多炸1个需求', tag: '范围爆破' },
  { id: 'turbo_charge', name: '极速充能', desc: '4连消即可合成激光，特殊块更频发', tag: '技能狂潮' },
  { id: 'anti_roll_rebound', name: '防卷反震', desc: '额外解锁1次「绝地拍桌」保命机会', tag: '保命反杀' },
];

const WORKER_RETORTS: Array<{ text: string; voice: string }> = [
  { text: '已读不回，明天再说！', voice: 'voice_worker_retort1' },
  { text: '收到，但我不改！', voice: 'voice_worker_retort2' },
  { text: '别画饼了，准点下班！', voice: 'voice_worker_retort3' },
  { text: '驳回需求，先溜了！', voice: 'voice_worker_bigclear' },
];

const VOICE_POOLS = {
  workerRetort: ['voice_worker_retort1', 'voice_worker_retort2', 'voice_worker_retort3'],
  workerPoke: ['voice_worker_poke1', 'voice_worker_poke2'],
  bossTaunt: ['voice_boss_start', 'voice_boss_urgent', 'voice_boss_angry1', 'voice_boss_angry2'],
  bossBeg: ['voice_boss_beg1', 'voice_boss_beg2'],
  pmTaunt: ['voice_pm_line', 'voice_pm_align', 'voice_pm_rush', 'voice_pm_bsod'],
  hrTaunt: ['voice_hr_line', 'voice_hr_pancake', 'voice_hr_deadline', 'voice_hr_team'],
  clientTaunt: ['voice_client_hammer', 'voice_client_rage', 'voice_boss_urgent'],
};

let persistentBgmSound: Phaser.Sound.BaseSound | undefined;
let persistentBgmKey: string | undefined;

interface BoardTile {
  row: number;
  col: number;
  color: TileColor;
  special: SpecialType;
  lockType: LockType;
  lockHp: number;
  container: Phaser.GameObjects.Container;
  bg: Phaser.GameObjects.Image;
  icon: Phaser.GameObjects.Image;
  aura?: Phaser.GameObjects.Image;
  lockSprite?: Phaser.GameObjects.Image;
}

type DemandKind = 'normal' | 'pancake' | 'deadline' | 'mega' | 'airdrop';

interface DemandBody {
  sprite: Phaser.Physics.Matter.Image;
  kind: DemandKind;
  hp: number;
  exitedMezz: boolean;
  dying: boolean;
  glow?: Phaser.GameObjects.Image;
  badge?: Phaser.GameObjects.Text;
  deadlineEnd?: number;
  lastTickSec?: number;
  deadlineColor?: TileColor;
}

export class GameScene extends Phaser.Scene {
  private callbacks!: GameCallbacks;

  // Dynamic layout & Retina DPR metrics
  private viewW = 390;
  private viewH = 844;
  private dpr = 1;
  private bufW = 390;
  private bufH = 844;
  private baseCamScrollX = 0;
  private baseCamScrollY = 0;
  private punchShakeTween?: Phaser.Tweens.Tween;
  private punchShakeState = { y: 0 };
  private stageTop = 68;
  private stageBottom = 330;
  private stageH = 262;
  private mezzY = 186;
  private mezzW = 250;
  private floorY = 322;
  private vortexX = 36;
  private vortexY = 280;
  private loseX = 60;
  private cellSize = 40;
  private boardX = 15;
  private boardY = 370;

  // Stage & session state
  private stageCfg: StageConfig = getStageConfig(1);
  private onHome = true;
  private bestEndless = 0;
  private grid: (BoardTile | null)[][] = [];
  private isStarted = false;
  private isPaused = false;
  private isEnded = false;
  private lastTapMs = 0;
  private lastInputMs = 0;
  private cleared = 0;
  private combo = 0;
  private maxCombo = 0;
  private lastClearTime = 0;
  private startTime = 0;
  private pausedAccumMs = 0;
  private pauseStartMs = 0;
  private spawnCounter = 0;
  private rushEndTime = 0;
  private nextRushTime = 0;
  private rushActive = false;
  private nextChainSkillTime = 0;
  private nextHammerSkillTime = 0;
  private nextBossSkillTime = 0;
  private bossSkillIntervalMs = 0;
  private bossSkillToggle = false;
  private hammerWarnActive = false;
  private bossBrokenUntil = 0;
  private workerAttackUntil = 0;
  private bossDamageBrokenState = false;
  private lastBossSweatTime = 0;
  private nearFinishBannerShown = false;
  private koActive = false;
  private koTaps = 0;
  private koEndTime = 0;
  private koFinishing = false;
  private koOverlayContainer?: Phaser.GameObjects.Container;
  private koPromptText?: Phaser.GameObjects.Text;
  private koReticleG?: Phaser.GameObjects.Graphics;
  private koBossBaseY = 0;
  private koTimerEvent?: Phaser.Time.TimerEvent;
  private workerCrying = false;
  private bossPhase2 = false;
  private bossPhase: 1 | 2 | 3 = 1;
  private bossWeakUntil = 0;
  private nextRageBombTime = 0;
  private subGoalProgress = 0;
  private unreadStreakCounter = 0;
  private nextAirdropTime = 0;
  private stage1SprintTriggered = false;
  private feverGauge = 0;
  private feverRampageUntil = 0;
  private deskSlamUsed = false;
  private buffModalPaused = false;
  private endlessBuffs: Record<EndlessBuffId, number> = {
    double_espresso: 0,
    read_no_reply: 0,
    paid_poop: 0,
    rectify_office: 0,
    turbo_charge: 0,
    anti_roll_rebound: 0,
  };
  private nextDingEventTime = 0;
  private nextBsodEventTime = 0;
  private endlessTier = 0;
  private endlessNewRecordReached = false;
  private nextEndlessEventTime = 0;
  private fever10Played = false;
  private fever50Played = false;
  private bigGroupTiles: BoardTile[] = [];
  private lastRetortTime = -9999;
  private lastBubbleZoneByAnchor: Record<string, number> = {};
  private voiceQueues: Record<string, string[]> = {};
  private lastVoiceByPool: Record<string, string> = {};
  private audioPrewarmed = false;

  // Props, settings & freeze
  private bombCount = 2;
  private shuffleCount = 2;
  private freezeCount = 1;
  private bombMode = false;
  private muted = false;
  private settings: UserSettings = { ...DEFAULT_SETTINGS };
  private settingsPaused = false;
  private hitstopActive = false;
  private freezeEndTime = 0;

  // Idle hint tracking
  private hintTiles: BoardTile[] = [];
  private hintTweens: Phaser.Tweens.Tween[] = [];

  // Visual layers & upper stage entities
  private bgBase!: Phaser.GameObjects.Rectangle;
  private lowerBg!: Phaser.GameObjects.Graphics;
  private trayG!: Phaser.GameObjects.Graphics;
  private slotsG!: Phaser.GameObjects.Graphics;
  private boardLayer!: Phaser.GameObjects.Container;
  private boardMaskG!: Phaser.GameObjects.Graphics;
  private officeBg!: Phaser.GameObjects.Image;
  private stageMaskG!: Phaser.GameObjects.Graphics;
  private warmOverlay!: Phaser.GameObjects.Graphics;
  private stageFxG!: Phaser.GameObjects.Graphics;
  private bossAlertOverlay!: Phaser.GameObjects.Graphics;
  private bossIceBox?: Phaser.GameObjects.Graphics;
  private dingBannerContainer?: Phaser.GameObjects.Container;
  private bsodFlashContainer?: Phaser.GameObjects.Container;
  private mezzG!: Phaser.GameObjects.Graphics;
  private shaftG!: Phaser.GameObjects.Graphics;
  private floorG!: Phaser.GameObjects.Graphics;
  private frostOverlay!: Phaser.GameObjects.Graphics;
  private leftDangerGlow!: Phaser.GameObjects.Graphics;
  private suctionG!: Phaser.GameObjects.Graphics;
  private vLabelBg!: Phaser.GameObjects.Graphics;
  private vLabelText!: Phaser.GameObjects.Text;

  private staticWalls: MatterJS.BodyType[] = [];
  private boss!: Phaser.GameObjects.Image;
  private bossBaseX = 110;
  private bossBaseY = 188;
  private printer!: Phaser.GameObjects.Image;
  private vortex!: Phaser.GameObjects.Image;
  private vortexAnim!: Phaser.GameObjects.Sprite;
  private vortexGlow!: Phaser.GameObjects.Image;
  private vortexParticles!: Phaser.GameObjects.Particles.ParticleEmitter;
  private feverBorderG!: Phaser.GameObjects.Graphics;
  private bossChargeBarG!: Phaser.GameObjects.Graphics;
  private dangerVignetteG!: Phaser.GameObjects.Graphics;
  private bigGroupGlowG!: Phaser.GameObjects.Graphics;
  private snowEmitter!: Phaser.GameObjects.Particles.ParticleEmitter;
  private workerBody!: MatterJS.BodyType;
  private workerSprite!: Phaser.GameObjects.Image;
  private workerSlideTargetX: number | null = null;
  private workerSlideEndTime = 0;
  private workerBaseScale = 1;
  private bossBaseScale = 1;
  private printerBaseScale = 1;
  private sweatEmitter!: Phaser.GameObjects.Particles.ParticleEmitter;
  private demands: DemandBody[] = [];
  private spawnTimer?: Phaser.Time.TimerEvent;
  private lastAlarmTime = 0;
  private lastBossBubbleTime = 0;
  private lastWorkerBubbleTime = 0;
  private dangerLevel = 0;

  // Kenney WebGL Additive VFX emitters & BGM
  private starEmitter!: Phaser.GameObjects.Particles.ParticleEmitter;
  private sparkEmitter!: Phaser.GameObjects.Particles.ParticleEmitter;
  private fireEmitter!: Phaser.GameObjects.Particles.ParticleEmitter;
  private smokeEmitter!: Phaser.GameObjects.Particles.ParticleEmitter;
  private shardEmitter!: Phaser.GameObjects.Particles.ParticleEmitter;
  private confettiEmitter!: Phaser.GameObjects.Particles.ParticleEmitter;
  private bgmSound?: Phaser.Sound.BaseSound;
  private bgmRateCurrent = 1.0;
  private bgmDuckCurrent = 1.0;
  private activeVoice?: Phaser.Sound.BaseSound;
  private activeLongSfx: Record<string, Phaser.Sound.BaseSound> = {};
  private lastSfxTime: Record<string, number> = {};
  private recentSfxTimestamps: number[] = [];
  private lastAutoVoiceTime = -9999;
  private lastManualVoiceTime = -9999;

  // Interactive pokes & printer jam easter egg
  private bossPokeTimestamps: number[] = [];
  private printerJamUntil = 0;
  private jamCooldownUntil = 0;
  private workerCheerCooldownUntil = 0;
  private interactionCounts = { boss: 0, worker: 0, printer: 0, jam: 0 };

  constructor() {
    super('GameScene');
  }

  public setCallbacks(cb: GameCallbacks): void {
    this.callbacks = cb;
  }

  public setInitialState(
    cssW: number,
    cssH: number,
    dpr: number,
    bufW: number,
    bufH: number,
    stageId: number,
    bestEndless: number,
    muted: boolean,
    settings: UserSettings
  ): void {
    this.viewW = cssW;
    this.viewH = cssH;
    this.dpr = dpr;
    this.bufW = bufW;
    this.bufH = bufH;
    this.stageCfg = getStageConfig(stageId);
    this.bestEndless = bestEndless;
    this.muted = muted;
    this.settings = { ...settings };
  }

  public setBestEndless(val: number): void {
    this.bestEndless = val;
  }

  public applySettings(next: UserSettings): void {
    this.settings = { ...next };
    this.syncBgmVolume();
    if (!this.settings.voiceEnabled && this.activeVoice) {
      this.activeVoice.stop();
      this.activeVoice.destroy();
      this.activeVoice = undefined;
    }
  }

  public setSettingsOpen(open: boolean): void {
    if (!this.isStarted || this.isEnded || this.onHome) return;
    if (open) {
      if (!this.isPaused && !this.settingsPaused) {
        this.settingsPaused = true;
        this.pauseStartMs = this.time.now;
        this.matter.world.pause();
        this.syncBgmVolume();
      }
    } else if (this.settingsPaused) {
      this.settingsPaused = false;
      if (!this.isPaused) {
        this.pausedAccumMs += this.time.now - this.pauseStartMs;
        this.lastInputMs = this.time.now;
        this.matter.world.resume();
        this.syncBgmVolume();
      }
    }
  }

  public applyViewportLayout(cssW: number, cssH: number, dpr: number, bufW: number, bufH: number): void {
    this.dpr = dpr;
    this.bufW = bufW;
    this.bufH = bufH;
    if (!this.scene || !this.scene.isActive() || !this.cameras?.main) {
      this.viewW = cssW;
      this.viewH = cssH;
      return;
    }
    this.applyCameraDpr(cssW, cssH, dpr, bufW, bufH);
    this.applyLayout(cssW, cssH);
  }

  private applyCameraDpr(cssW: number, cssH: number, dpr: number, bufW: number, bufH: number): void {
    const cam = this.cameras.main;
    this.baseCamScrollX = -(bufW - cssW) / 2;
    this.baseCamScrollY = -(bufH - cssH) / 2;
    cam.setViewport(0, 0, bufW, bufH);
    cam.setZoom(dpr);
    cam.setScroll(this.baseCamScrollX, this.baseCamScrollY);
  }

  preload(): void {
    const sprites = [
      'bg_office',
      'bg_server_bsod',
      'bg_meeting_hr',
      'bg_boss_penthouse',
      'boss',
      'boss_broken',
      'boss_pm',
      'boss_pm_broken',
      'boss_hr',
      'boss_hr_broken',
      'boss_client',
      'boss_client_broken',
      'printer',
      'worker',
      'worker_attack',
      'worker_cry',
      'vortex',
      'tile_coffee',
      'tile_fish',
      'tile_leave',
      'tile_redbull',
      'special_laser',
      'special_bomb',
      'special_resign',
      'overlay_ice_lock',
      'overlay_chain_lock',
      'overlay_unread_lock',
      'obs_coffee_airdrop',
      'obs_urgent',
      'obs_ppt',
      'obs_99plus',
      'obs_voice60',
      'obs_bsod_pc',
      'obs_calendar',
      'obs_pancake',
      'obs_bomb_deadline',
      'obs_hammer',
      'obs_mega_crate',
      'vfx_explosion_burst',
      'vfx_ice_shards',
    ];
    for (const key of sprites) {
      this.load.image(key, `assets/sprites/${key}.png`);
    }

    const vfx = [
      'pt_star',
      'pt_glow',
      'pt_ring',
      'pt_fire',
      'pt_smoke',
      'pt_spark',
      'pt_flare',
      'pt_shard',
    ];
    for (const key of vfx) {
      this.load.image(key, `assets/vfx/${key}.png`);
    }

    for (const sheet of VFX_SHEETS) {
      this.load.spritesheet(sheet.key, sheet.file, {
        frameWidth: sheet.fw,
        frameHeight: sheet.fh,
      });
    }

    for (const [key, url] of Object.entries(AUDIO_ASSETS)) {
      this.load.audio(key, url);
    }
  }

  private registerVfxAnims(): void {
    for (const sheet of VFX_SHEETS) {
      if (this.anims.exists(sheet.key)) continue;
      if (!this.textures.exists(sheet.key)) continue;
      const tex = this.textures.get(sheet.key);
      const maxFrames = Math.max(1, Math.min(sheet.frames, tex.frameTotal - 1));
      this.anims.create({
        key: sheet.key,
        frames: this.anims.generateFrameNumbers(sheet.key, { start: 0, end: maxFrames - 1 }),
        frameRate: sheet.fps,
        repeat: sheet.repeat ?? 0,
      });
    }
  }

  private playVfxAnim(
    key: string,
    x: number,
    y: number,
    opts?: {
      displaySize?: number;
      displayW?: number;
      displayH?: number;
      tint?: number;
      alpha?: number;
      angle?: number;
      depth?: number;
      blendMode?: Phaser.BlendModes;
      frameRate?: number;
    }
  ): Phaser.GameObjects.Sprite | null {
    if (!this.anims.exists(key) || !this.textures.exists(key)) return null;
    const sp = this.add
      .sprite(x, y, key)
      .setBlendMode(opts?.blendMode ?? Phaser.BlendModes.ADD)
      .setDepth(Math.min(opts?.depth ?? 34, 34.8))
      .setAlpha(opts?.alpha ?? 1);
    if (opts?.displayW && opts?.displayH) {
      sp.setDisplaySize(opts.displayW, opts.displayH);
    } else if (opts?.displaySize) {
      sp.setDisplaySize(opts.displaySize, opts.displaySize);
    }
    if (opts?.tint !== undefined) sp.setTint(opts.tint);
    if (opts?.angle !== undefined) sp.setAngle(opts.angle);
    sp.play({ key, frameRate: opts?.frameRate });
    sp.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => {
      if (sp.active) sp.destroy();
    });
    return sp;
  }

  private flashScreen(color: number, alpha: number, duration: number, depth = 34.6): void {
    const rect = this.add
      .rectangle(0, 0, this.viewW, this.viewH, color, alpha)
      .setOrigin(0, 0)
      .setDepth(Math.min(depth, 34.9))
      .setBlendMode(Phaser.BlendModes.ADD);
    this.tweens.add({
      targets: rect,
      alpha: 0,
      duration,
      ease: 'Quad.easeOut',
      onComplete: () => rect.destroy(),
    });
  }

  private dimScreen(color: number, alpha: number, holdMs: number, fadeMs = 180, depth = 30.5): void {
    const rect = this.add
      .rectangle(0, 0, this.viewW, this.viewH, color, 0)
      .setOrigin(0, 0)
      .setDepth(Math.min(depth, 33));
    this.tweens.add({
      targets: rect,
      alpha,
      duration: 70,
      ease: 'Quad.easeOut',
      onComplete: () => {
        this.tweens.add({
          targets: rect,
          alpha: 0,
          duration: fadeMs,
          delay: holdMs,
          ease: 'Quad.easeIn',
          onComplete: () => rect.destroy(),
        });
      },
    });
  }

  private resetBossTransform(): void {
    if (!this.boss?.active) return;
    this.tweens.killTweensOf(this.boss);
    this.boss.setPosition(this.bossBaseX, this.bossBaseY);
    this.boss.setScale(this.bossBaseScale);
    this.boss.setAngle(0);
  }

  create(): void {
    createProceduralParticleTextures(this);
    this.registerVfxAnims();

    this.isStarted = !this.onHome;
    this.isPaused = false;
    this.settingsPaused = false;
    this.isEnded = false;
    this.lastTapMs = 0;
    this.lastInputMs = this.time.now;
    this.cleared = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.lastClearTime = 0;
    this.startTime = this.time.now;
    this.pausedAccumMs = 0;
    this.spawnCounter = 0;
    this.rushEndTime = 0;
    this.rushActive = false;
    this.nextRushTime =
      this.stageCfg.rushIntervalMs > 0 ? this.time.now + this.stageCfg.rushIntervalMs : 0;
    this.nextChainSkillTime = 0;
    this.nextHammerSkillTime = 0;
    this.bossSkillToggle = false;
    this.nextDingEventTime = this.stageCfg.id === 2 ? this.time.now + 7000 : 0;
    this.nextBsodEventTime = this.stageCfg.id === 3 ? this.time.now + 9000 : 0;
    this.nextAirdropTime = this.stageCfg.id === 1 ? this.time.now + 11000 : 0;
    this.bossSkillIntervalMs =
      this.stageCfg.id === 2
        ? 7000
        : this.stageCfg.id === 3
          ? 9000
          : this.stageCfg.id === 4
            ? 5000
            : this.stageCfg.isBoss
              ? 7000
              : 0;
    this.nextBossSkillTime = this.stageCfg.isBoss ? this.time.now + 7000 : 0;
    this.hammerWarnActive = false;
    this.bossBrokenUntil = 0;
    this.workerAttackUntil = 0;
    this.bossDamageBrokenState = false;
    this.lastBossSweatTime = 0;
    this.nearFinishBannerShown = false;
    this.koActive = false;
    this.koTaps = 0;
    this.koEndTime = 0;
    this.koFinishing = false;
    this.koOverlayContainer = undefined;
    this.koPromptText = undefined;
    this.koReticleG = undefined;
    this.koTimerEvent = undefined;
    this.workerCrying = false;
    this.bossPhase2 = false;
    this.bossPhase = 1;
    this.bossWeakUntil = 0;
    this.nextRageBombTime = 0;
    this.subGoalProgress = 0;
    this.unreadStreakCounter = 0;
    this.stage1SprintTriggered = false;
    this.feverGauge = 0;
    this.feverRampageUntil = 0;
    this.deskSlamUsed = false;
    this.buffModalPaused = false;
    this.endlessBuffs = {
      double_espresso: 0,
      read_no_reply: 0,
      paid_poop: 0,
      rectify_office: 0,
      turbo_charge: 0,
      anti_roll_rebound: 0,
    };
    this.endlessTier = 0;
    this.endlessNewRecordReached = false;
    this.nextEndlessEventTime = this.stageCfg.mode === 'endless' ? this.time.now + 14000 : 0;
    this.fever10Played = false;
    this.fever50Played = false;
    this.bigGroupTiles = [];
    this.lastRetortTime = -9999;
    this.lastBubbleZoneByAnchor = {};
    this.bossIceBox = undefined;
    this.dingBannerContainer = undefined;
    this.bsodFlashContainer = undefined;

    this.bombCount = 2;
    this.shuffleCount = 2;
    this.freezeCount = 1;
    this.bombMode = false;
    this.hitstopActive = false;
    this.freezeEndTime = 0;
    this.demands = [];
    this.staticWalls = [];
    this.hintTiles = [];
    this.hintTweens = [];
    this.dangerLevel = 0;
    this.lastAlarmTime = 0;
    this.lastBossBubbleTime = this.time.now + 1200;
    this.lastWorkerBubbleTime = 0;
    this.workerSlideTargetX = null;
    this.workerSlideEndTime = 0;
    this.lastSfxTime = {};
    this.lastAutoVoiceTime = -9999;
    this.lastManualVoiceTime = -9999;
    this.bossPokeTimestamps = [];
    this.printerJamUntil = 0;
    this.jamCooldownUntil = 0;
    this.workerCheerCooldownUntil = 0;
    this.interactionCounts = { boss: 0, worker: 0, printer: 0, jam: 0 };

    this.sound.mute = this.muted;

    this.createSceneObjects();
    this.applyCameraDpr(this.viewW, this.viewH, this.dpr, this.bufW, this.bufH);
    this.applyLayout(this.viewW, this.viewH);
    this.initBoard();
    this.prefillDemandMountain(this.stageCfg.prefillCount);
    this.bindInput();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.stopActiveVoice();
      for (const snd of Object.values(this.activeLongSfx)) {
        try {
          snd.stop();
          snd.destroy();
        } catch {
          // ignore
        }
      }
      this.activeLongSfx = {};
    });

    this.spawnTimer = this.time.addEvent({
      delay: this.stageCfg.spawnStartMs,
      loop: true,
      callback: () => this.onSpawnTick(),
    });

    if (!this.isStarted) {
      this.matter.world.pause();
    } else {
      this.startBgm();
      this.showStageIntroBanner();
      this.time.delayedCall(350, () => {
        if (!this.isEnded && !this.onHome) {
          this.spawnSpeechBubble(
            this.boss.x,
            this.boss.y - this.boss.displayHeight - 10,
            this.stageCfg.bossQuotes[0],
            this.stageCfg.isBoss
          );
          const startVoice =
            this.stageCfg.id === 2
              ? 'voice_boss_urgent'
              : this.stageCfg.id === 3
                ? 'voice_pm_line'
                : this.stageCfg.id === 4
                  ? 'voice_hr_line'
                  : this.stageCfg.id === 5
                    ? 'voice_client_hammer'
                    : 'voice_boss_start';
          this.playVoice(startVoice, false);
        }
      });
    }

    this.emitHud();
    this.callbacks?.onComboUpdate({ combo: 0, ratio: 0, fever: false });
    this.callbacks?.onFreezeUpdate(0);
    this.callbacks?.onRushUpdate(false);
    this.exposeDebugHook();
  }

  private getActiveColors(): TileColor[] {
    if (this.stageCfg.mode === 'endless' && this.cleared >= 60) {
      return ALL_COLORS;
    }
    return this.stageCfg.colorCount === 4 ? ALL_COLORS : ALL_COLORS.slice(0, 3);
  }

  private createSceneObjects(): void {
    this.bgBase = this.add.rectangle(0, 0, 100, 100, 0x161a28).setOrigin(0, 0).setDepth(0);
    this.lowerBg = this.add.graphics().setDepth(1);
    this.trayG = this.add.graphics().setDepth(2);
    this.slotsG = this.add.graphics().setDepth(3);
    this.boardLayer = this.add.container(0, 0).setDepth(22);
    this.boardMaskG = this.make.graphics();
    this.boardLayer.setMask(this.boardMaskG.createGeometryMask());

    this.officeBg = this.add.image(0, 0, this.getStageBgKey(this.stageCfg.atmosphere)).setDepth(4);
    this.stageMaskG = this.make.graphics();
    this.officeBg.setMask(this.stageMaskG.createGeometryMask());

    this.warmOverlay = this.add.graphics().setDepth(5);
    this.stageFxG = this.add.graphics().setDepth(5.3).setBlendMode(Phaser.BlendModes.ADD);
    this.bossAlertOverlay = this.add.graphics().setDepth(5.5).setAlpha(0);
    this.shaftG = this.add.graphics().setDepth(6);
    this.mezzG = this.add.graphics().setDepth(8);
    this.suctionG = this.add.graphics().setDepth(13.5).setBlendMode(Phaser.BlendModes.ADD);
    this.floorG = this.add.graphics().setDepth(18);
    this.frostOverlay = this.add.graphics().setDepth(18).setAlpha(0);
    this.leftDangerGlow = this.add.graphics().setDepth(19).setAlpha(0);

    this.boss = this.add.image(0, 0, this.stageCfg.bossSprite).setOrigin(0.5, 1).setDepth(10);
    this.printer = this.add.image(0, 0, 'printer').setOrigin(0.5, 1).setDepth(10);

    this.vortexGlow = this.add
      .image(0, 0, 'pt_glow')
      .setTint(0xa855f7)
      .setAlpha(0.75)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(9);
    this.vortex = this.add.image(0, 0, 'vortex').setOrigin(0.5, 0.5).setDepth(11);
    this.vortexAnim = this.add
      .sprite(0, 0, 'vfx_vortex_6x5')
      .setOrigin(0.5, 0.5)
      .setTint(0xc084fc)
      .setAlpha(0.9)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(11.6);
    if (this.anims.exists('vfx_vortex_6x5')) {
      this.vortexAnim.play('vfx_vortex_6x5');
    }

    this.feverBorderG = this.add.graphics().setDepth(49).setBlendMode(Phaser.BlendModes.ADD);
    this.bossChargeBarG = this.add.graphics().setDepth(17.5);
    this.dangerVignetteG = this.add.graphics().setDepth(48.8);
    this.bigGroupGlowG = this.add.graphics().setDepth(24.5).setBlendMode(Phaser.BlendModes.ADD);
    this.snowEmitter = this.add
      .particles(0, 0, 'pt_star', {
        x: { min: 0, max: 420 },
        y: -10,
        speedX: { min: -35, max: 35 },
        speedY: { min: 95, max: 210 },
        scale: { start: 0.22, end: 0.05 },
        alpha: { start: 0.9, end: 0 },
        rotate: { min: 0, max: 360 },
        lifespan: { min: 1400, max: 2400 },
        frequency: 36,
        tint: [0xe0f2fe, 0x7dd3fc, 0xffffff],
        blendMode: 'ADD',
        emitting: false,
      })
      .setDepth(48.5);

    this.vortexParticles = this.add
      .particles(0, 0, 'pt_star', {
        speed: { min: 14, max: 34 },
        scale: { start: 0.24, end: 0 },
        alpha: { start: 0.9, end: 0 },
        lifespan: 680,
        frequency: 115,
        tint: [0xc084fc, 0xe879f9, 0x818cf8],
        blendMode: 'ADD',
        emitZone: {
          type: 'edge',
          source: new Phaser.Geom.Circle(0, 0, 24),
          quantity: 12,
        },
      })
      .setDepth(12);

    this.vLabelBg = this.add.graphics().setDepth(16);
    this.vLabelText = this.add
      .text(0, 0, '通宵加班', {
        fontSize: '10px',
        fontStyle: 'bold',
        color: '#f3e8ff',
        fontFamily: '-apple-system, PingFang SC, Microsoft YaHei, sans-serif',
        resolution: this.dpr,
      })
      .setOrigin(0.5)
      .setDepth(17);

    this.workerBody = this.matter.add.rectangle(180, 280, 42, 54, {
      friction: 0.08,
      frictionAir: 0.16,
      restitution: 0.06,
      density: 0.0046,
      label: 'worker',
    });
    this.matter.body.setInertia(this.workerBody, Infinity);
    this.workerSprite = this.add.image(180, 280, 'worker').setOrigin(0.5, 0.54).setDepth(14);

    this.sweatEmitter = this.add
      .particles(0, 0, 'sweat_drop', {
        speedX: { min: -45, max: 45 },
        speedY: { min: -90, max: -40 },
        gravityY: 250,
        scale: { start: 0.62, end: 0.2 },
        alpha: { start: 0.95, end: 0 },
        lifespan: 500,
        emitting: false,
      })
      .setDepth(16);

    // Kenney CC0 WebGL Particle Emitters
    this.starEmitter = this.add
      .particles(0, 0, 'pt_star', {
        speed: { min: 55, max: 175 },
        scale: { start: 0.34, end: 0 },
        alpha: { start: 1, end: 0 },
        rotate: { min: 0, max: 360 },
        lifespan: { min: 240, max: 420 },
        blendMode: 'ADD',
        emitting: false,
      })
      .setDepth(42);

    this.sparkEmitter = this.add
      .particles(0, 0, 'pt_spark', {
        speed: { min: 70, max: 210 },
        scale: { start: 0.3, end: 0 },
        alpha: { start: 1, end: 0 },
        rotate: { min: 0, max: 360 },
        lifespan: { min: 210, max: 390 },
        blendMode: 'ADD',
        emitting: false,
      })
      .setDepth(42.5);

    this.fireEmitter = this.add
      .particles(0, 0, 'pt_fire', {
        speed: { min: 45, max: 165 },
        scale: { start: 0.42, end: 0.05 },
        alpha: { start: 0.95, end: 0 },
        rotate: { min: 0, max: 360 },
        lifespan: { min: 260, max: 480 },
        tint: [0xfef08a, 0xfb923c, 0xef4444],
        blendMode: 'ADD',
        emitting: false,
      })
      .setDepth(43.5);

    this.smokeEmitter = this.add
      .particles(0, 0, 'pt_smoke', {
        speed: { min: 25, max: 95 },
        scale: { start: 0.28, end: 0.65 },
        alpha: { start: 0.5, end: 0 },
        rotate: { min: 0, max: 360 },
        lifespan: { min: 380, max: 660 },
        tint: 0xcbd5e1,
        emitting: false,
      })
      .setDepth(41);

    this.shardEmitter = this.add
      .particles(0, 0, 'pt_shard', {
        speed: { min: 75, max: 210 },
        gravityY: 360,
        scale: { start: 0.32, end: 0.06 },
        alpha: { start: 1, end: 0 },
        rotate: { min: 0, max: 360 },
        lifespan: { min: 300, max: 540 },
        blendMode: 'ADD',
        emitting: false,
      })
      .setDepth(43);

    this.confettiEmitter = this.add
      .particles(0, 0, 'confetti_shard', {
        speed: { min: 90, max: 260 },
        angle: { min: 200, max: 340 },
        gravityY: 420,
        rotate: { min: 0, max: 360 },
        scale: { start: 0.92, end: 0.42 },
        alpha: { start: 1, end: 0 },
        lifespan: { min: 520, max: 920 },
        tint: [0xfbbf24, 0x38bdf8, 0x4ade80, 0xfb7185, 0xc084fc, 0xffffff],
        emitting: false,
      })
      .setDepth(45);
  }

  private applyLayout(w: number, h: number): void {
    const prevW = this.viewW;
    const prevFloorY = this.floorY;
    this.viewW = Math.max(300, Math.round(w));
    this.viewH = Math.max(480, Math.round(h));

    const hudTopEl = document.getElementById('hud-top');
    const hudBottomEl = document.getElementById('hud-bottom');
    const hudTopH = Math.round(hudTopEl?.getBoundingClientRect().height || 66);
    const hudBottomH = Math.round(hudBottomEl?.getBoundingClientRect().height || 54);

    const availH = Math.max(320, this.viewH - hudTopH - hudBottomH);
    const stageRatio = this.viewH < 700 ? 0.355 : 0.37;
    this.stageTop = hudTopH;
    this.stageH = Math.max(170, Math.min(286, Math.round(availH * stageRatio)));
    this.stageBottom = this.stageTop + this.stageH;

    const boardAvailH = Math.max(250, this.viewH - this.stageBottom - hudBottomH);
    this.cellSize = Math.max(
      28,
      Math.floor(Math.min((this.viewW - 18) / COLS, (boardAvailH - 14) / ROWS))
    );
    const boardW = this.cellSize * COLS;
    const boardH = this.cellSize * ROWS;
    this.boardX = Math.floor((this.viewW - boardW) / 2);
    this.boardY = Math.floor(this.stageBottom + (boardAvailH - boardH) / 2);

    this.mezzY = this.stageTop + Math.round(this.stageH * 0.44);
    this.mezzW = Math.round(this.viewW * 0.64);
    this.floorY = this.stageBottom - 8;
    this.vortexX = Math.max(28, Math.round(this.viewW * 0.095));
    this.vortexY = this.floorY - Math.round(Math.min(36, this.stageH * 0.15));
    this.loseX = this.vortexX + Math.round(Math.min(24, this.stageH * 0.11));

    this.callbacks?.onLayoutUpdate({
      comboBarTop: this.stageBottom,
      freezePillTop: this.stageTop + 6,
    });
    this.vLabelText.setResolution(this.dpr);

    this.bgBase.setSize(this.viewW, this.viewH);

    this.lowerBg.clear();
    this.lowerBg.fillGradientStyle(0x1f2538, 0x1f2538, 0x141826, 0x141826, 1);
    this.lowerBg.fillRect(0, this.stageBottom, this.viewW, this.viewH - this.stageBottom);

    this.trayG.clear();
    this.trayG.fillStyle(0x0c0f19, 0.55);
    this.trayG.fillRoundedRect(this.boardX - 7, this.boardY - 7, boardW + 14, boardH + 16, 16);
    this.trayG.fillStyle(0x283049, 0.92);
    this.trayG.fillRoundedRect(this.boardX - 6, this.boardY - 7, boardW + 12, boardH + 14, 14);
    this.trayG.lineStyle(1.5, 0xfef3c7, 0.18);
    this.trayG.strokeRoundedRect(this.boardX - 6, this.boardY - 7, boardW + 12, boardH + 14, 14);

    this.slotsG.clear();
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const sx = this.boardX + c * this.cellSize + 1.5;
        const sy = this.boardY + r * this.cellSize + 1.5;
        this.slotsG.fillStyle((r + c) % 2 === 0 ? 0x1a2033 : 0x1f263c, 0.65);
        this.slotsG.fillRoundedRect(sx, sy, this.cellSize - 3, this.cellSize - 3, 7);
      }
    }

    this.boardMaskG.clear();
    this.boardMaskG.fillStyle(0xffffff);
    this.boardMaskG.fillRect(this.boardX - 4, this.boardY - 4, boardW + 8, boardH + 8);

    this.officeBg.setPosition(this.viewW / 2, this.stageTop + this.stageH / 2);
    const scaleCover = Math.max(this.viewW / this.officeBg.width, this.stageH / this.officeBg.height);
    this.officeBg.setScale(scaleCover);

    this.stageMaskG.clear();
    this.stageMaskG.fillStyle(0xffffff);
    this.stageMaskG.fillRect(0, this.stageTop, this.viewW, this.stageH);

    // Per-stage atmosphere lighting
    this.applyAtmosphereOverlay(this.stageCfg.atmosphere);

    this.bossAlertOverlay.clear();
    if (this.stageCfg.isBoss) {
      this.bossAlertOverlay.fillGradientStyle(0xf43f5e, 0x9333ea, 0xf43f5e, 0x9333ea, 0.26, 0.26, 0, 0);
      this.bossAlertOverlay.fillRect(0, this.stageTop, this.viewW, 56);
      this.bossAlertOverlay.lineStyle(2, 0xf43f5e, 0.65);
      this.bossAlertOverlay.strokeRect(1, this.stageTop + 1, this.viewW - 2, this.stageH - 2);
    }

    const accentColor =
      this.stageCfg.atmosphere === 'boss'
        ? 0xf43f5e
        : this.stageCfg.atmosphere === 'bsod'
          ? 0x38bdf8
          : this.stageCfg.atmosphere === 'deadline'
            ? 0xf97316
            : 0xfbbf24;

    this.shaftG.clear();
    this.shaftG.fillStyle(accentColor, this.stageCfg.isBoss ? 0.13 : 0.08);
    this.shaftG.fillRect(this.mezzW, this.stageTop, this.viewW - this.mezzW, this.stageH);
    this.shaftG.lineStyle(1, accentColor, 0.3);
    this.shaftG.lineBetween(this.mezzW, this.stageTop, this.mezzW, this.mezzY + 11);

    this.mezzG.clear();
    this.mezzG.fillStyle(0x334155, 0.96);
    this.mezzG.fillRect(0, this.mezzY, this.mezzW, 11);
    this.mezzG.fillStyle(accentColor, 0.92);
    this.mezzG.fillRect(0, this.mezzY, this.mezzW, 2.5);
    this.mezzG.fillStyle(0x0f172a, 0.55);
    this.mezzG.fillRect(0, this.mezzY + 11, this.mezzW, 3);

    this.floorG.clear();
    this.floorG.fillStyle(0x1e293b, 1);
    this.floorG.fillRect(0, this.floorY, this.viewW, this.stageBottom - this.floorY + 2);
    this.floorG.fillStyle(accentColor, 0.6);
    this.floorG.fillRect(0, this.floorY, this.viewW, 2);

    this.frostOverlay.clear();
    this.frostOverlay.fillStyle(0x38bdf8, 0.16);
    this.frostOverlay.fillRect(0, this.stageTop, this.viewW, this.stageH);
    // Full-screen icy frosted edges (4 sides + corner crystal bevels)
    this.frostOverlay.lineStyle(8, 0x38bdf8, 0.42);
    this.frostOverlay.strokeRect(4, 4, this.viewW - 8, this.viewH - 8);
    this.frostOverlay.lineStyle(3, 0xe0f2fe, 0.88);
    this.frostOverlay.strokeRect(1.5, 1.5, this.viewW - 3, this.viewH - 3);
    this.frostOverlay.fillStyle(0xbae6fd, 0.26);
    this.frostOverlay.fillTriangle(0, 0, 48, 0, 0, 48);
    this.frostOverlay.fillTriangle(this.viewW, 0, this.viewW - 48, 0, this.viewW, 48);
    this.frostOverlay.fillTriangle(0, this.viewH, 48, this.viewH, 0, this.viewH - 48);
    this.frostOverlay.fillTriangle(this.viewW, this.viewH, this.viewW - 48, this.viewH, this.viewW, this.viewH - 48);
    this.frostOverlay.setDepth(47.5);

    this.leftDangerGlow.clear();
    this.leftDangerGlow.fillGradientStyle(0xef4444, 0xef4444, 0xef4444, 0xef4444, 0.72, 0, 0.72, 0);
    this.leftDangerGlow.fillRect(0, this.stageTop, Math.round(this.viewW * 0.34), this.stageH);

    // Static Matter.js boundaries
    for (const body of this.staticWalls) {
      this.matter.world.remove(body);
    }
    this.staticWalls = [];
    const wallOpts: Phaser.Types.Physics.Matter.MatterBodyConfig = {
      isStatic: true,
      friction: 0.08,
      restitution: 0.16,
    };
    this.staticWalls.push(
      this.matter.add.rectangle(this.mezzW / 2, this.mezzY + 8, this.mezzW, 16, wallOpts),
      this.matter.add.rectangle(this.viewW / 2, this.floorY + 14, this.viewW + 40, 28, wallOpts),
      this.matter.add.rectangle(this.viewW + 10, this.stageTop + this.stageH / 2, 20, this.stageH + 40, wallOpts),
      this.matter.add.rectangle(-10, this.stageTop + this.stageH / 2, 20, this.stageH + 40, wallOpts),
      this.matter.add.rectangle(this.viewW / 2, this.stageTop - 10, this.viewW + 40, 20, wallOpts)
    );

    const printerTargetH = Math.max(46, Math.min(68, Math.round(this.stageH * 0.27)));
    const bossTargetH = Math.max(58, Math.min(84, Math.round(this.stageH * 0.35)));

    this.printerBaseScale = Math.min((printerTargetH * 1.15) / this.printer.width, printerTargetH / this.printer.height);
    this.printer.setScale(this.printerBaseScale);
    const printerX = this.mezzW - Math.round(this.printer.displayWidth * 0.54) - 6;
    this.printer.setPosition(printerX, this.mezzY + 2);

    this.bossBaseScale = Math.min((bossTargetH * 1.1) / this.boss.width, bossTargetH / this.boss.height);
    this.boss.setScale(this.bossBaseScale);
    const bossX = Math.max(42, printerX - Math.round((this.printer.displayWidth + this.boss.displayWidth) * 0.42));
    this.bossBaseX = bossX;
    this.bossBaseY = this.mezzY + 2;
    this.boss.setPosition(this.bossBaseX, this.bossBaseY);

    const vortexTarget = Math.max(52, Math.min(72, Math.round(this.stageH * 0.28)));
    const vScale = Math.min(vortexTarget / this.vortex.width, vortexTarget / this.vortex.height);
    this.vortex.setScale(vScale).setPosition(this.vortexX, this.vortexY);
    this.vortexAnim
      .setPosition(this.vortexX, this.vortexY)
      .setDisplaySize(vortexTarget * 1.5, vortexTarget * 1.5);
    this.vortexGlow
      .setPosition(this.vortexX, this.vortexY)
      .setScale((vortexTarget * 1.55) / Math.max(1, this.vortexGlow.width));
    this.vortexParticles.setPosition(this.vortexX, this.vortexY);

    const labelY = Math.max(this.mezzY + 22, this.vortexY - vortexTarget * 0.56);
    this.vLabelBg.clear();
    this.vLabelBg.fillStyle(0x3b0764, 0.9);
    this.vLabelBg.fillRoundedRect(this.vortexX - 28, labelY - 9, 56, 17, 8.5);
    this.vLabelBg.lineStyle(1, 0xd8b4fe, 0.78);
    this.vLabelBg.strokeRoundedRect(this.vortexX - 28, labelY - 9, 56, 17, 8.5);
    this.vLabelText.setPosition(this.vortexX, labelY - 0.5);

    const workerTargetH = Math.max(48, Math.min(64, Math.round(this.stageH * 0.255)));
    this.workerBaseScale = Math.min((workerTargetH * 1.05) / this.workerSprite.width, workerTargetH / this.workerSprite.height);
    this.workerSprite.setScale(this.workerBaseScale);

    const targetWorkerX =
      prevW > 0 && this.workerBody.position.x > 0
        ? Phaser.Math.Clamp((this.workerBody.position.x / prevW) * this.viewW, this.loseX + 12, this.viewW * 0.56)
        : Math.round(this.viewW * 0.44);
    this.matter.body.setPosition(this.workerBody, {
      x: targetWorkerX,
      y: this.floorY - Math.round(workerTargetH * 0.46),
    });
    this.workerSprite.setPosition(this.workerBody.position.x, this.workerBody.position.y);

    const dy = this.floorY - prevFloorY;
    if (Math.abs(dy) > 1 && this.demands.length > 0) {
      for (const d of this.demands) {
        if (!d.dying && d.sprite.active) {
          d.sprite.setPosition(
            Phaser.Math.Clamp(d.sprite.x, this.vortexX + 30, this.viewW - 14),
            Phaser.Math.Clamp(d.sprite.y + dy, this.stageTop + 16, this.floorY - 14)
          );
        }
      }
    }

    for (let r = 0; r < ROWS; r++) {
      if (!this.grid[r]) continue;
      for (let c = 0; c < COLS; c++) {
        const tile = this.grid[r][c];
        if (!tile) continue;
        const pos = this.cellCenter(r, c);
        tile.container.setPosition(pos.x, pos.y);
        this.resizeTileVisual(tile);
      }
    }
  }

  private resizeTileVisual(tile: BoardTile): void {
    const bgSize = this.cellSize - 2;
    tile.bg.setDisplaySize(bgSize, bgSize);
    const iconMax = Math.round(this.cellSize * (tile.special !== 'none' ? 0.76 : 0.68));
    const iconScale = Math.min(iconMax / tile.icon.width, iconMax / tile.icon.height);
    tile.icon.setVisible(true).setScale(iconScale);
    if (tile.aura) {
      tile.aura.setScale((bgSize * 1.45) / Math.max(1, tile.aura.width));
    }
    if (tile.lockSprite) {
      tile.lockSprite.setDisplaySize(bgSize, bgSize);
    }
  }

  private getStageBgKey(atm: StageConfig['atmosphere']): string {
    switch (atm) {
      case 'bsod':
        return 'bg_server_bsod';
      case 'deadline':
        return 'bg_meeting_hr';
      case 'boss':
        return 'bg_boss_penthouse';
      default:
        return 'bg_office';
    }
  }

  private getCurrentBossBaseKey(): string {
    if (this.stageCfg.mode === 'endless' && this.endlessTier > 0) {
      return ENDLESS_BOSS_ROTATION[this.endlessTier % ENDLESS_BOSS_ROTATION.length].sprite;
    }
    return this.stageCfg.bossSprite;
  }

  private getBossBrokenKey(baseKey?: string): string {
    const key = baseKey ?? this.getCurrentBossBaseKey();
    if (key === 'boss_pm') return 'boss_pm_broken';
    if (key === 'boss_hr') return 'boss_hr_broken';
    if (key === 'boss_client') return 'boss_client_broken';
    return 'boss_broken';
  }

  private applyAtmosphereOverlay(atm: StageConfig['atmosphere']): void {
    const bgKey = this.getStageBgKey(atm);
    if (this.officeBg?.active && this.textures.exists(bgKey)) {
      if (this.officeBg.texture.key !== bgKey) {
        this.officeBg.setTexture(bgKey);
      }
      this.officeBg.setPosition(this.viewW / 2, this.stageTop + this.stageH / 2);
      const scaleCover = Math.max(
        this.viewW / Math.max(1, this.officeBg.width),
        this.stageH / Math.max(1, this.officeBg.height)
      );
      this.officeBg.setScale(scaleCover);
    }

    this.warmOverlay.clear();
    switch (atm) {
      case 'bsod':
        this.warmOverlay.fillGradientStyle(0x0ea5e9, 0x2563eb, 0x0f172a, 0x1e3a8a, 0.26, 0.28, 0.38, 0.38);
        break;
      case 'deadline':
        this.warmOverlay.fillGradientStyle(0xf97316, 0xdc2626, 0x450a0a, 0x1c1917, 0.26, 0.28, 0.38, 0.38);
        break;
      case 'boss':
        this.warmOverlay.fillGradientStyle(0x9333ea, 0xe11d48, 0x3b0764, 0x1e1b4b, 0.32, 0.34, 0.44, 0.44);
        break;
      case 'ding':
        this.warmOverlay.fillGradientStyle(0xf43f5e, 0xfbbf24, 0x2b1224, 0x1e1b2e, 0.2, 0.16, 0.34, 0.32);
        break;
      default:
        this.warmOverlay.fillGradientStyle(0xfef08a, 0xfbbf24, 0x1e1b2e, 0x1e1b2e, 0.16, 0.14, 0.26, 0.26);
        break;
    }
    this.warmOverlay.fillRect(0, this.stageTop, this.viewW, this.stageH);
  }

  private getCompactDemandSize(): number {
    return Math.max(22, Math.min(26, Math.round(this.stageH * 0.122)));
  }

  private pickNormalObsKey(): string {
    return Phaser.Utils.Array.GetRandom(this.stageCfg.obsPool);
  }

  private prefillDemandMountain(count: number): void {
    const itemSize = this.getCompactDemandSize();
    const shaftMinX = this.mezzW + 14;
    const lowerMinX = Math.round(this.viewW * 0.52);
    const rightMaxX = this.viewW - 14;

    for (let i = 0; i < count; i++) {
      const layer = Math.floor(i / 5);
      const col = i % 5;
      const y = Phaser.Math.Clamp(
        this.floorY - 14 - layer * (itemSize * 0.84),
        this.stageTop + 20,
        this.floorY - 12
      );
      const minX = y < this.mezzY + 18 ? shaftMinX : lowerMinX;
      const span = Math.max(24, rightMaxX - minX);
      const x = Phaser.Math.Clamp(
        minX + ((col + 0.5) / 5) * span + Phaser.Math.Between(-4, 4),
        minX,
        rightMaxX
      );
      this.createDemandBody(
        x,
        y,
        itemSize,
        this.pickNormalObsKey(),
        'normal',
        Phaser.Math.FloatBetween(-0.4, 0.2),
        0.1,
        true
      );
    }

    // Seed signature stage obstacles so gimmicks shine immediately
    if (this.stageCfg.id === 4) {
      this.createDemandBody(
        Math.min(this.viewW - 26, this.mezzW + 46),
        this.mezzY + 24,
        34,
        'obs_pancake',
        'pancake',
        -0.3,
        0.4,
        true
      );
      this.createDemandBody(
        Math.min(this.viewW - 26, this.mezzW + 84),
        this.mezzY + 22,
        32,
        'obs_bomb_deadline',
        'deadline',
        -0.2,
        0.4,
        true
      );
    } else if (this.stageCfg.isBoss) {
      this.createDemandBody(
        Math.min(this.viewW - 26, this.mezzW + 46),
        this.mezzY + 26,
        38,
        'obs_mega_crate',
        'mega',
        -0.3,
        0.5,
        true
      );
    }
  }

  private createDemandBody(
    x: number,
    y: number,
    targetSize: number,
    textureKey: string,
    kind: DemandKind,
    vx: number,
    vy: number,
    exitedMezz: boolean
  ): DemandBody {
    const rest =
      textureKey === 'obs_99plus'
        ? Math.min(0.68, this.stageCfg.restitution + 0.14)
        : this.stageCfg.restitution;

    const density =
      kind === 'mega'
        ? 0.0034
        : kind === 'pancake'
          ? 0.0032
          : kind === 'deadline'
            ? 0.0022
            : 0.0017;

    const img = this.matter.add.image(x, y, textureKey, undefined, {
      chamfer: { radius: 4 },
      friction: 0.14,
      frictionAir: 0.014,
      restitution: rest,
      density,
    });

    // Preserve wide bar aspect ratio for obs_voice60!
    let fitScale: number;
    if (textureKey === 'obs_voice60') {
      const targetW = Math.round(targetSize * 1.85);
      const targetH = Math.round(targetSize * 0.92);
      fitScale = Math.min(targetW / img.width, targetH / img.height);
    } else {
      fitScale = Math.min(targetSize / img.width, targetSize / img.height);
    }

    img.setScale(fitScale);
    img.setRectangle(img.displayWidth * 0.85, img.displayHeight * 0.85, {
      chamfer: { radius: 4 },
      friction: 0.14,
      frictionAir: 0.014,
      restitution: rest,
      density,
    });
    img.setDepth(kind === 'mega' || kind === 'deadline' ? 14 : 13);
    img.setVelocity(vx, vy);
    img.setAngularVelocity(Phaser.Math.FloatBetween(-0.1, 0.12));

    let glow: Phaser.GameObjects.Image | undefined;
    let badge: Phaser.GameObjects.Text | undefined;
    let deadlineEnd: number | undefined;
    let lastTickSec: number | undefined;
    let deadlineColor: TileColor | undefined;

    if (kind === 'airdrop') {
      glow = this.add
        .image(x, y, 'pt_glow')
        .setScale((targetSize * 2.2) / 128)
        .setTint(0xfbbf24)
        .setAlpha(0.85)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(12.5);
      img.setTint(0xfffbeb);
      badge = this.add
        .text(x, y - targetSize * 0.6, '冰美式空投', {
          fontSize: '9px',
          fontStyle: 'bold',
          color: '#451a03',
          backgroundColor: '#fde047',
          padding: { x: 4, y: 1 },
          fontFamily: '-apple-system, PingFang SC, Microsoft YaHei, sans-serif',
          resolution: this.dpr,
        })
        .setOrigin(0.5)
        .setDepth(17);
    } else if (kind === 'pancake') {
      glow = this.add
        .image(x, y, 'pt_glow')
        .setScale((targetSize * 1.8) / 128)
        .setTint(0xfbbf24)
        .setAlpha(0.55)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(12.5);
      badge = this.add
        .text(x, y - targetSize * 0.56, '画大饼×2', {
          fontSize: '9px',
          fontStyle: 'bold',
          color: '#fef08a',
          backgroundColor: '#92400e',
          padding: { x: 3, y: 1 },
          fontFamily: '-apple-system, PingFang SC, Microsoft YaHei, sans-serif',
          resolution: this.dpr,
        })
        .setOrigin(0.5)
        .setDepth(16);
    } else if (kind === 'deadline') {
      deadlineEnd = this.time.now + 5200;
      lastTickSec = 5;
      deadlineColor = Phaser.Utils.Array.GetRandom(this.getActiveColors());
      glow = this.add
        .image(x, y, 'pt_glow')
        .setScale((targetSize * 1.95) / 128)
        .setTint(TILE_TINTS[deadlineColor])
        .setAlpha(0.78)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(12.5);
      badge = this.add
        .text(x, y - targetSize * 0.58, `${COLOR_LABELS[deadlineColor]}5s`, {
          fontSize: '10px',
          fontStyle: 'bold',
          color: '#ffffff',
          backgroundColor: COLOR_BADGE_BG[deadlineColor],
          padding: { x: 4, y: 1 },
          fontFamily: '-apple-system, PingFang SC, Microsoft YaHei, sans-serif',
          resolution: this.dpr,
        })
        .setOrigin(0.5)
        .setDepth(17);
    } else if (kind === 'mega') {
      const isPhase2Gold = this.stageCfg.isBoss && this.bossPhase >= 2;
      glow = this.add
        .image(x, y, 'pt_glow')
        .setScale((targetSize * (isPhase2Gold ? 2.35 : 2.0)) / 128)
        .setTint(isPhase2Gold ? 0xfbbf24 : 0xf43f5e)
        .setAlpha(isPhase2Gold ? 0.9 : 0.72)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(12.5);
      if (isPhase2Gold) {
        img.setTint(0xfffbeb);
      }
      badge = this.add
        .text(x, y - targetSize * 0.58, isPhase2Gold ? '护盾巨箱' : '8连/技能碎', {
          fontSize: '9px',
          fontStyle: 'bold',
          color: isPhase2Gold ? '#451a03' : '#fef08a',
          backgroundColor: isPhase2Gold ? '#fbbf24' : '#9f1239',
          padding: { x: 4, y: 1 },
          fontFamily: '-apple-system, PingFang SC, Microsoft YaHei, sans-serif',
          resolution: this.dpr,
        })
        .setOrigin(0.5)
        .setDepth(17);
    }

    const rec: DemandBody = {
      sprite: img,
      kind,
      hp: kind === 'pancake' ? 2 : 1,
      exitedMezz,
      dying: false,
      glow,
      badge,
      deadlineEnd,
      lastTickSec,
      deadlineColor,
    };
    this.demands.push(rec);
    return rec;
  }

  private onSpawnTick(): void {
    if (!this.isStarted || this.isEffectivelyPaused() || this.isEnded || this.hitstopActive) return;
    if (
      this.time.now < this.freezeEndTime ||
      this.time.now < this.printerJamUntil ||
      this.time.now < this.feverRampageUntil
    ) {
      return;
    }

    this.spawnDemandFromPrinter();

    // Endless late-game escalation: occasional double-shot burst at tier >= 1
    if (this.stageCfg.mode === 'endless' && this.endlessTier >= 1) {
      const doubleChance = Math.min(0.45, 0.14 + this.endlessTier * 0.08);
      if (Math.random() < doubleChance) {
        this.time.delayedCall(140, () => {
          if (!this.isEnded && !this.isEffectivelyPaused() && this.time.now >= this.freezeEndTime) {
            this.spawnDemandFromPrinter();
          }
        });
      }
    }

    if (this.spawnTimer) {
      let progress = 0;
      let startMs = this.stageCfg.spawnStartMs;
      let minMs = this.stageCfg.spawnMinMs;
      if (this.stageCfg.mode === 'endless') {
        progress = Math.min(1, this.getElapsedSec() / 160);
        startMs = Math.max(360, startMs - this.endlessTier * 55);
        minMs = Math.max(230, minMs - this.endlessTier * 30);
      } else {
        progress = Math.min(1, this.cleared / Math.max(1, this.stageCfg.target));
      }
      const baseDelay = startMs - progress * (startMs - minMs);
      const isRush = this.time.now < this.rushEndTime;
      const nextDelay = Math.max(200, Math.round(isRush ? baseDelay * 0.5 : baseDelay));
      (this.spawnTimer as unknown as { delay: number }).delay = nextDelay;
    }
  }

  private spawnDemandFromPrinter(): void {
    this.demands = this.demands.filter((d) => !d.dying && d.sprite.active);
    if (this.demands.length >= this.stageCfg.maxDemands) return;

    this.spawnCounter++;

    if (this.time.now >= this.bossBrokenUntil) {
      this.resetBossTransform();
      this.boss.setScale(this.bossBaseScale * 1.14, this.bossBaseScale * 0.87);
      this.boss.setAngle(-5);
      this.tweens.add({
        targets: this.boss,
        scaleX: this.bossBaseScale,
        scaleY: this.bossBaseScale,
        angle: 0,
        duration: 200,
        ease: 'Back.easeOut',
      });
    }

    this.tweens.killTweensOf(this.printer);
    this.printer.setScale(this.printerBaseScale * 1.18, this.printerBaseScale * 0.83);
    this.tweens.add({
      targets: this.printer,
      scaleX: this.printerBaseScale,
      scaleY: this.printerBaseScale,
      duration: 190,
      ease: 'Back.easeOut',
    });

    // Soft paper-move printer SFX (0.24 balanced volume)
    this.playSfx('printer', 0.24, Phaser.Math.FloatBetween(0.96, 1.06));

    const nozzleX = this.printer.x + this.printer.displayWidth * 0.46;
    const nozzleY = this.printer.y - this.printer.displayHeight * 0.46;
    this.sparkEmitter.setParticleTint(this.stageCfg.isBoss ? 0xfb7185 : 0xfef3c7);
    this.sparkEmitter.explode(3, nozzleX, nozzleY);

    let kind: DemandKind = 'normal';
    let key = this.pickNormalObsKey();
    let size = this.getCompactDemandSize();

    const activeMegas = this.demands.filter((d) => !d.dying && d.kind === 'mega').length;
    const activeDeadlines = this.demands.filter((d) => !d.dying && d.kind === 'deadline').length;

    const endlessBombEvery =
      this.stageCfg.mode === 'endless'
        ? Math.max(4, this.stageCfg.deadlineBombEvery - this.endlessTier)
        : this.stageCfg.deadlineBombEvery;

    if (
      this.stageCfg.megaCrateEvery > 0 &&
      this.spawnCounter % this.stageCfg.megaCrateEvery === 0 &&
      activeMegas < 3
    ) {
      kind = 'mega';
      key = 'obs_mega_crate';
      size = 38;
    } else if (
      endlessBombEvery > 0 &&
      this.spawnCounter % endlessBombEvery === 0 &&
      activeDeadlines < (this.endlessTier >= 2 ? 3 : 2) &&
      (this.stageCfg.mode !== 'endless' || this.cleared >= 40)
    ) {
      kind = 'deadline';
      key = 'obs_bomb_deadline';
      size = 32;
    } else if (
      this.stageCfg.pancakeEvery > 0 &&
      this.spawnCounter % this.stageCfg.pancakeEvery === 0
    ) {
      kind = 'pancake';
      key = 'obs_pancake';
      size = 34;
      if (this.stageCfg.id === 4) {
        this.playVoice('voice_hr_pancake', false);
      }
    }

    this.createDemandBody(
      nozzleX,
      nozzleY,
      size,
      key,
      kind,
      Phaser.Math.FloatBetween(3.2, 4.6),
      Phaser.Math.FloatBetween(-2.2, -1.2),
      false
    );
  }

  // --- Stage 5 BOSS Active Skills & Break Stance ---
  private triggerBossChainSkill(): void {
    const candidates: BoardTile[] = [];
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const t = this.grid[r]?.[c];
        if (t && t.special === 'none' && t.lockType === 'none') {
          candidates.push(t);
        }
      }
    }
    if (candidates.length === 0) return;

    Phaser.Utils.Array.Shuffle(candidates);
    const count = Math.min(3, candidates.length);
    this.playSfx('hammer', 0.58, 1.35);
    this.spawnSpeechBubble(this.bossBaseX, this.bossBaseY - this.boss.displayHeight - 10, '锁死3格需求！不准动！', 'angry', 'boss');
    this.spawnComicPopup(this.viewW / 2, this.boardY + 26, '甲方铁链锁盘 ×3！', '#fda4af');

    for (let i = 0; i < count; i++) {
      const tile = candidates[i];
      this.applyTileLock(tile, 'chain');
      const pos = this.cellCenter(tile.row, tile.col);
      this.sparkEmitter.setParticleTint(0xfbbf24);
      this.sparkEmitter.explode(8, pos.x, pos.y);
      this.spawnRing(pos.x, pos.y, 0xf43f5e, 0.55);
    }
  }

  private triggerBossHammerSkill(): void {
    if (this.hammerWarnActive) return;
    this.hammerWarnActive = true;
    this.playBossChargeTell();

    const dropHammerAt = (strikeX: number, isSecond: boolean) => {
      if (this.isEnded || this.onHome) return;
      const hammer = this.add
        .image(strikeX, this.stageTop - 40, 'obs_hammer')
        .setDepth(36)
        .setAngle(isSecond ? 18 : -18);
      const hScale = Math.min(72 / hammer.width, 72 / hammer.height);
      hammer.setScale(hScale);

      this.tweens.add({
        targets: hammer,
        y: this.floorY - 30,
        angle: isSecond ? -12 : 12,
        duration: 165,
        ease: 'Quad.easeIn',
        onComplete: () => {
          this.playSfx('hammer', 0.88, isSecond ? 0.92 : 1.0);
          this.triggerHaptic('ultimate');
          this.triggerPunchShake(4.0, 120);
          this.spawnRing(strikeX, this.floorY - 14, this.bossPhase2 ? 0xef4444 : 0xf97316, 1.5);
          this.fireEmitter.explode(16, strikeX, this.floorY - 18);
          this.smokeEmitter.explode(10, strikeX, this.floorY - 14);
          this.spawnComicPopup(
            strikeX - 18,
            this.floorY - 58,
            isSecond ? '狂暴二连砸！' : '甲方重锤！',
            '#fda4af'
          );

          for (const d of this.demands) {
            if (!d.dying && d.sprite.active && d.sprite.body && d.sprite.y > this.mezzY + 12) {
              this.matter.body.setVelocity(d.sprite.body as MatterJS.BodyType, {
                x: isSecond ? -3.8 : -3.2,
                y: -1.6,
              });
            }
          }
          const wx = this.workerBody.position.x;
          this.matter.body.setPosition(this.workerBody, {
            x: Math.max(this.loseX + 8, wx - (isSecond ? 18 : 20)),
            y: this.workerBody.position.y,
          });

          this.tweens.add({
            targets: hammer,
            alpha: 0,
            y: this.floorY - 55,
            duration: 320,
            delay: 130,
            onComplete: () => hammer.destroy(),
          });
        },
      });
    };

    const strikeX = Math.round(this.viewW * 0.72);
    const warnG = this.add.graphics().setDepth(34);
    const warnText = this.add
      .text(strikeX, this.stageTop + 26, this.bossPhase2 ? '红温二连重锤警告！' : '重锤警告！', {
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#fef08a',
        backgroundColor: '#be123c',
        padding: { x: 6, y: 2 },
        fontFamily: '-apple-system, PingFang SC, Microsoft YaHei, sans-serif',
        resolution: this.dpr,
      })
      .setOrigin(0.5)
      .setDepth(36);

    warnG.fillStyle(0xf43f5e, 0.24);
    warnG.fillRect(strikeX - 28, this.stageTop, 56, this.stageH);
    warnG.lineStyle(2.5, 0xf43f5e, 0.95);
    warnG.lineBetween(strikeX, this.stageTop, strikeX, this.floorY);

    this.playSfx('alarm', 0.45, this.bossPhase2 ? 1.35 : 1.25);
    this.playVoice(this.bossPhase2 ? 'voice_client_rage' : 'voice_client_hammer', false);
    const blinkTw = this.tweens.add({
      targets: [warnG, warnText],
      alpha: { from: 1, to: 0.22 },
      duration: 210,
      yoyo: true,
      repeat: 5,
    });

    this.time.delayedCall(2400, () => {
      blinkTw.stop();
      warnG.destroy();
      warnText.destroy();
      this.hammerWarnActive = false;
      if (this.isEnded || this.onHome) return;
      dropHammerAt(strikeX, false);
      if (this.bossPhase >= 3) {
        this.time.delayedCall(520, () => {
          dropHammerAt(Math.round(this.viewW * 0.56), true);
        });
      }
    });
  }

  private enterBossPhase2(): void {
    if (this.bossPhase >= 2 || !this.stageCfg.isBoss || this.isEnded) return;
    this.bossPhase = 2;
    this.bossPhase2 = true;
    this.bossAlertOverlay.clear();
    this.bossAlertOverlay.fillGradientStyle(0xf59e0b, 0x9333ea, 0xf59e0b, 0x9333ea, 0.36, 0.36, 0.06, 0.06);
    this.bossAlertOverlay.fillRect(0, this.stageTop, this.viewW, this.stageH);
    this.bossAlertOverlay.lineStyle(3, 0xfbbf24, 0.9);
    this.bossAlertOverlay.strokeRect(1.5, this.stageTop + 1.5, this.viewW - 3, this.stageH - 3);

    this.playSfx('alarm', 0.72, 1.3);
    this.playSfx('boss_rage', 0.88, 1.0);
    this.playVoice('voice_client_rage', true, true);
    this.flashScreen(0xffffff, 0.55, 45);
    this.triggerHaptic('ultimate');
    this.playVfxAnim('vfx_fire_ring_6x5', this.bossBaseX, this.bossBaseY - this.boss.displayHeight * 0.5, {
      displaySize: 190,
      tint: 0xf97316,
      depth: 34,
    });
    this.spawnBigBanner('P2 · 终版双巨箱护盾！', '#fde047', '#581c87', 24);
    this.spawnSpeechBubble(
      this.bossBaseX,
      this.bossBaseY - this.boss.displayHeight - 10,
      '双巨箱护盾减伤70%！我看你怎么破！',
      'angry',
      'boss'
    );
    this.scheduleWorkerRetort();
    // Instantly summon 2 gold-rimmed mega crates as front-line shields!
    this.createDemandBody(
      Math.min(this.viewW - 28, this.mezzW + 24),
      this.mezzY + 22,
      38,
      'obs_mega_crate',
      'mega',
      -0.6,
      0.4,
      true
    );
    this.createDemandBody(
      Math.min(this.viewW - 24, this.mezzW + 66),
      this.mezzY + 34,
      38,
      'obs_mega_crate',
      'mega',
      -0.3,
      0.5,
      true
    );
    this.time.delayedCall(1200, () => {
      if (!this.isEnded && !this.onHome) {
        this.playVoice('voice_client_shield', false);
      }
    });
  }

  private enterBossPhase3(): void {
    if (this.bossPhase >= 3 || !this.stageCfg.isBoss || this.isEnded) return;
    this.bossPhase = 3;
    this.nextRageBombTime = this.time.now + 4500;
    this.bossAlertOverlay.clear();
    this.bossAlertOverlay.fillGradientStyle(0xdc2626, 0x991b1b, 0xdc2626, 0x991b1b, 0.44, 0.44, 0.1, 0.1);
    this.bossAlertOverlay.fillRect(0, this.stageTop, this.viewW, this.stageH);
    this.bossAlertOverlay.lineStyle(3, 0xef4444, 0.95);
    this.bossAlertOverlay.strokeRect(1.5, this.stageTop + 1.5, this.viewW - 3, this.stageH - 3);

    this.playSfx('boss_rage', 0.92, 1.08);
    this.playVoice('voice_client_rage', true, true);
    this.flashScreen(0xffffff, 0.58, 45);
    this.triggerPunchShake(4.0, 125);
    this.playVfxAnim('vfx_fire_ring_6x5', this.bossBaseX, this.bossBaseY - this.boss.displayHeight * 0.5, {
      displaySize: 210,
      tint: 0xef4444,
      depth: 34,
    });
    this.spawnBigBanner('P3 · 最终通牒！怒气炸弹就绪！', '#fecaca', '#7f1d1d', 22);
    this.spawnFreeSpecialOnBoard('bomb', '打工人怒气炸弹！');
  }

  private spawnStage1Airdrop(): void {
    if (this.isEnded || this.koActive || this.onHome) return;
    const x = Math.min(this.viewW - 30, this.mezzW + 34);
    this.createDemandBody(x, this.stageTop + 26, 38, 'obs_coffee_airdrop', 'airdrop', -0.4, 1.2, true);
    this.playSfx('powerup', 0.72, 1.08);
    this.spawnComicPopup(x, this.stageTop + 44, '冰美式空投箱！打爆续命！', '#fde047');
  }

  private spawnFreeSpecialOnBoard(special: Exclude<SpecialType, 'none'>, banner?: string): boolean {
    const candidates: BoardTile[] = [];
    for (let r = 1; r < ROWS - 1; r++) {
      for (let c = 1; c < COLS - 1; c++) {
        const t = this.grid[r]?.[c];
        if (t && t.special === 'none' && t.lockType === 'none') candidates.push(t);
      }
    }
    if (candidates.length === 0) return false;
    const pick = Phaser.Utils.Array.GetRandom(candidates);
    const { row, col, color } = pick;
    pick.container.destroy();
    const nt = this.createTile(row, col, color, special);
    nt.container.setScale(0.2);
    this.grid[row][col] = nt;
    this.tweens.add({ targets: nt.container, scale: 1, duration: 220, ease: 'Back.easeOut' });
    const pos = this.cellCenter(row, col);
    this.spawnRing(pos.x, pos.y, 0xfde047, 1.2);
    if (banner) this.spawnComicPopup(pos.x, pos.y - 18, banner, '#fef08a');
    return true;
  }

  private lockRandomBoardCells(lockType: Exclude<LockType, 'none'>, count: number): number {
    const candidates: BoardTile[] = [];
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const t = this.grid[r]?.[c];
        if (t && t.special === 'none' && t.lockType === 'none') {
          candidates.push(t);
        }
      }
    }
    if (candidates.length === 0) return 0;
    Phaser.Utils.Array.Shuffle(candidates);
    const actual = Math.min(count, candidates.length);
    const sparkTint = lockType === 'ice' ? 0x7dd3fc : lockType === 'chain' ? 0xfbbf24 : 0xf87171;
    for (let i = 0; i < actual; i++) {
      const tile = candidates[i];
      this.applyTileLock(tile, lockType);
      const pos = this.cellCenter(tile.row, tile.col);
      this.sparkEmitter.setParticleTint(sparkTint);
      this.sparkEmitter.explode(8, pos.x, pos.y);
      this.spawnRing(pos.x, pos.y, sparkTint, 0.52);
    }
    return actual;
  }

  private triggerDingHarassment(): void {
    if (this.isEnded || this.onHome || this.stageCfg.id !== 2) return;
    this.playBossChargeTell();
    this.playSfx('ding', 0.85, 1.0);
    this.playVoice('voice_boss_ding_all', false);

    // Top sliding mock "DingTalk @All 60s voice message" harassment banner
    this.dingBannerContainer?.destroy();
    const bannerY = this.stageTop + 20;
    const c = this.add.container(this.viewW / 2, this.stageTop - 22).setDepth(46);
    const w = Math.min(this.viewW - 28, 272);
    const bg = this.add.graphics();
    bg.fillStyle(0x065f46, 0.94);
    bg.fillRoundedRect(-w / 2, -14, w, 28, 14);
    bg.lineStyle(1.5, 0x34d399, 0.95);
    bg.strokeRoundedRect(-w / 2, -14, w, 28, 14);
    bg.fillStyle(0xa7f3d0, 1);
    bg.fillRect(-w / 2 + 16, -4, 3, 8);
    bg.fillRect(-w / 2 + 22, -7, 3, 14);
    bg.fillRect(-w / 2 + 28, -5, 3, 10);
    const txt = this.add
      .text(10, 0, '钉钉 · @全体连喷3份  • 未读+3', {
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#ecfdf5',
        fontFamily: '-apple-system, PingFang SC, Microsoft YaHei, sans-serif',
        resolution: this.dpr,
      })
      .setOrigin(0.5);
    c.add([bg, txt]);
    this.dingBannerContainer = c;

    this.tweens.add({
      targets: c,
      y: bannerY,
      duration: 220,
      ease: 'Back.easeOut',
      onComplete: () => {
        this.tweens.add({
          targets: c,
          y: this.stageTop - 26,
          alpha: 0,
          duration: 260,
          delay: 2200,
          onComplete: () => {
            if (this.dingBannerContainer === c) this.dingBannerContainer = undefined;
            c.destroy();
          },
        });
      },
    });

    // Rapidly spray 3 bouncy 99+/60s voice demands from printer!
    const nozzleX = this.printer.x + this.printer.displayWidth * 0.46;
    const nozzleY = this.printer.y - this.printer.displayHeight * 0.46;
    for (let i = 0; i < 3; i++) {
      this.time.delayedCall(i * 115, () => {
        if (this.isEnded || this.onHome || this.time.now < this.freezeEndTime) return;
        const obsKey = i === 1 ? 'obs_voice60' : 'obs_99plus';
        this.playSfx('printer', 0.28, 1.05 + i * 0.06);
        this.createDemandBody(
          nozzleX,
          nozzleY,
          this.getCompactDemandSize(),
          obsKey,
          'normal',
          Phaser.Math.FloatBetween(3.6, 5.0),
          Phaser.Math.FloatBetween(-2.6, -1.3),
          false
        );
      });
    }

    const locked = this.lockRandomBoardCells('unread', 3);
    if (locked > 0) {
      this.spawnComicPopup(this.viewW / 2, this.boardY + 26, `未读红点+${locked}！`, '#fda4af');
    }
    this.scheduleWorkerRetort();
  }

  private triggerBsodGlitchEvent(): void {
    if (this.isEnded || this.onHome || this.stageCfg.id !== 3) return;
    this.playBossChargeTell();
    this.playSfx('bsod', 0.85, 1.0);
    this.playSfx('ice_snap', 0.62, 0.92);
    this.playVoice('voice_pm_bsod', false);

    // Trigger 3.5s rapid rush spray simultaneously
    this.rushActive = true;
    this.rushEndTime = this.time.now + 3500;
    this.callbacks?.onRushUpdate(true);

    const freezeCount = Phaser.Math.Between(3, 4);
    this.bsodFlashContainer?.destroy();
    const c = this.add.container(this.viewW / 2, this.stageTop + this.stageH / 2).setDepth(46);
    const bg = this.add.graphics();
    bg.fillStyle(0x0078d7, 0.84);
    bg.fillRect(-this.viewW / 2, -this.stageH / 2, this.viewW, this.stageH);
    const sad = this.add
      .text(-this.viewW * 0.32, -22, ':(', {
        fontSize: '34px',
        fontStyle: 'bold',
        color: '#ffffff',
        fontFamily: 'Consolas, monospace',
        resolution: this.dpr,
      })
      .setOrigin(0, 0.5);
    const msg = this.add
      .text(-this.viewW * 0.32, 16, `SYSTEM_BSOD: 棋盘已冰封 ${freezeCount} 格\n狂喷连发 3.5 秒！`, {
        fontSize: '10px',
        fontStyle: 'bold',
        color: '#e0f2fe',
        fontFamily: 'Consolas, PingFang SC, monospace',
        resolution: this.dpr,
      })
      .setOrigin(0, 0.5);
    c.add([bg, sad, msg]);
    this.bsodFlashContainer = c;

    this.tweens.add({
      targets: c,
      x: this.viewW / 2 + 5,
      duration: 50,
      yoyo: true,
      repeat: 5,
    });
    this.tweens.add({
      targets: c,
      alpha: 0,
      duration: 240,
      delay: 480,
      onComplete: () => {
        if (this.bsodFlashContainer === c) this.bsodFlashContainer = undefined;
        c.destroy();
      },
    });

    const frozen = this.lockRandomBoardCells('ice', freezeCount);
    if (frozen > 0) {
      this.playVfxAnim('vfx_freezing_10x9', this.viewW / 2, this.boardY + this.cellSize * 2.5, {
        displaySize: 165,
        tint: 0xbae6fd,
        depth: 47,
      });
      this.spawnComicPopup(this.viewW / 2, this.boardY + 26, `蓝屏故障！冰封${frozen}格`, '#7dd3fc');
    }
    this.scheduleWorkerRetort();
  }

  private updateStageVisualFx(time: number): void {
    this.stageFxG.clear();
    if (this.onHome) return;

    const atm = this.stageCfg.atmosphere;
    if (atm === 'ding') {
      // Stage 2: Cold cyan pulsing edge flicker
      const a = 0.08 + 0.1 * Math.abs(Math.sin(time * 0.006));
      this.stageFxG.lineStyle(3, 0x22d3ee, a * 2.5);
      this.stageFxG.strokeRect(2, this.stageTop + 2, this.viewW - 4, this.stageH - 4);
      this.stageFxG.fillStyle(0x06b6d4, a * 0.65);
      this.stageFxG.fillRect(0, this.stageTop, this.viewW, 18);
    } else if (atm === 'bsod') {
      // Stage 3: CRT glitch scanlines scrolling down
      const offset = (time * 0.03) % 8;
      this.stageFxG.lineStyle(1, 0x38bdf8, 0.14);
      for (let y = this.stageTop + offset; y < this.stageBottom; y += 8) {
        this.stageFxG.lineBetween(0, y, this.viewW, y);
      }
      // Occasional glitch bar
      if (Math.sin(time * 0.017) > 0.92) {
        const gy = this.stageTop + ((time * 0.19) % Math.max(40, this.stageH - 20));
        this.stageFxG.fillStyle(0x7dd3fc, 0.22);
        this.stageFxG.fillRect(0, gy, this.viewW, 6);
      }
    } else if (atm === 'deadline') {
      // Stage 4: Midnight red-alert rotating searchlight beams
      const sweep1 = Math.sin(time * 0.0022) * (this.viewW * 0.38);
      const sweep2 = Math.cos(time * 0.0018) * (this.viewW * 0.36);
      const origin1X = this.viewW * 0.22;
      const origin2X = this.viewW * 0.78;
      this.stageFxG.fillStyle(0xef4444, 0.14);
      this.stageFxG.fillTriangle(
        origin1X,
        this.stageTop,
        origin1X + sweep1 - 42,
        this.stageBottom,
        origin1X + sweep1 + 42,
        this.stageBottom
      );
      this.stageFxG.fillStyle(0xf97316, 0.11);
      this.stageFxG.fillTriangle(
        origin2X,
        this.stageTop,
        origin2X + sweep2 - 38,
        this.stageBottom,
        origin2X + sweep2 + 38,
        this.stageBottom
      );
    } else if (atm === 'boss') {
      // Stage 5: Purple-gold spotlights -> Blood-red spotlights in Phase 2!
      const c1 = this.bossPhase2 ? 0xef4444 : 0xa855f7;
      const c2 = this.bossPhase2 ? 0xdc2626 : 0xfbbf24;
      const sway = Math.sin(time * (this.bossPhase2 ? 0.004 : 0.002)) * 26;
      this.stageFxG.fillStyle(c1, this.bossPhase2 ? 0.22 : 0.14);
      this.stageFxG.fillTriangle(
        this.viewW * 0.28,
        this.stageTop,
        this.viewW * 0.1 + sway,
        this.stageBottom,
        this.viewW * 0.45 + sway,
        this.stageBottom
      );
      this.stageFxG.fillStyle(c2, this.bossPhase2 ? 0.2 : 0.13);
      this.stageFxG.fillTriangle(
        this.viewW * 0.72,
        this.stageTop,
        this.viewW * 0.55 - sway,
        this.stageBottom,
        this.viewW * 0.92 - sway,
        this.stageBottom
      );
    }
  }

  private triggerBossBrokenStance(): void {
    if (this.isEnded || this.koActive || !this.boss?.active) return;
    this.bossBrokenUntil = this.time.now + 1450;
    this.boss.setTexture(this.getBossBrokenKey());
    this.boss.setTintFill(0xffffff);
    this.time.delayedCall(90, () => {
      if (this.boss.active) this.boss.clearTint();
    });

    this.resetBossTransform();
    this.tweens.add({
      targets: this.boss,
      x: Math.max(24, this.bossBaseX - 10),
      angle: -14,
      duration: 110,
      yoyo: true,
      ease: 'Cubic.easeOut',
      onComplete: () => {
        if (this.boss?.active) {
          this.boss.setPosition(this.bossBaseX, this.bossBaseY);
          this.boss.setAngle(0);
        }
      },
    });

    this.spawnComicPopup(this.boss.x + 12, this.boss.y - this.boss.displayHeight - 6, '甲方破防！', '#fde047');
    this.playVoice('voice_client_broken', false);

    // Orbiting golden dizzy stars above boss head
    for (let i = 0; i < 3; i++) {
      const star = this.add
        .image(this.boss.x, this.boss.y - this.boss.displayHeight - 4, 'pt_star')
        .setScale(0.26)
        .setTint(0xfef08a)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(35);
      const startAng = (i * Math.PI * 2) / 3;
      const state = { t: 0 };
      this.tweens.add({
        targets: state,
        t: 1,
        duration: 1200,
        onUpdate: () => {
          const a = startAng + state.t * Math.PI * 4;
          star.setPosition(
            this.boss.x + Math.cos(a) * 22,
            this.boss.y - this.boss.displayHeight + Math.sin(a) * 7
          );
        },
        onComplete: () => star.destroy(),
      });
    }
  }

  private detonateDeadlineBomb(d: DemandBody): void {
    const bx = d.sprite.x;
    const by = d.sprite.y;
    this.destroyDemandWithJuice(d);
    this.playSfx('blast', 0.92, 0.92);
    this.playVoice('voice_hr_deadline', false);
    this.flashScreen(0xffffff, 0.5, 45);
    this.triggerHaptic('bomb');
    this.triggerPunchShake(4.2, 125);
    this.spawnExplosionBurst(bx, by, 1.2);
    this.spawnComicPopup(bx, by - 22, '死线爆炸！狠推+锁3格！', '#fca5a5');

    // Shove worker leftward by 25% of full safe runway!
    this.workerSlideTargetX = null;
    const maxSafeX = Math.round(this.viewW * 0.58);
    const shovePx = Math.max(36, Math.round((maxSafeX - this.loseX) * 0.25));
    const wx = this.workerBody.position.x;
    this.matter.body.setPosition(this.workerBody, {
      x: Math.max(this.loseX + 4, wx - shovePx),
      y: this.workerBody.position.y,
    });

    // Spawn 3 obstacle chain locks on board!
    this.lockRandomBoardCells('chain', 3);
  }

  private spawnExplosionBurst(x: number, y: number, scale = 1): void {
    this.fireEmitter.explode(Math.round(16 * scale), x, y);
    this.smokeEmitter.explode(Math.round(8 * scale), x, y);
    this.spawnRing(x, y, 0xfb923c, 1.35 * scale);

    this.playVfxAnim('vfx_explosion_6x5', x, y, {
      displaySize: Math.round(148 * scale),
      angle: Phaser.Math.Between(-20, 20),
      depth: 46,
    });
  }

  private spawnIceBreakBurst(x: number, y: number): void {
    this.shardEmitter.setParticleTint(0xbae6fd);
    this.shardEmitter.explode(14, x, y);
    const shards = this.add
      .image(x, y, 'vfx_ice_shards')
      .setScale(0.14)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(44);
    this.tweens.add({
      targets: shards,
      scale: 0.4,
      alpha: 0,
      duration: 280,
      ease: 'Quad.easeOut',
      onComplete: () => shards.destroy(),
    });
  }

  private spawnRing(x: number, y: number, tint: number, maxScale: number): void {
    const ring = this.add
      .image(x, y, 'pt_ring')
      .setScale(0.1)
      .setTint(tint)
      .setAlpha(0.95)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(43);
    this.tweens.add({
      targets: ring,
      scale: maxScale * 0.72,
      alpha: 0,
      duration: 290,
      ease: 'Cubic.easeOut',
      onComplete: () => ring.destroy(),
    });
  }

  private spawnSpeechBubble(
    x: number,
    y: number,
    text: string,
    moodOrDanger: BubbleMood | boolean = 'normal',
    anchorKey = 'default'
  ): void {
    const mood: BubbleMood =
      typeof moodOrDanger === 'boolean' ? (moodOrDanger ? 'angry' : 'normal') : moodOrDanger;
    const padX = mood === 'angry' ? 12 : 10;
    const bubbleH = mood === 'angry' ? 26 : 23;

    // Pick a non-repeating offset zone around the character to avoid overlapping previous bubble
    const zones: Array<[number, number]> = [
      [-26, -12],
      [26, -10],
      [-34, 4],
      [34, 2],
    ];
    const prevZone = this.lastBubbleZoneByAnchor[anchorKey] ?? -1;
    const candidates = zones.map((_, i) => i).filter((i) => i !== prevZone);
    const zoneIdx = Phaser.Utils.Array.GetRandom(candidates);
    this.lastBubbleZoneByAnchor[anchorKey] = zoneIdx;
    const [offX, offY] = zones[zoneIdx];

    const container = this.add.container(x + offX, y + offY).setDepth(36);
    const textColor = mood === 'angry' ? '#fef08a' : mood === 'hype' ? '#78350f' : '#1e293b';
    const label = this.add
      .text(0, -1, text, {
        fontSize: mood === 'angry' ? '12px' : '11px',
        fontStyle: 'bold',
        color: textColor,
        stroke: mood === 'angry' ? '#7f1d1d' : mood === 'hype' ? '#fffbeb' : undefined,
        strokeThickness: mood === 'angry' ? 3 : mood === 'hype' ? 2 : 0,
        fontFamily: '-apple-system, PingFang SC, Microsoft YaHei, sans-serif',
        resolution: this.dpr,
      })
      .setOrigin(0.5);

    const w = Math.max(72, label.width + padX * 2);
    const bg = this.add.graphics();
    if (mood === 'angry') {
      // Spiky comic rage bubble
      const hw = w / 2;
      const hh = bubbleH / 2;
      const pts: Array<{ x: number; y: number }> = [];
      const spikes = 14;
      for (let i = 0; i < spikes; i++) {
        const a = (i / spikes) * Math.PI * 2;
        const rMul = i % 2 === 0 ? 1.12 : 0.92;
        pts.push({ x: Math.cos(a) * (hw + 4) * rMul, y: Math.sin(a) * (hh + 3) * rMul });
      }
      bg.fillStyle(0xdc2626, 0.96);
      bg.beginPath();
      bg.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) bg.lineTo(pts[i].x, pts[i].y);
      bg.closePath();
      bg.fillPath();
      bg.lineStyle(2, 0xfef08a, 0.98);
      bg.strokePath();
    } else if (mood === 'hype') {
      // Golden high-energy worker counter bubble
      bg.fillStyle(0xfef08a, 0.98);
      bg.fillRoundedRect(-w / 2, -bubbleH / 2, w, bubbleH, 11);
      bg.lineStyle(2.2, 0xd97706, 1);
      bg.strokeRoundedRect(-w / 2, -bubbleH / 2, w, bubbleH, 11);
      bg.fillStyle(0xfef08a, 0.98);
      bg.fillTriangle(-5, bubbleH / 2 - 1, 5, bubbleH / 2 - 1, 0, bubbleH / 2 + 6);
    } else {
      // Warm white normal bubble
      bg.fillStyle(0xfffdf7, 0.96);
      bg.fillRoundedRect(-w / 2, -bubbleH / 2, w, bubbleH, 10);
      bg.lineStyle(1.6, 0xf59e0b, 0.95);
      bg.strokeRoundedRect(-w / 2, -bubbleH / 2, w, bubbleH, 10);
      bg.fillStyle(0xfffdf7, 0.96);
      bg.fillTriangle(-4, bubbleH / 2 - 1, 4, bubbleH / 2 - 1, 0, bubbleH / 2 + 5);
    }

    container.add([bg, label]);
    container.x = Phaser.Math.Clamp(container.x, w / 2 + 10, this.viewW - w / 2 - 10);
    container.y = Phaser.Math.Clamp(container.y, this.stageTop + 18, this.stageBottom - 16);

    const baseAngle = Phaser.Math.FloatBetween(-7, 7);
    container.setAngle(baseAngle).setScale(0.25, 0.25).setAlpha(0);

    // Jelly elastic pop-in
    this.tweens.add({
      targets: container,
      scaleX: 1.08,
      scaleY: 0.92,
      alpha: 1,
      y: container.y - 6,
      duration: 130,
      ease: 'Back.easeOut',
      onComplete: () => {
        if (!container.active) return;
        this.tweens.add({
          targets: container,
          scaleX: 1,
          scaleY: 1,
          duration: 110,
          ease: 'Sine.easeOut',
        });
        if (mood === 'angry') {
          this.tweens.add({
            targets: container,
            x: container.x + 2.5,
            duration: 42,
            yoyo: true,
            repeat: 7,
          });
        } else {
          // Gentle comic float & sway
          this.tweens.add({
            targets: container,
            y: container.y - 5,
            angle: baseAngle + (baseAngle >= 0 ? -3 : 3),
            duration: 520,
            yoyo: true,
            repeat: 1,
            ease: 'Sine.easeInOut',
          });
        }
        this.tweens.add({
          targets: container,
          alpha: 0,
          y: container.y - 12,
          scaleX: 0.9,
          scaleY: 0.9,
          duration: 300,
          delay: 1500,
          ease: 'Quad.easeIn',
          onComplete: () => container.destroy(),
        });
      },
    });
  }

  private scheduleWorkerRetort(): void {
    const now = this.time.now;
    if (now - this.lastRetortTime < 6500) return;
    this.lastRetortTime = now;
    const delayMs = Phaser.Math.Between(520, 760);
    this.time.delayedCall(delayMs, () => {
      if (this.isEnded || this.onHome || this.isEffectivelyPaused()) return;
      const item = Phaser.Utils.Array.GetRandom(WORKER_RETORTS);
      this.spawnSpeechBubble(
        this.workerSprite.x,
        this.workerSprite.y - this.workerSprite.displayHeight * 0.65,
        item.text,
        'hype',
        'worker'
      );
      this.playVoice(item.voice, false);
      this.tweens.add({
        targets: this.workerSprite,
        scaleX: this.workerBaseScale * 1.12,
        scaleY: this.workerBaseScale * 0.9,
        duration: 90,
        yoyo: true,
        ease: 'Back.easeOut',
      });
    });
  }

  private playBossChargeTell(onReady?: () => void): void {
    if (!this.boss?.active) {
      onReady?.();
      return;
    }
    this.resetBossTransform();
    this.boss.setTint(0xfca5a5);
    this.playSfx('boost', 0.58, 1.15);
    this.playVfxAnim('vfx_charge_7x6', this.bossBaseX, this.bossBaseY - this.boss.displayHeight * 0.52, {
      displaySize: 120,
      tint: 0xf87171,
      depth: 44,
    });
    this.tweens.add({
      targets: this.boss,
      y: this.bossBaseY - 7,
      scaleX: this.bossBaseScale * 1.16,
      scaleY: this.bossBaseScale * 0.86,
      angle: 9,
      duration: 95,
      yoyo: true,
      repeat: 2,
      ease: 'Quad.easeOut',
      onComplete: () => {
        if (this.boss?.active) {
          this.boss.clearTint();
          this.boss.setPosition(this.bossBaseX, this.bossBaseY);
          this.boss.setScale(this.bossBaseScale);
          this.boss.setAngle(0);
        }
        onReady?.();
      },
    });
    this.sparkEmitter.setParticleTint(0xef4444);
    this.sparkEmitter.explode(8, this.bossBaseX + 10, this.bossBaseY - this.boss.displayHeight * 0.6);
  }

  private playLaserCutscene(): void {
    // Full-screen dim 0.18s + charge VFX + giant cyan-white cannon blasting boss & printer + electric_ring!
    const wx = this.workerSprite.x;
    const wy = this.workerSprite.y;
    const bx = this.bossBaseX;
    const by = this.bossBaseY - this.boss.displayHeight * 0.52;
    const px = this.printer.x;
    const py = this.printer.y - this.printer.displayHeight * 0.5;

    this.playVoice('voice_worker_laser', true, true);
    this.dimScreen(0x031124, 0.48, 180, 180);
    this.flashScreen(0xffffff, 0.55, 45);
    this.spawnSpeechBubble(wx, wy - this.workerSprite.displayHeight * 0.68, '摸鱼激光！接招！', 'hype', 'worker');

    // Charge VFX in front of worker
    this.playVfxAnim('vfx_charge_7x6', wx + 8, wy - 14, {
      displaySize: 135,
      tint: 0x38bdf8,
      depth: 47,
    });

    this.tweens.killTweensOf(this.workerSprite);
    this.workerSprite.setScale(this.workerBaseScale * 1.18, this.workerBaseScale * 0.84);
    this.tweens.add({
      targets: this.workerSprite,
      angle: { from: 14, to: -6 },
      duration: 55,
      yoyo: true,
      repeat: 3,
      onComplete: () => {
        if (this.workerSprite?.active) {
          this.workerSprite.setScale(this.workerBaseScale);
          this.workerSprite.setAngle(0);
        }
      },
    });
    this.sparkEmitter.setParticleTint(0x7dd3fc);
    this.sparkEmitter.explode(18, wx + 12, wy - 8);

    // 3-layer giant penetrating cyan-white cannon from worker across upper stage to boss & printer
    const beamG = this.add.graphics().setDepth(46.5).setBlendMode(Phaser.BlendModes.ADD);
    const drawCannon = (tx: number, ty: number) => {
      beamG.lineStyle(34, 0x0284c7, 0.38);
      beamG.lineBetween(wx + 6, wy - 12, tx, ty);
      beamG.lineStyle(18, 0x38bdf8, 0.78);
      beamG.lineBetween(wx + 6, wy - 12, tx, ty);
      beamG.lineStyle(7, 0xffffff, 1);
      beamG.lineBetween(wx + 6, wy - 12, tx, ty);
    };
    drawCannon(bx, by);
    drawCannon(px, py);
    this.tweens.add({
      targets: beamG,
      alpha: 0,
      duration: 380,
      ease: 'Cubic.easeOut',
      onComplete: () => beamG.destroy(),
    });

    // Electric rings frying boss & printer + soft electric zap accent!
    this.playSfx('zap', 0.45, 1.05);
    this.playVfxAnim('vfx_electric_ring_6x5', bx, by, { displaySize: 165, tint: 0x7dd3fc, depth: 47 });
    this.playVfxAnim('vfx_electric_ring_6x5', px, py, { displaySize: 145, tint: 0x38bdf8, depth: 47 });

    // Boss & printer fried, twitching, smoking (locked to bossBaseX)
    this.resetBossTransform();
    this.boss.setTint(0x334155);
    this.tweens.add({
      targets: this.boss,
      x: Math.max(24, this.bossBaseX - 14),
      angle: -20,
      duration: 55,
      yoyo: true,
      repeat: 5,
      onComplete: () => {
        if (this.boss?.active) {
          this.boss.clearTint();
          this.boss.setPosition(this.bossBaseX, this.bossBaseY);
          this.boss.setScale(this.bossBaseScale);
          this.boss.setAngle(0);
        }
      },
    });
    const origPx = this.printer.x;
    this.printer.setTint(0x334155);
    this.tweens.killTweensOf(this.printer);
    this.tweens.add({
      targets: this.printer,
      x: origPx + 5,
      duration: 48,
      yoyo: true,
      repeat: 5,
      onComplete: () => {
        if (this.printer?.active) {
          this.printer.clearTint();
          this.printer.setPosition(origPx, this.mezzY + 2);
        }
      },
    });
    this.smokeEmitter.explode(16, bx, by);
    this.smokeEmitter.explode(14, px, py);
    this.sparkEmitter.explode(16, bx, by);
    this.sparkEmitter.explode(14, px, py);
  }

  private playBombCutscene(): void {
    // Hitstop + pure white high-energy flash + full-screen shockwave ring + giant 30-frame explosion_6x5 + boss launched airborne spinning back to mezzanine!
    const wx = this.workerSprite.x;
    const wy = this.workerSprite.y;
    const targetX = Phaser.Math.Clamp(this.viewW * 0.66, this.mezzW * 0.85, this.viewW - 32);
    const targetY = this.floorY - 32;
    this.playSfx('whoosh', 0.26, 0.92);
    this.playVoice('voice_worker_bomb', true, true);
    this.spawnSpeechBubble(wx, wy - this.workerSprite.displayHeight * 0.68, '吃我一记年假炸弹！', 'hype', 'worker');
    this.playVfxAnim('vfx_charge_7x6', wx, wy - 18, { displaySize: 100, tint: 0xfb923c, depth: 46 });

    const bombImg = this.add.image(wx, wy - 28, 'special_bomb').setScale(0.32).setDepth(46.5);
    const curve = new Phaser.Curves.QuadraticBezier(
      new Phaser.Math.Vector2(wx, wy - 28),
      new Phaser.Math.Vector2((wx + targetX) / 2, this.stageTop + 12),
      new Phaser.Math.Vector2(targetX, targetY)
    );
    const st = { t: 0 };
    const tmp = new Phaser.Math.Vector2();
    this.tweens.add({
      targets: st,
      t: 1,
      duration: 240,
      ease: 'Quad.easeIn',
      onUpdate: () => {
        curve.getPoint(st.t, tmp);
        bombImg.setPosition(tmp.x, tmp.y);
        bombImg.angle += 22;
      },
      onComplete: () => {
        bombImg.destroy();
        // Synced crisp explosion SFX on exact 30-frame nuke impact frame + 45ms highlight flash!
        this.playSfx('blast', 0.92, 0.96);
        this.triggerHitstop(34);
        this.flashScreen(0xffffff, 0.62, 45);
        this.triggerPunchShake(4.2, 125);

        // Full-screen expanding shockwave ring + giant 30-frame explosion_6x5
        this.spawnRing(targetX, targetY, 0xfef08a, 3.6);
        this.playVfxAnim('vfx_explosion_6x5', targetX, targetY, { displaySize: 270, depth: 47 });
        this.playVfxAnim('vfx_fire_ring_6x5', targetX, targetY, { displaySize: 240, tint: 0xf97316, depth: 46.5 });

        // Sparks & shredded paper confetti rain across screen
        this.fireEmitter.explode(28, targetX, targetY);
        this.sparkEmitter.setParticleTint(0xfef08a);
        this.sparkEmitter.explode(24, targetX, targetY);
        this.confettiEmitter.explode(36, this.viewW * 0.5, this.stageTop + 30);
        this.confettiEmitter.explode(28, targetX, targetY);

        // Shockwave blasts boss airborne spinning 360° then slamming back onto mezzanine at bossBaseX!
        this.resetBossTransform();
        this.boss.setTintFill(0xffffff);
        this.time.delayedCall(90, () => {
          if (this.boss?.active) this.boss.clearTint();
        });
        this.tweens.add({
          targets: this.boss,
          y: this.bossBaseY - 46,
          angle: -360,
          duration: 320,
          ease: 'Cubic.easeOut',
          onComplete: () => {
            if (!this.boss?.active) return;
            this.tweens.add({
              targets: this.boss,
              x: this.bossBaseX,
              y: this.bossBaseY,
              angle: 0,
              duration: 210,
              ease: 'Bounce.easeOut',
              onComplete: () => {
                if (this.boss?.active) {
                  this.boss.setPosition(this.bossBaseX, this.bossBaseY);
                  this.boss.setAngle(0);
                }
              },
            });
          },
        });

        // Worker happy 360 spin jump!
        if (this.workerSprite?.active) {
          this.tweens.killTweensOf(this.workerSprite);
          const baseY = this.workerSprite.y;
          this.tweens.add({
            targets: this.workerSprite,
            y: baseY - 22,
            angle: 360,
            duration: 360,
            yoyo: true,
            ease: 'Back.easeOut',
            onComplete: () => {
              if (this.workerSprite?.active) this.workerSprite.setAngle(0);
            },
          });
          this.starEmitter.setParticleTint(0xfef08a);
          this.starEmitter.explode(12, this.workerSprite.x, baseY - 14);
        }
      },
    });
  }

  private playResignCutscene(): void {
    // Purple-gold full-screen dim + lightstreaks + wavy_purple holy aura + giant sweeping "老子不干了！" + glowing resign letter slap + star_explosion + confetti rain + printer jammed 3s!
    const wx = this.workerSprite.x;
    const wy = this.workerSprite.y;
    const bx = this.bossBaseX;
    const by = this.bossBaseY - this.boss.displayHeight * 0.56;
    this.playVoice('voice_worker_resign', true, true);
    this.spawnSpeechBubble(wx, wy - this.workerSprite.displayHeight * 0.68, '离职信糊你脸上！', 'hype', 'worker');

    this.dimScreen(0x2e1065, 0.62, 420, 240);
    this.flashScreen(0xffffff, 0.58, 45);
    this.playVfxAnim('vfx_lightstreaks_6x5', this.viewW / 2, this.viewH * 0.46, {
      displayW: this.viewW * 1.15,
      displayH: this.viewH * 0.9,
      tint: 0xfde047,
      depth: 45.2,
    });
    this.playVfxAnim('vfx_wavy_purple_6x5', this.viewW / 2, this.stageTop + this.stageH * 0.52, {
      displayW: this.viewW * 1.15,
      displayH: this.stageH * 1.35,
      tint: 0xc084fc,
      depth: 45.5,
    });

    // Full-screen sweeping banner: "老子不干了！"
    const sweepText = this.add
      .text(-140, this.viewH * 0.42, '老子不干了！', {
        fontSize: '36px',
        fontStyle: 'bold',
        color: '#fef08a',
        stroke: '#581c87',
        strokeThickness: 9,
        fontFamily: '-apple-system, PingFang SC, Microsoft YaHei, sans-serif',
        resolution: this.dpr,
      })
      .setOrigin(0.5)
      .setAngle(-4)
      .setDepth(49.4);
    this.tweens.add({
      targets: sweepText,
      x: this.viewW / 2,
      duration: 180,
      ease: 'Back.easeOut',
      onComplete: () => {
        this.tweens.add({
          targets: sweepText,
          x: this.viewW + 180,
          alpha: 0,
          duration: 240,
          delay: 360,
          ease: 'Cubic.easeIn',
          onComplete: () => sweepText.destroy(),
        });
      },
    });

    // Printer short-circuits and jams for 3 seconds!
    this.printerJamUntil = Math.max(this.printerJamUntil, this.time.now + 3000);

    const letter = this.add.image(wx, wy - 20, 'special_resign').setScale(0.24).setDepth(47.5);
    const curve = new Phaser.Curves.QuadraticBezier(
      new Phaser.Math.Vector2(wx, wy - 20),
      new Phaser.Math.Vector2((wx + bx) / 2, this.stageTop + 10),
      new Phaser.Math.Vector2(bx, by)
    );
    const st = { t: 0 };
    const tmp = new Phaser.Math.Vector2();
    this.tweens.add({
      targets: st,
      t: 1,
      duration: 230,
      ease: 'Cubic.easeIn',
      onUpdate: () => {
        curve.getPoint(st.t, tmp);
        letter.setPosition(tmp.x, tmp.y);
        letter.setScale(Phaser.Math.Linear(0.24, 0.66, st.t));
        letter.angle = Phaser.Math.Linear(-28, 8, st.t);
      },
      onComplete: () => {
        // SLAP onto boss face + star_explosion + clean 2-beat impact (zap on printer jam) + damped punch shake!
        this.playSfx('zap', 0.78, 0.95);
        this.triggerPunchShake(4.2, 125);
        this.playVfxAnim('vfx_star_explosion_6x5', bx, by, { displaySize: 220, tint: 0xfef08a, depth: 48 });
        this.spawnRing(bx, by, 0xc084fc, 1.9);
        this.sparkEmitter.setParticleTint(0xfef08a);
        this.sparkEmitter.explode(20, bx, by);
        this.smokeEmitter.explode(14, bx, by - 8);
        this.confettiEmitter.explode(42, this.viewW * 0.3, this.stageTop + 20);
        this.confettiEmitter.explode(42, this.viewW * 0.7, this.stageTop + 20);

        this.resetBossTransform();
        this.boss.setTint(0x475569);
        this.boss.setAngle(-14);

        const qm = this.add
          .text(bx, this.bossBaseY - this.boss.displayHeight - 10, '???', {
            fontSize: '20px',
            fontStyle: 'bold',
            color: '#fef08a',
            stroke: '#1e1b4b',
            strokeThickness: 5,
            fontFamily: '-apple-system, PingFang SC, Microsoft YaHei, sans-serif',
            resolution: this.dpr,
          })
          .setOrigin(0.5)
          .setDepth(48.5);

        // Printer sparks & jams 3s
        this.playVfxAnim('vfx_electric_ring_6x5', this.printer.x, this.printer.y - 24, {
          displaySize: 130,
          tint: 0x38bdf8,
          depth: 47,
        });
        this.sparkEmitter.setParticleTint(0x38bdf8);
        this.sparkEmitter.explode(16, this.printer.x, this.printer.y - 24);
        this.smokeEmitter.explode(14, this.printer.x, this.printer.y - 26);
        this.spawnComicPopup(this.printer.x, this.printer.y - 42, '打印机炸火花卡死3秒！', '#e9d5ff');

        // Boss begs after 520ms
        this.time.delayedCall(520, () => {
          if (this.isEnded || this.onHome) return;
          const begVoice =
            this.stageCfg.bossSprite === 'boss_pm'
              ? 'voice_pm_beg'
              : this.stageCfg.bossSprite === 'boss_hr'
                ? 'voice_hr_beg'
                : this.pickNonRepeatVoice('bossBeg', VOICE_POOLS.bossBeg);
          this.playVoice(begVoice, false);
          this.spawnSpeechBubble(
            this.bossBaseX,
            this.bossBaseY - this.boss.displayHeight - 10,
            '别走啊！工资好商量！',
            'angry',
            'boss'
          );
        });

        this.tweens.add({
          targets: letter,
          y: by + 34,
          alpha: 0,
          angle: 28,
          duration: 500,
          delay: 1100,
          onComplete: () => letter.destroy(),
        });
        this.tweens.add({
          targets: qm,
          y: qm.y - 16,
          alpha: 0,
          duration: 420,
          delay: 1100,
          onComplete: () => qm.destroy(),
        });
        this.time.delayedCall(1550, () => {
          if (this.boss?.active) {
            this.boss.clearTint();
            this.boss.setPosition(this.bossBaseX, this.bossBaseY);
            this.boss.setAngle(0);
          }
        });
      },
    });
  }

  private playFreezeCutscene(): void {
    // Full-screen icy edges + wavy_blue + freezing_10x9 on boss & printer + blizzard snow particles!
    const wx = this.workerSprite.x;
    const wy = this.workerSprite.y;
    const bx = this.bossBaseX;
    const by = this.bossBaseY - this.boss.displayHeight * 0.5;
    const px = this.printer.x;
    const py = this.printer.y - this.printer.displayHeight * 0.45;
    this.playVoice('voice_worker_freeze', true, true);
    this.spawnSpeechBubble(wx, wy - this.workerSprite.displayHeight * 0.68, '假条已批，先冻会儿！', 'hype', 'worker');

    this.flashScreen(0xffffff, 0.52, 45);
    this.playVfxAnim('vfx_wavy_blue_6x5', this.viewW / 2, this.viewH * 0.48, {
      displayW: this.viewW * 1.15,
      displayH: this.viewH * 0.92,
      tint: 0x7dd3fc,
      alpha: 0.82,
      depth: 46,
    });
    this.snowEmitter.start();

    const slip = this.add.image(wx, wy - 18, 'tile_leave').setScale(0.28).setDepth(46.5);
    this.tweens.add({
      targets: slip,
      x: bx,
      y: by,
      angle: 360,
      duration: 210,
      ease: 'Quad.easeOut',
      onComplete: () => {
        slip.destroy();
        // Synced crisp freezing snap SFX on exact freeze frame!
        this.playSfx('ice_snap', 0.86, 1.0);
        this.playVfxAnim('vfx_freezing_10x9', bx, by, { displaySize: 130, depth: 47 });
        this.playVfxAnim('vfx_freezing_10x9', px, py, { displaySize: 120, depth: 47 });
        this.shardEmitter.setParticleTint(0x7dd3fc);
        this.shardEmitter.explode(20, bx, by);
        this.shardEmitter.explode(16, px, py);

        // Translucent ice cube around boss & printer
        this.bossIceBox?.destroy();
        const ice = this.add.graphics().setDepth(15);
        const bw = this.boss.displayWidth + 14;
        const bh = this.boss.displayHeight + 10;
        ice.fillStyle(0x7dd3fc, 0.38);
        ice.fillRoundedRect(bx - bw / 2, this.bossBaseY - bh + 2, bw, bh, 8);
        ice.lineStyle(2, 0xe0f2fe, 0.92);
        ice.strokeRoundedRect(bx - bw / 2, this.bossBaseY - bh + 2, bw, bh, 8);
        const pw = this.printer.displayWidth + 12;
        const ph = this.printer.displayHeight + 10;
        ice.fillStyle(0x7dd3fc, 0.34);
        ice.fillRoundedRect(px - pw / 2, this.mezzY - ph + 4, pw, ph, 8);
        ice.lineStyle(2, 0xe0f2fe, 0.88);
        ice.strokeRoundedRect(px - pw / 2, this.mezzY - ph + 4, pw, ph, 8);
        this.bossIceBox = ice;

        // Boss shivers inside ice (strictly anchored to bossBaseX)
        this.resetBossTransform();
        this.tweens.add({
          targets: this.boss,
          x: this.bossBaseX + 2.5,
          duration: 55,
          yoyo: true,
          repeat: 14,
          onComplete: () => {
            if (this.boss?.active) this.boss.setPosition(this.bossBaseX, this.bossBaseY);
          },
        });

        this.time.delayedCall(620, () => {
          if (this.isEnded || this.onHome) return;
          this.playVoice('voice_boss_frozen', false);
          this.spawnSpeechBubble(
            this.bossBaseX,
            this.bossBaseY - this.boss.displayHeight - 10,
            '好冷啊，谁批的假条！',
            'angry',
            'boss'
          );
        });
      },
    });
  }

  private playUndoCutscene(): void {
    // 0.35s full-screen VHS rewind glitch (cyan/red chromatic bars + scanlines + centered "◀◀ 已撤回") + demands sucked back into printer + printer bulges & smokes + boss stomps!
    this.playSfx('undo', 0.85, 1.0);
    this.playVoice('voice_worker_undo', true, true);

    const glitchG = this.add.graphics().setDepth(49.1).setBlendMode(Phaser.BlendModes.ADD);
    const drawGlitch = () => {
      glitchG.clear();
      // Scanlines
      glitchG.fillStyle(0xe2e8f0, 0.08);
      for (let y = 0; y < this.viewH; y += 6) {
        glitchG.fillRect(0, y, this.viewW, 2);
      }
      // Cyan & red chromatic aberration strips
      for (let i = 0; i < 6; i++) {
        const sy = Phaser.Math.Between(20, this.viewH - 40);
        const sh = Phaser.Math.Between(4, 16);
        glitchG.fillStyle(0x22d3ee, 0.24);
        glitchG.fillRect(-6, sy, this.viewW, sh);
        glitchG.fillStyle(0xf43f5e, 0.22);
        glitchG.fillRect(6, sy + 2, this.viewW, sh);
      }
    };
    drawGlitch();
    const glitchTimer = this.time.addEvent({ delay: 65, repeat: 4, callback: drawGlitch });

    const rewindLabel = this.add
      .text(this.viewW / 2, this.viewH * 0.44, '◀◀ 已撤回', {
        fontSize: '30px',
        fontStyle: 'bold',
        color: '#f8fafc',
        stroke: '#0ea5e9',
        strokeThickness: 7,
        fontFamily: '-apple-system, PingFang SC, Microsoft YaHei, sans-serif',
        resolution: this.dpr,
      })
      .setOrigin(0.5)
      .setDepth(49.4);
    this.tweens.add({
      targets: rewindLabel,
      x: this.viewW / 2 - 6,
      duration: 55,
      yoyo: true,
      repeat: 4,
    });
    this.time.delayedCall(350, () => {
      glitchTimer.remove();
      glitchG.destroy();
      rewindLabel.destroy();
    });

    // Pull 4 active demands flying backwards into printer nozzle!
    const alive = this.demands
      .filter((d) => !d.dying && d.sprite.active && d.kind !== 'mega')
      .sort((a, b) => a.sprite.x - b.sprite.x)
      .slice(0, 4);
    const nozzleX = this.printer.x + this.printer.displayWidth * 0.4;
    const nozzleY = this.printer.y - this.printer.displayHeight * 0.45;
    for (const d of alive) {
      d.dying = true;
      d.glow?.destroy();
      d.badge?.destroy();
      const sp = d.sprite;
      const sx = sp.x;
      const sy = sp.y;
      const key = sp.texture.key;
      const sc = sp.scaleX;
      sp.destroy();
      const ghost = this.add.image(sx, sy, key).setScale(sc).setDepth(45);
      this.tweens.add({
        targets: ghost,
        x: nozzleX,
        y: nozzleY,
        angle: -540,
        scale: sc * 0.2,
        alpha: 0.2,
        duration: 300,
        ease: 'Cubic.easeIn',
        onComplete: () => {
          ghost.destroy();
          this.sparkEmitter.setParticleTint(0x38bdf8);
          this.sparkEmitter.explode(5, nozzleX, nozzleY);
        },
      });
    }

    // Printer bulges & smokes, boss stomps angrily + synced jam thud SFX!
    this.time.delayedCall(280, () => {
      if (this.isEnded || this.onHome) return;
      this.playSfx('jam_thud', 0.82, 0.92);
      this.tweens.killTweensOf(this.printer);
      this.printer.setScale(this.printerBaseScale * 1.32, this.printerBaseScale * 1.24);
      this.tweens.add({
        targets: this.printer,
        scaleX: this.printerBaseScale,
        scaleY: this.printerBaseScale,
        duration: 280,
        ease: 'Elastic.easeOut',
      });
      this.smokeEmitter.explode(14, this.printer.x, this.printer.y - 26);

      this.resetBossTransform();
      this.tweens.add({
        targets: this.boss,
        y: this.bossBaseY - 14,
        angle: 12,
        duration: 85,
        yoyo: true,
        repeat: 2,
        onComplete: () => {
          if (this.boss?.active) {
            this.boss.setPosition(this.bossBaseX, this.bossBaseY);
            this.boss.setAngle(0);
          }
        },
      });
      this.playVoice('voice_boss_undo', false);
      this.spawnSpeechBubble(
        this.bossBaseX,
        this.bossBaseY - this.boss.displayHeight - 10,
        '我的需求怎么倒回去了！',
        'angry',
        'boss'
      );
    });
  }

  private initBoard(): void {
    this.clearIdleHint();
    for (const row of this.grid) {
      if (!row) continue;
      for (const tile of row) {
        tile?.container.destroy();
      }
    }
    this.grid = Array.from({ length: ROWS }, () => Array<BoardTile | null>(COLS).fill(null));
    const palette = this.getActiveColors();

    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const color = this.pickClusteredColor(r, c, palette);
        const tile = this.createTile(r, c, color, 'none', this.boardY - (ROWS - r) * 18);
        this.grid[r][c] = tile;
        const targetPos = this.cellCenter(r, c);
        this.tweens.add({
          targets: tile.container,
          y: targetPos.y,
          duration: 140 + (ROWS - r) * 10,
          ease: 'Quad.easeIn',
          onComplete: () => {
            if (!tile.container.active) return;
            this.tweens.add({
              targets: tile.container,
              scaleX: 1.04,
              scaleY: 0.93,
              duration: 52,
              yoyo: true,
              ease: 'Sine.easeOut',
            });
          },
        });
      }
    }

    // Seed Stage 2 unread locks or Stage 3 BSOD 2-HP ice locks
    if (this.stageCfg.unreadLockCount > 0) {
      this.seedInitialLocks('unread', this.stageCfg.unreadLockCount);
    } else if (this.stageCfg.id === 3) {
      // Stage 3 signature opening: center 3x3 BSOD frozen core!
      for (let r = 3; r <= 5; r++) {
        for (let c = 3; c <= 5; c++) {
          const t = this.grid[r]?.[c];
          if (t) this.applyTileLock(t, 'ice');
        }
      }
    } else if (this.stageCfg.iceLockCount > 0) {
      this.seedInitialLocks('ice', this.stageCfg.iceLockCount);
    }

    if (!this.hasValidMoves()) {
      this.shuffleBoard(true);
    }
    this.refreshBigGroupHighlight();
  }

  private showStageIntroBanner(): void {
    const oppName =
      this.stageCfg.bossSprite === 'boss_pm'
        ? '对手：蓝屏产品经理'
        : this.stageCfg.bossSprite === 'boss_hr'
          ? '对手：画饼女HR'
          : this.stageCfg.bossSprite === 'boss_client'
            ? '对手：终极甲方爸爸'
            : '对手：加班老板';
    const goalLine =
      this.stageCfg.mode === 'endless'
        ? '每240份晋升周目 · 轮战上司抽Buff'
        : this.stageCfg.isBoss
          ? `击败650HP三阶段BOSS · ${this.stageCfg.subtitle}`
          : `${oppName} · ${this.stageCfg.subtitle}`;
    const c = this.add
      .container(this.viewW / 2, this.stageTop + this.stageH * 0.52)
      .setDepth(49.5)
      .setAlpha(0)
      .setScale(0.92);
    const w = this.viewW - 22;
    const h = 62;
    const bg = this.add.graphics();
    bg.fillStyle(0x0f172a, 0.78);
    bg.fillRoundedRect(-w / 2, -h / 2, w, h, 14);
    bg.fillStyle(0xffffff, 0.08);
    bg.fillRoundedRect(-w / 2 + 2, -h / 2 + 2, w - 4, h * 0.44, 12);
    const borderTint =
      this.stageCfg.atmosphere === 'boss'
        ? 0xf43f5e
        : this.stageCfg.atmosphere === 'bsod'
          ? 0x38bdf8
          : this.stageCfg.atmosphere === 'deadline'
            ? 0xf97316
            : 0xfbbf24;
    bg.lineStyle(2, borderTint, 0.92);
    bg.strokeRoundedRect(-w / 2, -h / 2, w, h, 14);
    const t1 = this.add
      .text(0, -11, `${this.stageCfg.shortTitle}`, {
        fontSize: '15px',
        fontStyle: 'bold',
        color: '#fef08a',
        fontFamily: '-apple-system, PingFang SC, Microsoft YaHei, sans-serif',
        resolution: this.dpr,
      })
      .setOrigin(0.5);
    const t2 = this.add
      .text(0, 12, goalLine, {
        fontSize: '10.5px',
        fontStyle: 'bold',
        color: '#f1f5f9',
        fontFamily: '-apple-system, PingFang SC, Microsoft YaHei, sans-serif',
        resolution: this.dpr,
      })
      .setOrigin(0.5);
    c.add([bg, t1, t2]);
    this.tweens.add({
      targets: c,
      alpha: 1,
      scale: 1,
      duration: 180,
      ease: 'Back.easeOut',
      onComplete: () => {
        this.tweens.add({
          targets: c,
          alpha: 0,
          y: c.y - 12,
          duration: 220,
          delay: 820,
          ease: 'Cubic.easeIn',
          onComplete: () => c.destroy(),
        });
      },
    });
  }

  private refreshBigGroupHighlight(): void {
    const seen = new Set<string>();
    const big: BoardTile[] = [];
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const t = this.grid[r]?.[c];
        if (!t || t.special !== 'none' || t.lockType !== 'none') continue;
        const k = `${r},${c}`;
        if (seen.has(k)) continue;
        const g = this.findConnectedGroup(r, c);
        for (const item of g) seen.add(`${item.row},${item.col}`);
        if (g.length >= 8) {
          big.push(...g);
        }
      }
    }
    this.bigGroupTiles = big;
  }

  private updateBigGroupGlow(time: number): void {
    this.bigGroupGlowG.clear();
    if (!this.isStarted || this.isEnded || this.onHome || this.bigGroupTiles.length < 8) return;
    const pulse = 0.35 + 0.42 * Math.sin(time * 0.0075);
    const pad = this.cellSize - 2;
    this.bigGroupGlowG.lineStyle(2.8, 0xfde047, pulse);
    for (const t of this.bigGroupTiles) {
      if (!t.container.active) continue;
      this.bigGroupGlowG.strokeRoundedRect(
        t.container.x - pad / 2,
        t.container.y - pad / 2,
        pad,
        pad,
        8
      );
    }
  }

  private seedInitialLocks(lockType: Exclude<LockType, 'none'>, count: number): void {
    const spots: [number, number][] = [];
    for (let r = 2; r < ROWS - 1; r++) {
      for (let c = 1; c < COLS - 1; c++) {
        spots.push([r, c]);
      }
    }
    Phaser.Utils.Array.Shuffle(spots);
    for (let i = 0; i < Math.min(count, spots.length); i++) {
      const [r, c] = spots[i];
      const t = this.grid[r][c];
      if (t) this.applyTileLock(t, lockType);
    }
  }

  private applyTileLock(tile: BoardTile, lockType: Exclude<LockType, 'none'>): void {
    tile.lockSprite?.destroy();
    tile.lockType = lockType;
    tile.lockHp = lockType === 'ice' ? 2 : 1;
    const key =
      lockType === 'ice'
        ? 'overlay_ice_lock'
        : lockType === 'chain'
          ? 'overlay_chain_lock'
          : 'overlay_unread_lock';
    const overlay = this.add.image(0, 0, key).setAlpha(0.95);
    tile.container.add(overlay);
    tile.lockSprite = overlay;
    this.resizeTileVisual(tile);
  }

  private pickClusteredColor(r: number, c: number, palette: TileColor[]): TileColor {
    if (this.stageCfg.clusterBias > 0 && Math.random() < this.stageCfg.clusterBias) {
      const left = c > 0 ? this.grid[r]?.[c - 1] : null;
      const up = r > 0 ? this.grid[r - 1]?.[c] : null;
      const ref = left && up ? (Math.random() < 0.5 ? left : up) : left || up;
      if (ref && palette.includes(ref.color)) return ref.color;
    }
    return Phaser.Utils.Array.GetRandom(palette);
  }

  private countBoardLocks(lockType: Exclude<LockType, 'none'>): number {
    let n = 0;
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (this.grid[r]?.[c]?.lockType === lockType) n++;
      }
    }
    return n;
  }

  private damageAdjacentLocks(clearedTiles: BoardTile[]): void {
    const hitSet = new Set<BoardTile>();
    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    for (const ct of clearedTiles) {
      for (const [dr, dc] of dirs) {
        const nr = ct.row + dr;
        const nc = ct.col + dc;
        if (nr < 0 || nr >= ROWS || nc < 0 || nc >= COLS) continue;
        const nb = this.grid[nr][nc];
        if (nb && nb.lockType !== 'none') hitSet.add(nb);
      }
    }

    const shatteredIceCells: BoardTile[] = [];
    const damageOneLock = (t: BoardTile, isSplash: boolean): void => {
      if (t.lockType === 'none') return;
      const pos = this.cellCenter(t.row, t.col);
      t.lockHp--;
      if (t.lockHp > 0) {
        if (!isSplash) this.playSfx('ice_break', 0.55, 1.18);
        t.lockSprite?.setAlpha(0.54);
        this.shardEmitter.setParticleTint(0xbae6fd);
        this.shardEmitter.explode(6, pos.x, pos.y);
      } else {
        const prev = t.lockType;
        t.lockType = 'none';
        t.lockHp = 0;
        t.lockSprite?.destroy();
        t.lockSprite = undefined;
        if (prev === 'ice') {
          this.playSfx('ice_break', 0.78, 0.96);
          this.spawnIceBreakBurst(pos.x, pos.y);
          shatteredIceCells.push(t);
          if (this.stageCfg.subGoalKind === 'ice') {
            this.subGoalProgress++;
            this.emitHud();
            this.checkStageGoalComplete();
          }
        } else if (prev === 'chain') {
          this.playSfx('unlock', 0.72, 0.96);
          this.sparkEmitter.setParticleTint(0xfbbf24);
          this.sparkEmitter.explode(10, pos.x, pos.y);
        } else {
          this.playSfx('unlock', 0.72, 1.06);
          this.sparkEmitter.setParticleTint(0xf87171);
          this.sparkEmitter.explode(8, pos.x, pos.y);
          if (this.stageCfg.subGoalKind === 'unread') {
            this.subGoalProgress++;
            this.unreadStreakCounter++;
            if (this.unreadStreakCounter >= 3) {
              this.unreadStreakCounter = 0;
              // Stage 2 counterattack: Mute Group 4s + free laser on board!
              this.printerJamUntil = Math.max(this.printerJamUntil, this.time.now + 4000);
              this.playSfx('powerup', 0.8, 1.08);
              this.spawnBigBanner('群聊免打扰4秒！天降激光！', '#a7f3d0', '#065f46', 20);
              this.spawnFreeSpecialOnBoard('laser');
              this.triggerWorkerAttackPose(450);
              this.hitBossDirect(3, 0x34d399, true, '群聊禁言！-28');
            }
            this.emitHud();
            this.checkStageGoalComplete();
          }
        }
      }
    };

    for (const t of hitSet) damageOneLock(t, false);

    // Stage 3 signature counterattack: shattered ice splashes 1 damage to orthogonal ice neighbors!
    if (shatteredIceCells.length > 0) {
      for (const ic of shatteredIceCells) {
        for (const [dr, dc] of dirs) {
          const nr = ic.row + dr;
          const nc = ic.col + dc;
          const nb = this.grid[nr]?.[nc];
          if (nb && nb.lockType === 'ice') {
            damageOneLock(nb, true);
          }
        }
      }
      // If all ice on board is cleared -> System Reboot Success! Stun PM 2.5s + wipe half of demands!
      if (this.stageCfg.id === 3 && this.countBoardLocks('ice') === 0) {
        this.printerJamUntil = Math.max(this.printerJamUntil, this.time.now + 2500);
        this.playSfx('zap', 0.72, 1.15);
        this.spawnBigBanner('系统重启成功！清屏反杀！', '#bae6fd', '#0c4a6e', 22);
        this.triggerWorkerAttackPose(450);
        this.hitBossDirect(3, 0x38bdf8, true, '系统重启反杀 -42!!');
        const alive = this.demands.filter((d) => !d.dying && d.sprite.active);
        const wipeCount = Math.ceil(alive.length * 0.5);
        for (let i = 0; i < wipeCount; i++) {
          this.destroyDemandWithJuice(alive[i]);
        }
        this.queueWorkerSlideRight(42);
      }
    }
  }

  private cellCenter(row: number, col: number): { x: number; y: number } {
    return {
      x: this.boardX + col * this.cellSize + this.cellSize / 2,
      y: this.boardY + row * this.cellSize + this.cellSize / 2,
    };
  }

  private createTile(
    row: number,
    col: number,
    color: TileColor,
    special: SpecialType,
    startY?: number
  ): BoardTile {
    const pos = this.cellCenter(row, col);
    const container = this.add.container(pos.x, startY ?? pos.y);
    this.boardLayer.add(container);

    const bgKey =
      special === 'laser'
        ? 'tile_frame_laser'
        : special === 'bomb'
          ? 'tile_frame_bomb'
          : special === 'resign'
            ? 'tile_frame_resign'
            : `tile_bg_${color}`;
    const bg = this.add.image(0, 0, bgKey);
    const iconKey = special !== 'none' ? SPECIAL_SPRITES[special] : TILE_TEXTURES[color];
    const icon = this.add.image(0, -1, iconKey);

    let aura: Phaser.GameObjects.Image | undefined;
    if (special !== 'none') {
      const auraTint =
        special === 'laser' ? 0x38bdf8 : special === 'bomb' ? 0xfbbf24 : 0xc084fc;
      aura = this.add
        .image(0, 0, 'pt_glow')
        .setTint(auraTint)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setAlpha(0.72);
      container.add([aura, bg, icon]);
      this.tweens.add({
        targets: aura,
        alpha: { from: 0.45, to: 0.9 },
        duration: 520,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    } else {
      container.add([bg, icon]);
    }

    const tile: BoardTile = {
      row,
      col,
      color,
      special,
      lockType: 'none',
      lockHp: 0,
      container,
      bg,
      icon,
      aura,
    };
    this.resizeTileVisual(tile);
    return tile;
  }

  private isEffectivelyPaused(): boolean {
    return this.isPaused || this.settingsPaused || this.buffModalPaused;
  }

  private bindInput(): void {
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (!this.isStarted || this.isEffectivelyPaused() || this.isEnded || this.onHome) return;
      this.unlockAudioContext();

      // 5-Tap K.O. Finisher: ANY tap/touch anywhere on screen counts!
      if (this.koActive) {
        if (!this.koFinishing) {
          this.handleKoTap(pointer.worldX, pointer.worldY);
        }
        return;
      }

      // Upper-stage interactive character pokes (zero conflict with lower 9x9 board!)
      if (pointer.worldY < this.stageBottom) {
        if (this.tryHandleUpperStagePoke(pointer.worldX, pointer.worldY)) {
          return;
        }
      }

      const col = Math.floor((pointer.worldX - this.boardX) / this.cellSize);
      const row = Math.floor((pointer.worldY - this.boardY) / this.cellSize);
      if (row < 0 || row >= ROWS || col < 0 || col >= COLS) return;
      this.handleCellTap(row, col);
    });
  }

  private tryHandleUpperStagePoke(wx: number, wy: number): boolean {
    const bW = this.boss.displayWidth * 0.55 + 14;
    const bH = this.boss.displayHeight + 14;
    if (Math.abs(wx - this.boss.x) <= bW && wy >= this.boss.y - bH && wy <= this.boss.y + 12) {
      this.handleBossPoke();
      return true;
    }

    const pW = this.printer.displayWidth * 0.55 + 12;
    const pH = this.printer.displayHeight + 12;
    if (Math.abs(wx - this.printer.x) <= pW && wy >= this.printer.y - pH && wy <= this.printer.y + 12) {
      this.handlePrinterPoke();
      return true;
    }

    const wW = this.workerSprite.displayWidth * 0.55 + 16;
    const wH = this.workerSprite.displayHeight * 0.55 + 16;
    if (
      Math.abs(wx - this.workerSprite.x) <= wW &&
      Math.abs(wy - this.workerSprite.y) <= wH
    ) {
      this.handleWorkerPoke();
      return true;
    }

    return false;
  }

  public handleBossPoke(): void {
    const now = this.time.now;
    this.interactionCounts.boss++;
    this.playSfx('hit', 0.65, Phaser.Math.FloatBetween(0.95, 1.15));
    this.vibrate(10);

    this.boss.setTintFill(0xffffff);
    this.time.delayedCall(75, () => {
      if (this.boss.active) this.boss.clearTint();
    });
    this.resetBossTransform();
    this.boss.setScale(this.bossBaseScale * 0.9, this.bossBaseScale * 1.12);
    this.boss.setAngle(-16);
    this.tweens.add({
      targets: this.boss,
      scaleX: this.bossBaseScale,
      scaleY: this.bossBaseScale,
      angle: 0,
      duration: 240,
      ease: 'Back.easeOut',
    });

    this.starEmitter.setParticleTint(0xfef08a);
    this.starEmitter.explode(8, this.boss.x, this.boss.y - this.boss.displayHeight * 0.6);

    // 5-tap within 3.5s -> Printer Jam 1.5s easter egg (10s cooldown)
    this.bossPokeTimestamps = this.bossPokeTimestamps.filter((t) => now - t <= 3500);
    this.bossPokeTimestamps.push(now);

    if (this.bossPokeTimestamps.length >= 5 && now >= this.jamCooldownUntil) {
      this.bossPokeTimestamps = [];
      this.printerJamUntil = now + 1500;
      this.jamCooldownUntil = now + 10000;
      this.interactionCounts.jam++;

      this.playSfx('jam_paper', 0.82, 1.0);
      this.spawnComicPopup(
        this.viewW / 2,
        this.mezzY - 18,
        '老板晕眩！打印机卡纸1.5秒！',
        '#fde047'
      );
      if (this.stageCfg.isBoss) {
        this.triggerBossBrokenStance();
      } else {
        for (let i = 0; i < 3; i++) {
          const star = this.add
            .image(this.boss.x, this.boss.y - this.boss.displayHeight - 4, 'pt_star')
            .setScale(0.24)
            .setTint(0xfef08a)
            .setBlendMode(Phaser.BlendModes.ADD)
            .setDepth(35);
          const startAng = (i * Math.PI * 2) / 3;
          const st = { t: 0 };
          this.tweens.add({
            targets: st,
            t: 1,
            duration: 1400,
            onUpdate: () => {
              const a = startAng + st.t * Math.PI * 4.5;
              star.setPosition(
                this.boss.x + Math.cos(a) * 20,
                this.boss.y - this.boss.displayHeight + Math.sin(a) * 6
              );
            },
            onComplete: () => star.destroy(),
          });
        }
      }
      this.smokeEmitter.explode(8, this.printer.x, this.printer.y - 24);
      return;
    }

    let voiceKey = 'voice_boss_poked';
    let quote = '哎哟，反了天了敢戳老板！';
    if (this.stageCfg.bossSprite === 'boss_pm') {
      voiceKey = 'voice_pm_line';
      quote = '这需求很简单，顺手改一下！';
    } else if (this.stageCfg.bossSprite === 'boss_hr') {
      voiceKey = 'voice_hr_line';
      quote = '年轻人多锻炼，公司不会亏待你！';
    } else if (this.stageCfg.bossSprite === 'boss_client') {
      voiceKey = 'voice_client_broken';
      quote = '哎呀，我的墨镜！';
      this.bossBrokenUntil = Math.max(this.bossBrokenUntil, now + 900);
      this.boss.setTexture('boss_client_broken');
    }

    this.playVoice(voiceKey, true);
    this.spawnSpeechBubble(this.boss.x, this.boss.y - this.boss.displayHeight - 10, quote, true);
  }

  public handleWorkerPoke(): void {
    const now = this.time.now;
    this.interactionCounts.worker++;
    this.vibrate(8);

    this.tweens.killTweensOf(this.workerSprite);
    this.workerSprite.setScale(this.workerBaseScale * 0.88, this.workerBaseScale * 1.18);
    this.tweens.add({
      targets: this.workerSprite,
      scaleX: this.workerBaseScale,
      scaleY: this.workerBaseScale,
      duration: 240,
      ease: 'Back.easeOut',
    });

    this.sparkEmitter.setParticleTint(0x4ade80);
    this.sparkEmitter.explode(10, this.workerSprite.x, this.workerSprite.y - 16);
    const glow = this.add
      .image(this.workerSprite.x, this.workerSprite.y - 8, 'pt_glow')
      .setScale(0.32)
      .setTint(0x4ade80)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(34);
    this.tweens.add({
      targets: glow,
      scale: 0.72,
      alpha: 0,
      duration: 260,
      onComplete: () => glow.destroy(),
    });

    const pick1 = Math.random() < 0.5;
    this.playVoice(pick1 ? 'voice_worker_poke1' : 'voice_worker_poke2', true);
    this.spawnSpeechBubble(
      this.workerSprite.x,
      this.workerSprite.y - this.workerSprite.displayHeight * 0.65,
      pick1 ? '别戳了，我在摸鱼呢！' : '谢谢续命！',
      false
    );

    if (now >= this.workerCheerCooldownUntil) {
      this.workerCheerCooldownUntil = now + 3000;
      this.queueWorkerSlideRight(14);
    }
  }

  public handlePrinterPoke(): void {
    const now = this.time.now;
    this.interactionCounts.printer++;
    this.vibrate(10);

    const origX = this.printer.x;
    this.tweens.killTweensOf(this.printer);
    this.printer.setScale(this.printerBaseScale * 1.14, this.printerBaseScale * 0.88);
    this.tweens.add({
      targets: this.printer,
      x: origX + 4,
      duration: 42,
      yoyo: true,
      repeat: 3,
      onComplete: () => {
        if (!this.printer.active) return;
        this.printer.setPosition(origX, this.mezzY + 2);
        this.printer.setScale(this.printerBaseScale);
      },
    });

    if (now < this.freezeEndTime) {
      this.playSfx('ice_break', 0.75, 1.15);
      this.shardEmitter.setParticleTint(0xbae6fd);
      this.shardEmitter.explode(14, this.printer.x, this.printer.y - 24);
      this.spawnSpeechBubble(this.printer.x, this.printer.y - this.printer.displayHeight - 10, '冰碴掉一地！', false);
    } else {
      this.playSfx('hit', 0.58, 0.88);
      this.smokeEmitter.explode(7, this.printer.x, this.printer.y - 28);
      this.sparkEmitter.setParticleTint(0xfbbf24);
      this.sparkEmitter.explode(8, this.printer.x, this.printer.y - 24);
      this.spawnSpeechBubble(this.printer.x, this.printer.y - this.printer.displayHeight - 10, '别拍了要冒烟了！', false);
    }
  }

  private triggerBigClearBanter(): void {
    // >=6 match counterattack: shockwave pushes boss back clutching head + flaming aura; worker drifts & cheers!
    this.playVoice('voice_worker_bigclear', false);
    this.spawnSpeechBubble(
      this.workerSprite.x,
      this.workerSprite.y - this.workerSprite.displayHeight * 0.68,
      '驳回需求，准点下班！',
      'hype',
      'worker'
    );

    // Worker joyful chair drift + hop
    this.queueWorkerSlideRight(18);
    if (this.workerSprite?.active) {
      this.tweens.killTweensOf(this.workerSprite);
      this.workerSprite.setScale(this.workerBaseScale * 0.9, this.workerBaseScale * 1.15);
      this.tweens.add({
        targets: this.workerSprite,
        scaleX: this.workerBaseScale,
        scaleY: this.workerBaseScale,
        angle: { from: -8, to: 8 },
        duration: 140,
        yoyo: true,
        ease: 'Back.easeOut',
        onComplete: () => {
          if (this.workerSprite?.active) this.workerSprite.setAngle(0);
        },
      });
    }

    // Shockwave blows boss back + fire puff on boss head (strictly anchored to bossBaseX)
    this.resetBossTransform();
    this.boss.setTint(0xfca5a5);
    this.fireEmitter.explode(10, this.bossBaseX, this.bossBaseY - this.boss.displayHeight * 0.85);
    this.tweens.add({
      targets: this.boss,
      x: Math.max(24, this.bossBaseX - 14),
      angle: -16,
      duration: 120,
      yoyo: true,
      ease: 'Back.easeOut',
      onComplete: () => {
        if (this.boss?.active) {
          this.boss.clearTint();
          this.boss.setPosition(this.bossBaseX, this.bossBaseY);
          this.boss.setAngle(0);
        }
      },
    });

    this.time.delayedCall(380, () => {
      if (this.isEnded || this.onHome) return;
      this.spawnSpeechBubble(
        this.boss.x,
        this.boss.y - this.boss.displayHeight - 10,
        '谁准你下班的！',
        'angry',
        'boss'
      );
      this.playVoicePool('bossTaunt', VOICE_POOLS.bossTaunt, false);
    });
  }

  public handleCellTap(row: number, col: number): void {
    if (!this.isStarted || this.isEffectivelyPaused() || this.isEnded || this.onHome) return;
    if (this.time.now - this.lastTapMs < 55) return;

    const tile = this.grid[row]?.[col];
    if (!tile) return;

    this.lastTapMs = this.time.now;
    this.lastInputMs = this.time.now;
    this.clearIdleHint();

    // Bomb prop (一键撤回) can blast even locked tiles + plays undo cutscene!
    if (this.bombMode) {
      this.bombMode = false;
      this.bombCount = Math.max(0, this.bombCount - 1);
      this.emitHud();
      const targets = this.collectAreaTiles(row, col, 1);
      this.executeBlastClear(targets, row, col, 'undo', '一键撤回！');
      return;
    }

    // Locked tiles cannot be tapped directly
    if (tile.lockType !== 'none') {
      this.playSfx('invalid', 0.55, 0.9);
      this.wiggleTile(tile);
      return;
    }

    // Engine 1: Adjacent Special Combo Fusion!
    if (tile.special !== 'none') {
      const partner = this.findAdjacentSpecial(row, col);
      if (partner) {
        this.executeSpecialFusion(tile, partner);
        return;
      }
    }

    if (tile.special === 'laser') {
      const targets = this.collectRowTiles(row);
      this.executeBlastClear(targets, row, col, 'laser', '摸鱼激光！');
      return;
    }
    if (tile.special === 'bomb') {
      const targets = this.collectAreaTiles(row, col, 1);
      this.executeBlastClear(targets, row, col, 'bomb', '年假轰炸！');
      return;
    }
    if (tile.special === 'resign') {
      this.executeResignClear(row, col);
      return;
    }

    const group = this.findConnectedGroup(row, col);
    if (group.length < 2) {
      this.playSfx('invalid', 0.52, Phaser.Math.FloatBetween(0.92, 1.08));
      this.wiggleTile(tile);
      return;
    }

    this.executeNormalClear(group, row, col);
  }

  private findAdjacentSpecial(row: number, col: number): BoardTile | null {
    const dirs = [
      [0, 1],
      [0, -1],
      [1, 0],
      [-1, 0],
    ];
    for (const [dr, dc] of dirs) {
      const nb = this.grid[row + dr]?.[col + dc];
      if (nb && nb.lockType === 'none' && nb.special !== 'none') return nb;
    }
    return null;
  }

  private collectColTiles(col: number): BoardTile[] {
    const list: BoardTile[] = [];
    for (let r = 0; r < ROWS; r++) {
      const t = this.grid[r]?.[col];
      if (t) list.push(t);
    }
    return list;
  }

  private executeSpecialFusion(a: BoardTile, b: BoardTile): void {
    this.bumpCombo();
    const posA = this.cellCenter(a.row, a.col);
    const pair = [a.special, b.special].sort().join('+');
    this.flashScreen(0xffffff, 0.58, 45);
    this.triggerPunchShake(4.2, 125);
    this.playVoice('voice_worker_chain', true, true);

    // Resign + Any Special: transform all tiles of most common color into laser/bomb & chain detonate!
    if (a.special === 'resign' || b.special === 'resign') {
      const otherSpecial: Exclude<SpecialType, 'none'> =
        a.special === 'resign'
          ? b.special === 'laser'
            ? 'laser'
            : 'bomb'
          : a.special === 'laser'
            ? 'laser'
            : 'bomb';
      const counts: Record<TileColor, BoardTile[]> = { coffee: [], fish: [], leave: [], redbull: [] };
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          const t = this.grid[r]?.[c];
          if (t && t !== a && t !== b && t.special === 'none' && t.lockType === 'none') {
            counts[t.color].push(t);
          }
        }
      }
      const bestColor = ALL_COLORS.reduce((x, y) => (counts[y].length > counts[x].length ? y : x));
      const transformed: BoardTile[] = [a, b];
      for (const t of counts[bestColor].slice(0, 6)) {
        const { row, col, color } = t;
        t.container.destroy();
        const nt = this.createTile(row, col, color, otherSpecial);
        this.grid[row][col] = nt;
        transformed.push(nt);
      }
      this.playSfx('resign', 0.92, 1.0);
      this.spawnBigBanner('终极合体！全屏技能化连爆！', '#e9d5ff', '#4c1d95', 24);
      this.executeBlastClear(transformed, a.row, a.col, otherSpecial === 'laser' ? 'laser' : 'bomb', '合体大招！');
      return;
    }

    if (pair === 'laser+laser') {
      // Cross full-screen sweep (row + col)!
      const set = new Set<BoardTile>([...this.collectRowTiles(a.row), ...this.collectColTiles(a.col), a, b]);
      this.spawnBigBanner('合体大招！十字激光全屏扫射！', '#7dd3fc', '#0c4a6e', 24);
      this.executeBlastClear(Array.from(set), a.row, a.col, 'laser', '十字激光！');
      return;
    }

    if (pair === 'bomb+bomb') {
      // 5x5 Super Nuke!
      const targets = this.collectAreaTiles(a.row, a.col, 2);
      if (!targets.includes(b)) targets.push(b);
      this.spawnBigBanner('合体大招！5×5 超级核爆！', '#fde047', '#7f1d1d', 26);
      this.spawnExplosionBurst(posA.x, posA.y, 1.6);
      this.executeBlastClear(targets, a.row, a.col, 'bomb', '超级核爆！');
      return;
    }

    // Laser + Bomb: 3-Row Wide Blast Sweep!
    const wide = new Set<BoardTile>([a, b]);
    for (let r = Math.max(0, a.row - 1); r <= Math.min(ROWS - 1, a.row + 1); r++) {
      for (const t of this.collectRowTiles(r)) wide.add(t);
      this.spawnLaserBeam(r);
    }
    this.spawnBigBanner('合体大招！三排宽幅爆裂扫射！', '#fef08a', '#1e3a8a', 24);
    this.executeBlastClear(Array.from(wide), a.row, a.col, 'bomb', '三排爆裂！');
  }

  private addFeverGauge(color: TileColor, len: number): void {
    if (this.time.now < this.feverRampageUntil) return;
    let gain = len * 2.2;
    if (color === 'coffee') {
      if (this.stageCfg.id === 1) gain *= 2.0; // Stage 1: coffee double charge!
      if (this.endlessBuffs.double_espresso > 0) gain *= 1 + 0.8 * this.endlessBuffs.double_espresso;
    }
    this.feverGauge = Math.min(100, this.feverGauge + gain);
    if (this.feverGauge >= 100) {
      this.feverGauge = 0;
      this.triggerFeverRampage();
    }
  }

  private triggerFeverRampage(): void {
    this.feverRampageUntil = this.time.now + 6000;
    this.playSfx('boost', 0.88, 1.05);
    this.playVoice('voice_worker_fever', true, true);
    this.flashScreen(0xffffff, 0.5, 45);
    this.spawnBigBanner('摸鱼暴走 6 秒！免费镀金双技能！', '#fef08a', '#9a3412', 22);
    this.spawnFreeSpecialOnBoard(Math.random() < 0.5 ? 'laser' : 'bomb');
    this.spawnFreeSpecialOnBoard(Math.random() < 0.5 ? 'bomb' : 'laser');
    this.queueWorkerSlideRight(36);
  }

  private triggerDeskSlamSave(): void {
    this.deskSlamUsed = true;
    this.playSfx('resign', 0.9, 1.05);
    this.playVoice('voice_worker_epic', true, true);
    this.flashScreen(0xffffff, 0.6, 45);
    this.triggerPunchShake(4.4, 130);
    this.spawnBigBanner('绝地拍桌！！滚开！！', '#fecaca', '#7f1d1d', 30);

    // Blast all demands in left half of upper stage away!
    const wipeX = this.viewW * 0.66;
    for (const d of this.demands) {
      if (!d.dying && d.sprite.active && d.sprite.x <= wipeX && d.kind !== 'mega') {
        this.destroyDemandWithJuice(d);
      }
    }
    this.queueWorkerSlideRight(Math.round(this.viewW * 0.34));
    this.spawnFreeSpecialOnBoard('resign', '绝地离职信！');
  }

  private wiggleTile(tile: BoardTile): void {
    this.tweens.killTweensOf(tile.container);
    const pos = this.cellCenter(tile.row, tile.col);
    tile.container.setPosition(pos.x, pos.y);
    this.tweens.add({
      targets: tile.container,
      x: pos.x + 4,
      duration: 40,
      yoyo: true,
      repeat: 2,
    });
  }

  private findConnectedGroup(startR: number, startC: number): BoardTile[] {
    const start = this.grid[startR][startC];
    if (!start || start.special !== 'none' || start.lockType !== 'none') return [];
    const targetColor = start.color;
    const visited = new Set<string>();
    const queue: [number, number][] = [[startR, startC]];
    const group: BoardTile[] = [];
    visited.add(`${startR},${startC}`);

    while (queue.length > 0) {
      const [r, c] = queue.shift()!;
      const t = this.grid[r][c];
      if (!t || t.special !== 'none' || t.lockType !== 'none' || t.color !== targetColor) continue;
      group.push(t);
      const dirs = [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ];
      for (const [dr, dc] of dirs) {
        const nr = r + dr;
        const nc = c + dc;
        const k = `${nr},${nc}`;
        if (nr >= 0 && nr < ROWS && nc >= 0 && nc < COLS && !visited.has(k)) {
          visited.add(k);
          queue.push([nr, nc]);
        }
      }
    }
    return group;
  }

  private findLargestGroup(): BoardTile[] {
    const seen = new Set<string>();
    let best: BoardTile[] = [];
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const t = this.grid[r][c];
        if (!t || t.lockType !== 'none') continue;
        if (t.special !== 'none') return [t];
        const key = `${r},${c}`;
        if (seen.has(key)) continue;
        const g = this.findConnectedGroup(r, c);
        for (const item of g) seen.add(`${item.row},${item.col}`);
        if (g.length > best.length) best = g;
      }
    }
    return best.length >= 2 ? best : [];
  }

  private showIdleHint(): void {
    if (this.hintTiles.length > 0) return;
    const best = this.findLargestGroup();
    if (best.length === 0) return;
    this.hintTiles = best;
    for (const t of best) {
      if (!t.container.active) continue;
      const tw = this.tweens.add({
        targets: t.container,
        scale: { from: 1, to: 1.1 },
        duration: 420,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
      this.hintTweens.push(tw);
    }
  }

  private clearIdleHint(): void {
    for (const tw of this.hintTweens) tw.stop();
    for (const t of this.hintTiles) {
      if (t.container && t.container.active) t.container.setScale(1);
    }
    this.hintTweens = [];
    this.hintTiles = [];
  }

  private collectRowTiles(row: number): BoardTile[] {
    const list: BoardTile[] = [];
    for (let c = 0; c < COLS; c++) {
      const t = this.grid[row][c];
      if (t) list.push(t);
    }
    return list;
  }

  private collectAreaTiles(centerR: number, centerC: number, radius: number): BoardTile[] {
    const list: BoardTile[] = [];
    for (let r = centerR - radius; r <= centerR + radius; r++) {
      for (let c = centerC - radius; c <= centerC + radius; c++) {
        if (r >= 0 && r < ROWS && c >= 0 && c < COLS) {
          const t = this.grid[r][c];
          if (t) list.push(t);
        }
      }
    }
    return list;
  }

  private bumpCombo(): void {
    const now = this.time.now;
    if (now - this.lastClearTime < COMBO_WINDOW_MS) {
      this.combo++;
    } else {
      this.combo = 1;
      this.fever10Played = false;
      this.fever50Played = false;
    }
    this.lastClearTime = now;
    if (this.combo > this.maxCombo) this.maxCombo = this.combo;

    if (this.combo >= 10 && !this.fever10Played) {
      this.fever10Played = true;
      this.playSfx('boost', 0.85, 1.0);
      this.playVoice('voice_worker_fever', true, true);
      this.spawnBigBanner('狂热摸鱼 ×10！', '#fbbf24', '#7c2d12', 26);
    }
    if (this.combo >= 50 && !this.fever50Played) {
      this.fever50Played = true;
      this.playSfx('level_up', 0.92, 1.15);
      this.playVoice('voice_worker_superfever', true, true);
      this.spawnBigBanner('紫金觉醒 ×50！！', '#e9d5ff', '#4c1d95', 30);
    }
  }

  private collapseTileToCenter(tile: BoardTile, targetX: number, targetY: number, tint: number): void {
    const { x, y } = tile.container;
    this.sparkEmitter.setParticleTint(tint);
    this.sparkEmitter.explode(3, x, y);
    this.tweens.killTweensOf(tile.container);
    this.tweens.add({
      targets: tile.container,
      x: targetX,
      y: targetY,
      scale: 0.2,
      alpha: 0.25,
      duration: 80,
      ease: 'Cubic.easeIn',
      onComplete: () => tile.container.destroy(),
    });
  }

  private executeNormalClear(group: BoardTile[], tapR: number, tapC: number): void {
    this.bumpCombo();
    const isFever = this.combo >= 10;
    const len = group.length;
    // 4-tier clear scale: 2-4 (Tier 1), 5-7 (Tier 2 -> laser), 8-11 (Tier 3 -> bomb), 12+ (Tier 4 -> resign)
    const tier: ClearTier = len >= 12 ? 4 : len >= 8 ? 3 : len >= 5 ? 2 : 1;
    const isHeavy = tier >= 3;

    // 10-step xylophone combo scale (pop_1..pop_10 MAX chord at natural 1.0 pitch)
    const popStep = Math.min(Math.max(this.combo, 1), 10);
    this.playSfx(`pop_${popStep}`, 0.76, 1.0);

    // Damage orthogonally adjacent locks BEFORE removing cells
    this.damageAdjacentLocks(group);

    const color = group[0].color;
    const tint = TILE_TINTS[color];
    const laserThreshold = this.endlessBuffs.turbo_charge > 0 ? 4 : 5;
    const spawnSpecial: SpecialType =
      tier === 4 ? 'resign' : tier === 3 ? 'bomb' : len >= laserThreshold ? 'laser' : 'none';
    this.addFeverGauge(color, len);

    let cx = 0;
    let cy = 0;
    const tapPos = this.cellCenter(tapR, tapC);
    for (const t of group) {
      const pos = this.cellCenter(t.row, t.col);
      cx += pos.x;
      cy += pos.y;
      this.grid[t.row][t.col] = null;
      if (spawnSpecial !== 'none') {
        this.collapseTileToCenter(t, tapPos.x, tapPos.y, tint);
      } else {
        this.popTileVisual(t, tint);
      }
    }
    cx /= len;
    cy /= len;

    if (spawnSpecial !== 'none') {
      const specialTile = this.createTile(tapR, tapC, color, spawnSpecial);
      specialTile.container.setScale(0.01).setAlpha(0);
      this.grid[tapR][tapC] = specialTile;
      const ringTint =
        spawnSpecial === 'laser' ? 0x38bdf8 : spawnSpecial === 'bomb' ? 0xfbbf24 : 0xc084fc;
      this.time.delayedCall(80, () => {
        if (!specialTile.container.active) return;
        // Avoid stacking powerup on top of Tier 3/4 main clear SFX
        if (tier <= 2) {
          this.playSfx('powerup', 0.72, 1.04);
        }
        specialTile.container.setAlpha(1).setScale(0.25);
        this.tweens.add({
          targets: specialTile.container,
          scale: 1,
          duration: 210,
          ease: 'Back.easeOut',
        });
        this.spawnRing(tapPos.x, tapPos.y, ringTint, 1.3);
        this.starEmitter.setParticleTint(ringTint);
        this.starEmitter.explode(10, tapPos.x, tapPos.y);
      });
    }

    if (tier === 4) {
      // Tier 4 (12+ Epic Clear): single clean main SFX (epic_sparkle) + damped vertical punch shake
      this.playSfx('epic_sparkle', 0.92, 1.0);
      this.triggerHaptic('ultimate');
      this.triggerPunchShake(4.0, 125);
      this.dimScreen(0x0b051d, 0.56, 380, 220);
      this.flashScreen(0xffffff, 0.58, 45);
      this.playVfxAnim('vfx_lightstreaks_6x5', this.viewW / 2, this.viewH * 0.46, {
        displayW: this.viewW * 1.15,
        displayH: this.viewH * 0.9,
        tint,
        depth: 33.5,
      });
      this.spawnRing(cx, cy, tint, 2.3);
      this.confettiEmitter.explode(42, this.viewW * 0.3, this.stageTop + 26);
      this.confettiEmitter.explode(42, this.viewW * 0.7, this.stageTop + 26);
      this.spawnBigBanner('史诗爆破！！', '#fef08a', '#7c2d12', 34);
      this.playVoice('voice_worker_epic', true, true);
      // Drift worker chair all the way back to max safe zone
      this.queueWorkerSlideRight(Math.round(this.viewW * 0.4));
      this.animateBossBlownDizzy();
      if (this.stageCfg.isBoss) this.triggerBossBrokenStance();
    } else if (tier === 3) {
      // Tier 3 (8-11 Crit Clear): single clean main SFX (crit_impact), NO full-screen camera shake
      this.playSfx('crit_impact', 0.88, 1.0);
      this.triggerHaptic('bomb');
      this.flashScreen(0xffffff, 0.52, 45);
      this.spawnRing(cx, cy, tint, 1.7);
      const label = Math.random() < 0.5 ? '暴击！' : '狠狠驳回！';
      this.spawnBigBanner(label, '#fde047', '#991b1b', 26);
      this.animateBossFlinchHeavy();
      if (this.stageCfg.isBoss) {
        this.triggerBossBrokenStance();
      } else {
        this.triggerBigClearBanter();
      }
    } else if (tier === 2) {
      // Tier 2 (5-7 Nice Clear): board ripple + 2 medium shots + big_hit + popup + boss frowns & sways
      this.triggerHaptic('combo5plus');
      this.spawnRing(cx, cy, tint, 1.35);
      const label = Math.random() < 0.5 ? '漂亮！' : '驳回！';
      this.spawnComicPopup(cx, cy - 12, label, '#fef08a');
      this.animateBossFrownSway();
    } else {
      // Tier 1 (2-4 Small Clear): 1 small shot + impact_white crisp hit, NO extra popup text
      if (this.combo >= 3) this.triggerHaptic('combo34');
      else this.triggerHaptic('small');
    }

    const shotCount = tier === 4 ? 4 : tier === 3 ? 3 : tier === 2 ? 2 : 1;
    this.launchWorkerVolley(
      cx,
      cy,
      color,
      isFever ? 0xfbbf24 : tint,
      shotCount,
      tier,
      len + (isFever ? 2 : 0),
      isHeavy
    );

    this.advanceProgress(len);
    this.collapseAndRefill();
  }

  private executeResignClear(originR: number, originC: number): void {
    this.bumpCombo();
    const origin = this.grid[originR][originC];
    if (!origin) return;

    const counts: Record<TileColor, BoardTile[]> = {
      coffee: [],
      fish: [],
      leave: [],
      redbull: [],
    };
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const t = this.grid[r][c];
        if (t && !(r === originR && c === originC)) {
          counts[t.color].push(t);
        }
      }
    }
    const bestColor = ALL_COLORS.reduce((a, b) => (counts[b].length > counts[a].length ? b : a));
    const targets = [origin, ...counts[bestColor]];
    const originPos = this.cellCenter(originR, originC);

    this.playSfx('resign', 0.92, 1.0);
    this.triggerHaptic('ultimate');

    this.spawnRing(originPos.x, originPos.y, 0xc084fc, 2.2);
    this.confettiEmitter.explode(36, originPos.x, originPos.y);
    this.spawnComicPopup(this.viewW / 2, originPos.y - 16, '离职信！全员清场！', '#e9d5ff');
    this.playResignCutscene();
    if (this.stageCfg.isBoss) {
      this.triggerBossBrokenStance();
    }

    const boltG = this.add.graphics().setDepth(44).setBlendMode(Phaser.BlendModes.ADD);
    boltG.lineStyle(2.8, 0xe879f9, 0.95);
    for (const t of targets) {
      const p = this.cellCenter(t.row, t.col);
      const midX = (originPos.x + p.x) / 2 + Phaser.Math.Between(-16, 16);
      const midY = (originPos.y + p.y) / 2 + Phaser.Math.Between(-16, 16);
      boltG.beginPath();
      boltG.moveTo(originPos.x, originPos.y);
      boltG.lineTo(midX, midY);
      boltG.lineTo(p.x, p.y);
      boltG.strokePath();

      this.grid[t.row][t.col] = null;
      this.popTileVisual(t, 0xc084fc);
    }
    this.tweens.add({
      targets: boltG,
      alpha: 0,
      duration: 280,
      onComplete: () => boltG.destroy(),
    });

    this.launchWorkerVolley(originPos.x, originPos.y, bestColor, 0xc084fc, 4, 4, targets.length, true, true);
    this.advanceProgress(targets.length + 4);
    this.collapseAndRefill();
  }

  private executeBlastClear(
    initialTiles: BoardTile[],
    originR: number,
    originC: number,
    kind: 'laser' | 'bomb' | 'undo',
    comicLabel: string
  ): void {
    this.bumpCombo();

    const finalSet = new Set<BoardTile>(initialTiles);
    const queue = [...initialTiles];
    const chainEvents: Array<{ type: 'laser' | 'bomb'; row: number; col: number }> = [];

    while (queue.length > 0) {
      const t = queue.shift()!;
      if (t.row === originR && t.col === originC) continue;
      if (t.special === 'laser') {
        chainEvents.push({ type: 'laser', row: t.row, col: t.col });
        for (const rt of this.collectRowTiles(t.row)) {
          if (!finalSet.has(rt)) {
            finalSet.add(rt);
            queue.push(rt);
          }
        }
      } else if (t.special === 'bomb') {
        chainEvents.push({ type: 'bomb', row: t.row, col: t.col });
        for (const bt of this.collectAreaTiles(t.row, t.col, 1)) {
          if (!finalSet.has(bt)) {
            finalSet.add(bt);
            queue.push(bt);
          }
        }
      }
    }

    const tiles = Array.from(finalSet);
    const originPos = this.cellCenter(originR, originC);

    if (kind === 'laser') {
      this.playSfx('laser', 0.9, 1.0);
      this.triggerHaptic('laser');
      this.spawnLaserBeam(originR);
      this.spawnRing(originPos.x, originPos.y, 0x38bdf8, 1.75);
      this.playLaserCutscene();
    } else if (kind === 'undo') {
      this.triggerHaptic('bomb');
      this.spawnRing(originPos.x, originPos.y, 0x38bdf8, 1.6);
      this.confettiEmitter.explode(18, originPos.x, originPos.y);
      this.playUndoCutscene();
    } else {
      // Bomb SFX plays once on the actual upper-stage nuke impact frame in playBombCutscene!
      this.triggerHaptic('bomb');
      this.spawnExplosionBurst(originPos.x, originPos.y, 1.15);
      this.confettiEmitter.explode(24, originPos.x, originPos.y);
      this.playBombCutscene();
    }

    if (this.stageCfg.isBoss) {
      this.triggerBossBrokenStance();
    }

    // Staggered multi-bomb / multi-laser chain detonations (110ms apart, max 3 chain sounds to stay clean!)
    if (chainEvents.length > 0) {
      const totalChain = chainEvents.length + 1;
      if (totalChain >= 2) {
        this.spawnBigBanner(`连锁爆破 ×${totalChain}！`, '#fef08a', '#991b1b', 28);
        this.playVoice('voice_worker_chain', true, true);
      }
      chainEvents.forEach((ev, idx) => {
        const step = idx + 1;
        const rate = Math.min(1.24, 1.0 + step * 0.08);
        const allowSfx = step <= 3;
        this.time.delayedCall(step * 110, () => {
          if (this.isEnded || this.onHome) return;
          if (ev.type === 'laser') {
            if (allowSfx) this.playSfx('laser', 0.85, rate);
            this.spawnLaserBeam(ev.row);
          } else {
            const bp = this.cellCenter(ev.row, ev.col);
            if (allowSfx) this.playSfx('blast', 0.85, rate);
            this.triggerPunchShake(Math.min(4.2, 2.8 + step * 0.45), 110);
            this.spawnExplosionBurst(bp.x, bp.y, 1.05 + step * 0.08);
            this.confettiEmitter.explode(16, bp.x, bp.y);
          }
        });
      });
    }

    this.spawnComicPopup(
      Phaser.Math.Clamp(originPos.x, 86, this.viewW - 86),
      originPos.y - 14,
      comicLabel,
      kind === 'laser' ? '#7dd3fc' : '#fde047'
    );

    for (const t of tiles) {
      if (t.lockType === 'ice') {
        const p = this.cellCenter(t.row, t.col);
        this.spawnIceBreakBurst(p.x, p.y);
      }
      this.grid[t.row][t.col] = null;
      this.popTileVisual(t, kind === 'laser' ? 0x38bdf8 : TILE_TINTS[t.color]);
    }

    const volleyColor = tiles[0]?.color ?? 'coffee';
    this.launchWorkerVolley(
      originPos.x,
      originPos.y,
      volleyColor,
      kind === 'laser' ? 0x38bdf8 : 0xfbbf24,
      3,
      3,
      tiles.length,
      true,
      true
    );
    this.advanceProgress(tiles.length + 2);
    this.collapseAndRefill();
  }

  private popTileVisual(tile: BoardTile, tint: number): void {
    const { x, y } = tile.container;
    this.starEmitter.setParticleTint(tint);
    this.starEmitter.explode(4, x, y);
    this.sparkEmitter.setParticleTint(tint);
    this.sparkEmitter.explode(5, x, y);

    const flash = this.add
      .image(x, y, 'pt_glow')
      .setScale(0.24)
      .setTint(tint)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(41);
    this.tweens.add({
      targets: flash,
      scale: 0.62,
      alpha: 0,
      duration: 200,
      ease: 'Quad.easeOut',
      onComplete: () => flash.destroy(),
    });

    this.tweens.add({
      targets: tile.container,
      scale: 1.25,
      alpha: 0,
      duration: 120,
      ease: 'Quad.easeOut',
      onComplete: () => tile.container.destroy(),
    });
  }

  private spawnLaserBeam(row: number): void {
    const y = this.boardY + row * this.cellSize + this.cellSize / 2;
    // 3-layer high-energy core laser sweeping the entire row
    const beamG = this.add.graphics().setDepth(45).setBlendMode(Phaser.BlendModes.ADD);
    beamG.fillStyle(0x0284c7, 0.42);
    beamG.fillRect(0, y - this.cellSize * 0.62, this.viewW, this.cellSize * 1.24);
    beamG.fillStyle(0x38bdf8, 0.78);
    beamG.fillRect(0, y - this.cellSize * 0.32, this.viewW, this.cellSize * 0.64);
    beamG.fillStyle(0xffffff, 0.98);
    beamG.fillRect(0, y - this.cellSize * 0.12, this.viewW, this.cellSize * 0.24);

    this.tweens.add({
      targets: beamG,
      alpha: 0,
      duration: 280,
      ease: 'Cubic.easeOut',
      onComplete: () => beamG.destroy(),
    });

    this.playVfxAnim('vfx_electric_ring_6x5', this.viewW / 2, y, {
      displayW: this.viewW * 0.95,
      displayH: this.cellSize * 2.2,
      tint: 0x7dd3fc,
      depth: 45.5,
    });

    for (let c = 0; c < COLS; c++) {
      const p = this.cellCenter(row, c);
      this.sparkEmitter.setParticleTint(0x7dd3fc);
      this.sparkEmitter.explode(4, p.x, p.y);
    }
  }

  private spawnBigBanner(text: string, color: string, stroke: string, fontSize = 28): void {
    const banner = this.add
      .text(this.viewW / 2, this.viewH * 0.43, text, {
        fontSize: `${fontSize}px`,
        fontStyle: 'bold',
        color,
        stroke,
        strokeThickness: 8,
        fontFamily: '-apple-system, PingFang SC, Microsoft YaHei, sans-serif',
        resolution: this.dpr,
      })
      .setOrigin(0.5)
      .setScale(0.3)
      .setAngle(Phaser.Math.Between(-5, 5))
      .setDepth(49.3);
    this.tweens.add({
      targets: banner,
      scale: 1.12,
      y: banner.y - 16,
      duration: 170,
      ease: 'Back.easeOut',
      onComplete: () => {
        this.tweens.add({
          targets: banner,
          y: banner.y - 26,
          scale: 0.95,
          alpha: 0,
          duration: 360,
          delay: 280,
          ease: 'Quad.easeIn',
          onComplete: () => banner.destroy(),
        });
      },
    });
  }

  private animateBossFrownSway(): void {
    if (!this.boss?.active || this.isEnded) return;
    this.resetBossTransform();
    this.tweens.add({
      targets: this.boss,
      x: Math.max(24, this.bossBaseX - 6),
      angle: -8,
      duration: 95,
      yoyo: true,
      ease: 'Sine.easeOut',
      onComplete: () => {
        if (this.boss?.active) {
          this.boss.setPosition(this.bossBaseX, this.bossBaseY);
          this.boss.setAngle(0);
        }
      },
    });
  }

  private animateBossFlinchHeavy(): void {
    if (!this.boss?.active || this.isEnded) return;
    this.resetBossTransform();
    this.boss.setTint(0xfca5a5);
    this.sweatEmitter.explode(4, this.bossBaseX, this.bossBaseY - this.boss.displayHeight * 0.8);
    this.tweens.add({
      targets: this.boss,
      x: Math.max(24, this.bossBaseX - 12),
      angle: -16,
      duration: 120,
      yoyo: true,
      ease: 'Back.easeOut',
      onComplete: () => {
        if (this.boss?.active) {
          this.boss.clearTint();
          this.boss.setPosition(this.bossBaseX, this.bossBaseY);
          this.boss.setAngle(0);
        }
      },
    });
  }

  private animateBossBlownDizzy(): void {
    if (!this.boss?.active || this.isEnded) return;
    this.resetBossTransform();
    this.boss.setTintFill(0xffffff);
    this.time.delayedCall(90, () => {
      if (this.boss?.active) this.boss.clearTint();
    });
    this.tweens.add({
      targets: this.boss,
      x: Math.max(24, this.bossBaseX - 16),
      y: this.bossBaseY - 28,
      angle: -360,
      duration: 340,
      ease: 'Cubic.easeOut',
      onComplete: () => {
        if (!this.boss?.active) return;
        this.tweens.add({
          targets: this.boss,
          x: this.bossBaseX,
          y: this.bossBaseY,
          angle: 0,
          duration: 200,
          ease: 'Bounce.easeOut',
          onComplete: () => {
            if (this.boss?.active) {
              this.boss.setPosition(this.bossBaseX, this.bossBaseY);
              this.boss.setAngle(0);
            }
          },
        });
      },
    });
    for (let i = 0; i < 3; i++) {
      const star = this.add
        .image(this.bossBaseX, this.bossBaseY - this.boss.displayHeight - 6, 'pt_star')
        .setScale(0.28)
        .setTint(0xfef08a)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(35);
      const startAng = (i * Math.PI * 2) / 3;
      const st = { t: 0 };
      this.tweens.add({
        targets: st,
        t: 1,
        duration: 1100,
        onUpdate: () => {
          const a = startAng + st.t * Math.PI * 4;
          star.setPosition(
            this.bossBaseX + Math.cos(a) * 22,
            this.bossBaseY - this.boss.displayHeight + Math.sin(a) * 7
          );
        },
        onComplete: () => star.destroy(),
      });
    }
  }

  private spawnComicPopup(x: number, y: number, text: string, color: string): void {
    const popup = this.add
      .text(Phaser.Math.Clamp(x, 84, this.viewW - 84), y, text, {
        fontSize: '20px',
        fontStyle: 'bold',
        color,
        stroke: '#1e1b4b',
        strokeThickness: 6,
        fontFamily: '-apple-system, PingFang SC, Microsoft YaHei, sans-serif',
        resolution: this.dpr,
      })
      .setOrigin(0.5)
      .setAngle(Phaser.Math.Between(-7, 7))
      .setScale(0.35)
      .setDepth(48);

    this.tweens.add({
      targets: popup,
      scale: 1.08,
      y: y - 24,
      duration: 180,
      ease: 'Back.easeOut',
      onComplete: () => {
        this.tweens.add({
          targets: popup,
          y: y - 48,
          alpha: 0,
          scale: 0.95,
          duration: 360,
          delay: 160,
          ease: 'Quad.easeIn',
          onComplete: () => popup.destroy(),
        });
      },
    });
  }

  private triggerPunchShake(px: number, durationMs = 115): void {
    if (!this.settings.screenShakeEnabled || !this.cameras?.main) return;
    // Clamp strictly to 2..4.5 CSS logical pixels (independent of 3x Retina DPR zoom!)
    const amp = Phaser.Math.Clamp(px, 2, 4.5);
    if (this.punchShakeTween) {
      this.punchShakeTween.stop();
      this.punchShakeTween = undefined;
    }
    const cam = this.cameras.main;
    this.punchShakeState.y = 0;
    cam.setScroll(this.baseCamScrollX, this.baseCamScrollY);

    const d1 = Math.round(durationMs * 0.32);
    const d2 = Math.round(durationMs * 0.38);
    const d3 = Math.max(24, durationMs - d1 - d2);

    this.punchShakeTween = this.tweens.add({
      targets: this.punchShakeState,
      y: amp,
      duration: d1,
      ease: 'Quad.easeOut',
      onUpdate: () => {
        cam.setScroll(this.baseCamScrollX, this.baseCamScrollY - this.punchShakeState.y);
      },
      onComplete: () => {
        this.punchShakeTween = this.tweens.add({
          targets: this.punchShakeState,
          y: -amp * 0.35,
          duration: d2,
          ease: 'Sine.easeInOut',
          onUpdate: () => {
            cam.setScroll(this.baseCamScrollX, this.baseCamScrollY - this.punchShakeState.y);
          },
          onComplete: () => {
            this.punchShakeTween = this.tweens.add({
              targets: this.punchShakeState,
              y: 0,
              duration: d3,
              ease: 'Quad.easeOut',
              onUpdate: () => {
                cam.setScroll(this.baseCamScrollX, this.baseCamScrollY - this.punchShakeState.y);
              },
              onComplete: () => {
                this.punchShakeState.y = 0;
                cam.setScroll(this.baseCamScrollX, this.baseCamScrollY);
                this.punchShakeTween = undefined;
              },
            });
          },
        });
      },
    });
  }

  private triggerHitstop(ms: number): void {
    if (this.hitstopActive) return;
    this.hitstopActive = true;
    this.matter.world.pause();
    window.setTimeout(() => {
      if (this.scene && this.scene.isActive() && !this.isEffectivelyPaused() && this.isStarted) {
        this.matter.world.resume();
      }
      this.hitstopActive = false;
    }, ms);
  }

  private triggerHaptic(tier: HapticTier): void {
    // 6-tier vibration curves (Android) + iOS Hitstop; lower 9x9 board stays rock-solid (no recoil!)
    switch (tier) {
      case 'small':
        break;
      case 'combo34':
        this.vibrate(15);
        break;
      case 'combo5plus':
        this.vibrate([18, 25, 28]);
        this.triggerHitstop(16);
        break;
      case 'laser':
        this.vibrate([15, 20, 15, 20, 35]);
        this.triggerHitstop(20);
        break;
      case 'bomb':
        this.vibrate([35, 30, 55]);
        this.triggerHitstop(28);
        break;
      case 'ultimate':
        this.vibrate([45, 25, 30, 25, 70]);
        this.triggerHitstop(38);
        break;
    }
  }

  private launchWorkerVolley(
    startX: number,
    startY: number,
    color: TileColor,
    tint: number,
    count: number,
    tier: ClearTier,
    power: number,
    isHeavy: boolean,
    suppressHitSfx = false
  ): void {
    // Ordinary clears omit whoosh to keep rapid tapping crisp & quiet (pop + light hit only)

    // Step 1: Fast color energy feed from board clear center into worker (90ms)
    const feedOrb = this.add
      .image(startX, startY, 'pt_flare')
      .setScale(tier >= 3 ? 0.42 : 0.3)
      .setTint(tint)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(46);
    const feedTrail = this.add
      .particles(0, 0, 'pt_spark', {
        speed: { min: 6, max: 24 },
        scale: { start: 0.24, end: 0 },
        alpha: { start: 0.9, end: 0 },
        lifespan: 120,
        frequency: 12,
        tint,
        blendMode: 'ADD',
        follow: feedOrb,
      })
      .setDepth(45.5);

    const feedState = { t: 0 };
    this.tweens.add({
      targets: feedState,
      t: 1,
      duration: 90,
      ease: 'Quad.easeIn',
      onUpdate: () => {
        const wx = this.workerSprite?.active ? this.workerSprite.x : this.viewW * 0.44;
        const wy = this.workerSprite?.active ? this.workerSprite.y - 8 : this.floorY - 28;
        feedOrb.setPosition(
          Phaser.Math.Linear(startX, wx, feedState.t),
          Phaser.Math.Linear(startY, wy, feedState.t)
        );
      },
      onComplete: () => {
        feedOrb.destroy();
        feedTrail.stop();
        this.time.delayedCall(130, () => feedTrail.destroy());
        if (this.isEnded) return;

        // Step 2: Worker leans forward & slings color-matched solid projectiles!
        this.playWorkerThrowPose(tier, tint);

        const projTex = TILE_TEXTURES[color];
        const projSize = tier === 4 ? 42 : tier === 3 ? 34 : tier === 2 ? 27 : 22;

        for (let i = 0; i < count; i++) {
          this.time.delayedCall(i * 34, () => {
            if (this.isEnded) return;
            const originX = (this.workerSprite?.active ? this.workerSprite.x : this.viewW * 0.44) + 12;
            const originY = (this.workerSprite?.active ? this.workerSprite.y : this.floorY - 28) - 10;

            let target = this.pickDemandTarget(isHeavy);
            const forceBossFace = !target || ((tier >= 2 || this.stageCfg.isBoss) && i === count - 1);

            const proj = this.add.image(originX, originY, projTex).setDepth(46.5);
            const baseScale = Math.min(projSize / Math.max(1, proj.width), projSize / Math.max(1, proj.height));
            proj.setScale(baseScale);

            const trail = this.add
              .particles(0, 0, 'pt_spark', {
                speed: { min: 10, max: 36 },
                scale: { start: tier >= 3 ? 0.3 : 0.22, end: 0 },
                alpha: { start: 0.95, end: 0 },
                lifespan: 150,
                frequency: 12,
                tint,
                blendMode: 'ADD',
                follow: proj,
              })
              .setDepth(45.5);

            const arcOffsetX = Phaser.Math.Between(-36, 36) * (i % 2 === 0 ? 1 : -1);
            const arcLiftY = Phaser.Math.Between(24, 58);
            const st = { t: 0 };
            const flyMs = Math.min(220, 155 + i * 18);

            this.tweens.add({
              targets: st,
              t: 1,
              duration: flyMs,
              ease: 'Quad.easeInOut',
              onUpdate: () => {
                // Live homing every frame: NEVER hit empty air!
                if (!forceBossFace) {
                  if (!target || target.dying || !target.sprite.active) {
                    target = this.pickDemandTarget(isHeavy);
                  }
                }
                const hitBossNow = forceBossFace || !target;
                const destX = hitBossNow ? this.bossBaseX : target!.sprite.x;
                const destY = hitBossNow
                  ? this.bossBaseY - this.boss.displayHeight * 0.52
                  : target!.sprite.y;
                const ctrlX = Phaser.Math.Clamp((originX + destX) / 2 + arcOffsetX, 20, this.viewW - 20);
                const ctrlY = Math.min(originY, destY) - arcLiftY;

                const u = 1 - st.t;
                const px = u * u * originX + 2 * u * st.t * ctrlX + st.t * st.t * destX;
                const py = u * u * originY + 2 * u * st.t * ctrlY + st.t * st.t * destY;
                proj.setPosition(px, py);
                proj.angle += tier >= 3 ? 24 : 18;
              },
              onComplete: () => {
                const finalX = proj.x;
                const finalY = proj.y;
                proj.destroy();
                trail.stop();
                this.time.delayedCall(160, () => trail.destroy());
                if (this.isEnded) return;

                if (forceBossFace || !target || target.dying || !target.sprite.active) {
                  const fallbackTarget = !forceBossFace ? this.pickDemandTarget(isHeavy) : null;
                  if (fallbackTarget) {
                    this.onProjectileImpactDemand(
                      fallbackTarget.sprite.x,
                      fallbackTarget.sprite.y,
                      color,
                      tint,
                      fallbackTarget,
                      tier,
                      power,
                      isHeavy,
                      suppressHitSfx || i > 0
                    );
                  } else {
                    this.hitBossDirect(tier, tint, suppressHitSfx || i > 0);
                  }
                } else {
                  this.onProjectileImpactDemand(
                    finalX,
                    finalY,
                    color,
                    tint,
                    target,
                    tier,
                    power,
                    isHeavy,
                    suppressHitSfx || i > 0
                  );
                }
              },
            });
          });
        }
      },
    });
  }

  private triggerWorkerAttackPose(durationMs = 450): void {
    if (!this.workerSprite?.active || this.isEnded) return;
    this.workerAttackUntil = Math.max(this.workerAttackUntil, this.time.now + durationMs);
    if (this.textures.exists('worker_attack')) {
      this.workerSprite.setTexture('worker_attack');
    }
  }

  private playWorkerThrowPose(tier: ClearTier, tint: number): void {
    if (!this.workerSprite?.active) return;
    if (tier >= 2) {
      this.triggerWorkerAttackPose(450);
    }
    this.tweens.killTweensOf(this.workerSprite);
    this.workerSprite.setScale(this.workerBaseScale * 1.18, this.workerBaseScale * 0.85);
    this.workerSprite.setAngle(tier >= 3 ? 18 : 13);
    this.tweens.add({
      targets: this.workerSprite,
      scaleX: this.workerBaseScale,
      scaleY: this.workerBaseScale,
      angle: 0,
      duration: 165,
      ease: 'Back.easeOut',
    });
    const flash = this.add
      .image(this.workerSprite.x + 12, this.workerSprite.y - 10, 'pt_glow')
      .setScale(tier >= 3 ? 0.45 : 0.28)
      .setTint(tint)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(45);
    this.tweens.add({
      targets: flash,
      scale: 0.75,
      alpha: 0,
      duration: 170,
      onComplete: () => flash.destroy(),
    });
  }

  private hitBossDirect(tier: ClearTier, tint: number, suppressSfx = false, customLabel?: string): void {
    if (this.isEnded || this.koActive || !this.boss?.active) return;
    const bx = this.bossBaseX;
    const by = this.bossBaseY - this.boss.displayHeight * 0.52;
    if (!suppressSfx) {
      this.playSfx('hit', 0.64, Phaser.Math.FloatBetween(0.92, 1.12));
    }

    if (tier >= 4) {
      this.playVfxAnim('vfx_star_explosion_6x5', bx, by, { displaySize: 175, tint: 0xfef08a, depth: 47 });
    } else if (tier >= 2) {
      this.playVfxAnim('vfx_big_hit_6x5', bx, by, { displaySize: 130, tint, depth: 47 });
    } else {
      this.playVfxAnim('vfx_impact_white_6x4', bx, by, { displaySize: 96, tint, depth: 47 });
    }

    this.starEmitter.setParticleTint(tint);
    this.starEmitter.explode(tier >= 3 ? 12 : 7, bx, by);
    this.sparkEmitter.setParticleTint(0xfef08a);
    this.sparkEmitter.explode(tier >= 3 ? 14 : 8, bx, by);

    // Boss flash white + recoil hop (strictly anchored to bossBaseX)
    this.resetBossTransform();
    this.boss.setTintFill(0xffffff);
    this.time.delayedCall(90, () => {
      if (this.boss?.active) this.boss.clearTint();
    });
    this.tweens.add({
      targets: this.boss,
      x: Math.max(24, this.bossBaseX - (tier >= 3 ? 12 : 7)),
      y: this.bossBaseY - (tier >= 3 ? 10 : 5),
      angle: tier >= 3 ? -16 : -9,
      duration: 95,
      yoyo: true,
      ease: 'Back.easeOut',
      onComplete: () => {
        if (this.boss?.active && !this.koActive) {
          this.boss.setPosition(this.bossBaseX, this.bossBaseY);
          this.boss.setAngle(0);
        }
      },
    });

    // Big comic damage / breakdown floating text above boss head
    const dmgVal = tier === 4 ? 46 : tier === 3 ? 32 : tier === 2 ? 18 : 9;
    const isWeakCrit = this.stageCfg.isBoss && this.time.now < this.bossWeakUntil;
    const popupText =
      customLabel ??
      (isWeakCrit || tier >= 4
        ? `破防暴击 -${isWeakCrit ? dmgVal * 2 : dmgVal}!!`
        : tier === 3
          ? Phaser.Math.Between(0, 1) === 0
            ? `被怼哑了! -${dmgVal}`
            : `痛击上司 -${dmgVal}!`
          : `-${dmgVal}`);
    const popupColor = tier >= 3 || isWeakCrit ? '#fde047' : '#fb923c';
    this.spawnComicPopup(bx + 10, this.bossBaseY - this.boss.displayHeight - 8, popupText, popupColor);

    if (this.stageCfg.isBoss) {
      this.advanceProgress(tier >= 3 ? 2 : 1);
    }
    this.queueWorkerSlideRight(14 + tier * 4);
  }

  private pickDemandTarget(isHeavy: boolean): DemandBody | null {
    const alive = this.demands.filter((d) => !d.dying && d.sprite.active);
    if (alive.length === 0) return null;
    // Always prioritize active 5s deadline bombs first!
    const deadline = alive.find((d) => d.kind === 'deadline');
    if (deadline) return deadline;

    if (isHeavy) {
      const mega = alive.find((d) => d.kind === 'mega');
      if (mega) return mega;
      alive.sort((a, b) => a.sprite.x - b.sprite.x);
      return alive[0];
    }
    const nonMega = alive.filter((d) => d.kind !== 'mega');
    if (nonMega.length > 0) {
      nonMega.sort((a, b) => a.sprite.x - b.sprite.x);
      return nonMega[0];
    }
    alive.sort((a, b) => a.sprite.x - b.sprite.x);
    return alive[0];
  }

  private onProjectileImpactDemand(
    x: number,
    y: number,
    attackColor: TileColor,
    tint: number,
    target: DemandBody | null,
    tier: ClearTier,
    power: number,
    isHeavy: boolean,
    suppressSfx = false
  ): void {
    if (this.isEnded) return;

    const victim = target && !target.dying && target.sprite.active ? target : this.pickDemandTarget(isHeavy);
    if (!victim) {
      this.hitBossDirect(tier, tint, suppressSfx);
      return;
    }

    if (victim.kind === 'mega' && !isHeavy) {
      this.playSfx('invalid', 0.62, 1.32);
      this.sparkEmitter.setParticleTint(0xfef08a);
      this.sparkEmitter.explode(10, victim.sprite.x, victim.sprite.y);
      victim.sprite.setTintFill(0xffffff);
      this.time.delayedCall(75, () => {
        if (victim.sprite.active) victim.sprite.clearTint();
      });
      this.spawnComicPopup(victim.sprite.x, victim.sprite.y - 24, '需8连消或炸弹击碎！', '#fda4af');
      this.queueWorkerSlideRight(12);
      return;
    }

    if (!suppressSfx) {
      this.playSfx('hit', 0.48, Phaser.Math.FloatBetween(0.94, 1.1));
    }
    const impactX = victim.sprite.x;
    const impactY = victim.sprite.y;

    // Tier-specific real spritesheet VFX (color-matched saturated tint, no duplicate impact SFX explosion!)
    if (tier === 4) {
      this.playVfxAnim('vfx_star_explosion_6x5', impactX, impactY, { displaySize: 195, tint, depth: 34.2 });
    } else if (tier === 3) {
      this.playVfxAnim('vfx_fire_ring_6x5', impactX, impactY, { displaySize: 165, tint, depth: 33.8 });
      this.playVfxAnim('vfx_big_hit_6x5', impactX, impactY, { displaySize: 138, tint, depth: 34.2 });
    } else if (tier === 2) {
      this.playVfxAnim('vfx_big_hit_6x5', impactX, impactY, { displaySize: 112, tint, depth: 34.2 });
    } else {
      this.playVfxAnim('vfx_impact_white_6x4', impactX, impactY, { displaySize: 82, tint, depth: 34.2 });
    }

    this.starEmitter.setParticleTint(tint);
    this.starEmitter.explode(tier >= 3 ? 12 : 6, impactX, impactY);
    this.sparkEmitter.setParticleTint(tint);
    this.sparkEmitter.explode(tier >= 3 ? 14 : 8, impactX, impactY);
    if (tier >= 2) {
      this.confettiEmitter.explode(tier >= 3 ? 14 : 7, impactX, impactY);
    }

    // 4-tier kill count & splash radius (+ rectify_office buff + fever rampage boost)
    const buffSplashMul = 1 + 0.25 * this.endlessBuffs.rectify_office;
    const isRampage = this.time.now < this.feverRampageUntil;
    const splashRadius = Math.round((tier === 4 ? 150 : tier === 3 ? 102 : tier === 2 ? 64 : 34) * buffSplashMul);
    const maxTargets =
      (tier === 4 ? 12 : tier === 3 ? 7 : tier === 2 ? 4 : 2) +
      this.endlessBuffs.rectify_office +
      (isRampage ? 2 : 0);

    const hitOne = (d: DemandBody): boolean => {
      if (d.kind === 'airdrop') {
        // Stage 1 Iced Americano Airdrop crate!
        this.playSfx('crate_break', 0.85, 1.12);
        this.confettiEmitter.explode(22, d.sprite.x, d.sprite.y);
        this.destroyDemandWithJuice(d);
        if (this.stageCfg.subGoalKind === 'airdrop') {
          this.subGoalProgress++;
        }
        const maxSafeX = Math.round(this.viewW * 0.58);
        this.queueWorkerSlideRight(Math.round((maxSafeX - this.loseX) * 0.15) + 18);
        // Clear a wave of nearby normal files
        const wave = this.demands.filter((o) => !o.dying && o.sprite.active && o.kind === 'normal').slice(0, 5);
        for (const o of wave) this.destroyDemandWithJuice(o);
        this.spawnComicPopup(d.sprite.x, d.sprite.y - 18, '冰美式续命！安全区+15%！', '#fde047');
        this.triggerWorkerAttackPose(450);
        this.hitBossDirect(3, 0xf59e0b, true, '咖啡暴击 -30!');
        this.emitHud();
        this.checkStageGoalComplete();
        return true;
      }
      if (d.kind === 'mega') {
        if (!isHeavy) return false;
        this.playSfx('crate_break', 0.88, 1.0);
        this.triggerHitstop(22);
        this.spawnExplosionBurst(d.sprite.x, d.sprite.y, 1.2);
        this.confettiEmitter.explode(24, d.sprite.x, d.sprite.y);
        this.spawnComicPopup(d.sprite.x, d.sprite.y - 18, '护盾粉碎！', '#fde047');
        this.destroyDemandWithJuice(d);
        // Stage 5 P2: When all shield mega-crates shatter -> 4s Broken Weakness (2x crit damage)!
        if (this.stageCfg.isBoss && this.bossPhase === 2) {
          const remainShields = this.demands.filter((o) => !o.dying && o.sprite.active && o.kind === 'mega').length;
          if (remainShields === 0) {
            this.bossWeakUntil = this.time.now + 4000;
            this.triggerBossBrokenStance();
            this.spawnBigBanner('双盾全破！4秒破防 ×2暴击！', '#fde047', '#581c87', 22);
            this.emitHud();
          }
        }
        return true;
      }
      if (d.kind === 'deadline') {
        const sameColor = Boolean(d.deadlineColor && d.deadlineColor === attackColor);
        if (this.stageCfg.subGoalKind === 'deadline') {
          this.subGoalProgress++;
        }
        if (sameColor) {
          // Stage 4 signature counterattack: same-color instant snipe stuns HR 2s & pushes worker safe!
          this.printerJamUntil = Math.max(this.printerJamUntil, this.time.now + 2000);
          this.playSfx('powerup', 0.82, 1.16);
          this.queueWorkerSlideRight(46);
          this.spawnComicPopup(d.sprite.x, d.sprite.y - 20, '同色秒拆！HR晕眩2秒！', '#fde047');
          this.triggerWorkerAttackPose(450);
          this.hitBossDirect(3, 0xf97316, true, '死线反杀 -36!!');
        } else {
          this.spawnComicPopup(d.sprite.x, d.sprite.y - 18, '拆弹成功！', '#86efac');
        }
        this.destroyDemandWithJuice(d);
        this.emitHud();
        this.checkStageGoalComplete();
        return true;
      }
      if (d.kind === 'pancake' && tier < 2 && !isHeavy && d.hp > 1) {
        d.hp--;
        d.sprite.setTintFill(0xffffff);
        d.badge?.setText('残饼×1');
        this.time.delayedCall(70, () => {
          if (d.sprite.active) d.sprite.setTint(0xfde68a);
        });
        return true;
      }
      this.destroyDemandWithJuice(d);
      return true;
    };

    const blastedSet = new Set<DemandBody>();
    if (hitOne(victim)) {
      blastedSet.add(victim);
    }

    const nearby = this.demands
      .filter((d) => !d.dying && d.sprite.active && !blastedSet.has(d))
      .map((d) => ({
        d,
        dist: Phaser.Math.Distance.Between(impactX, impactY, d.sprite.x, d.sprite.y),
      }))
      .sort((a, b) => a.dist - b.dist);

    for (const item of nearby) {
      if (item.dist <= splashRadius && blastedSet.size < maxTargets) {
        if (item.d.kind === 'mega' && !isHeavy) continue;
        if (hitOne(item.d)) blastedSet.add(item.d);
      } else if (item.dist <= splashRadius + 75 && item.d.sprite.body) {
        // Real Matter.js radial knockback impulse on surviving surrounding demands!
        const angle = Math.atan2(item.d.sprite.y - impactY, item.d.sprite.x - impactX);
        const strength = (tier >= 3 ? 6.5 : 3.8) * (1 - item.dist / (splashRadius + 85));
        item.d.sprite.setVelocity(
          Math.max(1.2, Math.cos(angle) * strength + 1.8),
          Math.min(-1.5, Math.sin(angle) * strength - 2.2)
        );
      }
    }

    const sprintMul = this.stage1SprintTriggered || isRampage ? 1.55 : 1;
    const nudge = Math.min(
      (20 + power * 1.8 + tier * 5) * sprintMul + this.endlessBuffs.paid_poop * 8,
      62
    );
    this.queueWorkerSlideRight(nudge);
  }

  private queueWorkerSlideRight(nudge: number): void {
    const wx = this.workerBody.position.x;
    const maxSafeX = Math.round(this.viewW * 0.58);
    const base = this.workerSlideTargetX !== null ? Math.max(wx, this.workerSlideTargetX) : wx;
    this.workerSlideTargetX = Phaser.Math.Clamp(base + nudge, this.loseX + 10, maxSafeX);
    this.workerSlideEndTime = this.time.now + 320;
  }

  private destroyDemandWithJuice(demand: DemandBody): void {
    demand.dying = true;
    demand.glow?.destroy();
    demand.badge?.destroy();
    const sp = demand.sprite;
    if (!sp.active) return;

    // 50ms flash white + squash-stretch bounce BEFORE shattering out!
    const origSX = sp.scaleX;
    const origSY = sp.scaleY;
    sp.setTintFill(0xffffff);
    sp.setScale(origSX * 1.24, origSY * 0.72);
    sp.setSensor(true);

    this.time.delayedCall(50, () => {
      if (!sp.active) return;
      sp.clearTint();
      sp.setScale(origSX * 0.92, origSY * 1.16);
      sp.setVelocity(Phaser.Math.FloatBetween(-2.2, 4.8), Phaser.Math.FloatBetween(-7.2, -4.4));
      sp.setAngularVelocity(Phaser.Math.FloatBetween(-0.34, 0.34));
      this.tweens.add({
        targets: sp,
        alpha: 0,
        scaleX: origSX * 0.3,
        scaleY: origSY * 0.3,
        duration: 185,
        ease: 'Quad.easeIn',
        onComplete: () => sp.destroy(),
      });
    });
  }

  private collapseAndRefill(): void {
    if (this.isEnded) return;
    const palette = this.getActiveColors();

    for (let c = 0; c < COLS; c++) {
      let writeRow = ROWS - 1;
      for (let r = ROWS - 1; r >= 0; r--) {
        const tile = this.grid[r][c];
        if (tile) {
          if (r !== writeRow) {
            this.grid[writeRow][c] = tile;
            this.grid[r][c] = null;
            tile.row = writeRow;
            const dest = this.cellCenter(writeRow, c);
            const dropRows = writeRow - r;
            this.tweens.killTweensOf(tile.container);
            tile.container.setScale(1);
            this.tweens.add({
              targets: tile.container,
              y: dest.y,
              duration: Math.min(185, 118 + dropRows * 14),
              ease: 'Quad.easeIn',
              onComplete: () => {
                if (!tile.container.active) return;
                this.tweens.add({
                  targets: tile.container,
                  scaleX: 1.05,
                  scaleY: 0.93,
                  duration: 55,
                  yoyo: true,
                  ease: 'Sine.easeOut',
                });
              },
            });
          }
          writeRow--;
        }
      }
    }

    const nonEmptyCols: number[] = [];
    for (let c = 0; c < COLS; c++) {
      let hasAny = false;
      for (let r = 0; r < ROWS; r++) {
        if (this.grid[r][c]) {
          hasAny = true;
          break;
        }
      }
      if (hasAny) nonEmptyCols.push(c);
    }

    if (nonEmptyCols.length < COLS && nonEmptyCols.length > 0) {
      const startCol = Math.floor((COLS - nonEmptyCols.length) / 2);
      const newGrid: (BoardTile | null)[][] = Array.from({ length: ROWS }, () =>
        Array<BoardTile | null>(COLS).fill(null)
      );
      nonEmptyCols.forEach((oldC, idx) => {
        const newC = startCol + idx;
        for (let r = 0; r < ROWS; r++) {
          const tile = this.grid[r][oldC];
          if (tile) {
            tile.col = newC;
            newGrid[r][newC] = tile;
            if (oldC !== newC) {
              const dest = this.cellCenter(r, newC);
              this.tweens.add({
                targets: tile.container,
                x: dest.x,
                duration: 165,
                ease: 'Cubic.easeOut',
              });
            }
          }
        }
      });
      this.grid = newGrid;
    }

    for (let c = 0; c < COLS; c++) {
      let missing = 0;
      for (let r = ROWS - 1; r >= 0; r--) {
        if (!this.grid[r][c]) {
          missing++;
          const color = Phaser.Utils.Array.GetRandom(palette);
          const spawnY = this.boardY - missing * this.cellSize;
          const tile = this.createTile(r, c, color, 'none', spawnY);
          this.grid[r][c] = tile;
          const dest = this.cellCenter(r, c);
          this.tweens.add({
            targets: tile.container,
            y: dest.y,
            duration: Math.min(185, 128 + missing * 12),
            ease: 'Quad.easeIn',
            onComplete: () => {
              if (!tile.container.active) return;
              this.tweens.add({
                targets: tile.container,
                scaleX: 1.05,
                scaleY: 0.93,
                duration: 55,
                yoyo: true,
                ease: 'Sine.easeOut',
              });
            },
          });
        }
      }
    }

    if (!this.hasValidMoves()) {
      this.callbacks?.onToast('无路可走，自动换工位！');
      this.spawnComicPopup(
        this.viewW / 2,
        this.boardY + (ROWS * this.cellSize) / 2,
        '无路可走，自动换工位！',
        '#7dd3fc'
      );
      this.shuffleBoard(false);
    }
    this.refreshBigGroupHighlight();
  }

  private hasValidMoves(): boolean {
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const t = this.grid[r][c];
        if (!t || t.lockType !== 'none') continue;
        if (t.special !== 'none') return true;
        if (c + 1 < COLS) {
          const right = this.grid[r][c + 1];
          if (right && right.special === 'none' && right.lockType === 'none' && right.color === t.color) {
            return true;
          }
        }
        if (r + 1 < ROWS) {
          const down = this.grid[r + 1][c];
          if (down && down.special === 'none' && down.lockType === 'none' && down.color === t.color) {
            return true;
          }
        }
      }
    }
    return false;
  }

  private shuffleBoard(instant: boolean): void {
    this.clearIdleHint();
    const tiles: BoardTile[] = [];
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const t = this.grid[r][c];
        if (t) tiles.push(t);
      }
    }
    Phaser.Utils.Array.Shuffle(tiles);

    // Guarantee at least one adjacent unlocked matching pair
    const unlocked = tiles.filter((t) => t.special === 'none' && t.lockType === 'none');
    if (unlocked.length >= 2) {
      const i0 = tiles.indexOf(unlocked[0]);
      const i1 = tiles.indexOf(unlocked[1]);
      if (i0 !== 0) [tiles[0], tiles[i0]] = [tiles[i0], tiles[0]];
      if (i1 !== 1) [tiles[1], tiles[i1]] = [tiles[i1], tiles[1]];
      tiles[1].color = tiles[0].color;
      tiles[1].bg.setTexture(`tile_bg_${tiles[1].color}`);
      tiles[1].icon.setTexture(TILE_TEXTURES[tiles[1].color]);
      this.resizeTileVisual(tiles[1]);
    }

    const cx = this.boardX + (COLS * this.cellSize) / 2;
    const cy = this.boardY + (ROWS * this.cellSize) / 2;
    let idx = 0;
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const t = tiles[idx++];
        this.grid[r][c] = t;
        t.row = r;
        t.col = c;
        const dest = this.cellCenter(r, c);
        if (instant) {
          t.container.setPosition(dest.x, dest.y);
        } else {
          this.tweens.killTweensOf(t.container);
          this.tweens.add({
            targets: t.container,
            x: cx,
            y: cy,
            angle: 180,
            scale: 0.72,
            duration: 160,
            ease: 'Quad.easeIn',
            onComplete: () => {
              this.tweens.add({
                targets: t.container,
                x: dest.x,
                y: dest.y,
                angle: 0,
                scale: 1,
                duration: 210,
                ease: 'Back.easeOut',
              });
            },
          });
        }
      }
    }

    if (!instant) {
      this.playSfx('shuffle', 0.72, 1.0);
    }
    this.refreshBigGroupHighlight();
  }

  private isBossShieldActive(): boolean {
    if (!this.stageCfg.isBoss || this.bossPhase !== 2) return false;
    return this.demands.some((d) => !d.dying && d.sprite.active && d.kind === 'mega');
  }

  private advanceProgress(amount: number): void {
    if (this.stageCfg.mode === 'endless') {
      const prev = this.cleared;
      this.cleared += amount;
      if (prev < 60 && this.cleared >= 60) {
        this.callbacks?.onToast('难度升级！续命红牛加入棋盘！');
      }
      if (this.cleared > this.bestEndless) {
        this.bestEndless = this.cleared;
        this.endlessNewRecordReached = true;
        this.callbacks?.onEndlessRecordUpdate?.(this.bestEndless);
      }
      // Endless Cycle every 240 cleared: Mon..Fri boss rotation + random prop + Buff 3-Choose-1!
      const nextTier = Math.floor(this.cleared / 240);
      if (nextTier > this.endlessTier) {
        this.endlessTier = nextTier;
        this.triggerEndlessTierEscalation(nextTier);
      }
      this.emitHud();
      return;
    }

    // Stage 5 BOSS: 650 HP with strict phase-lock gates at 65% (227) & 30% (455) + Shield 70% DR + Weak 2x Crit!
    if (this.stageCfg.isBoss) {
      let dmg = amount;
      if (this.isBossShieldActive()) {
        dmg = Math.max(1, Math.round(amount * 0.3));
      } else if (this.time.now < this.bossWeakUntil) {
        dmg = Math.round(amount * 2);
      }
      const p2Gate = Math.round(this.stageCfg.target * 0.35); // 65% HP left -> 228 dmg dealt
      const p3Gate = Math.round(this.stageCfg.target * 0.7); // 30% HP left -> 455 dmg dealt
      let next = Math.min(this.stageCfg.target, this.cleared + dmg);
      if (this.bossPhase === 1 && next >= p2Gate) {
        this.cleared = p2Gate;
        this.enterBossPhase2();
      } else if (this.bossPhase === 2 && next >= p3Gate) {
        this.cleared = p3Gate;
        this.enterBossPhase3();
      } else {
        this.cleared = next;
      }
      this.emitHud();
      this.checkStageGoalComplete();
      return;
    }

    // Stages 1..4 dual-goal check
    this.cleared = Math.min(this.stageCfg.target, this.cleared + amount);
    this.emitHud();
    this.checkStageGoalComplete();
  }

  private checkNearFinishBanner(): void {
    if (this.nearFinishBannerShown || this.isEnded || this.koActive || this.stageCfg.mode === 'endless') return;
    if (this.stageCfg.isBoss) {
      const remHp = Math.max(0, this.stageCfg.target - this.cleared);
      if (remHp > 0 && remHp <= Math.ceil(this.stageCfg.target * 0.15)) {
        this.nearFinishBannerShown = true;
        this.playSfx('boost', 0.78, 1.12);
        this.spawnBigBanner(`准备终结！甲方仅剩最后 ${remHp} HP！`, '#fef08a', '#7f1d1d', 18);
      }
      return;
    }
    const subRemain = Math.max(0, this.stageCfg.subGoalTarget - this.subGoalProgress);
    const mainRemain = Math.max(0, this.stageCfg.target - this.cleared);
    if (mainRemain === 0 && subRemain === 0) return;
    const nearMain = this.cleared >= this.stageCfg.target * 0.85;
    const nearSub = this.stageCfg.subGoalTarget > 0 && subRemain > 0 && subRemain <= 2 && this.cleared >= this.stageCfg.target * 0.65;
    if (nearMain || nearSub) {
      this.nearFinishBannerShown = true;
      this.playSfx('boost', 0.76, 1.1);
      const msg =
        subRemain > 0
          ? `准备终结！还差最后 ${subRemain} 个目标！`
          : `准备终结！还差最后 ${mainRemain} 份需求！`;
      this.spawnBigBanner(msg, '#fef08a', '#92400e', 18);
    }
  }

  private checkStageGoalComplete(): boolean {
    if (this.isEnded || this.koActive || this.stageCfg.mode === 'endless') return false;

    if (this.stageCfg.isBoss) {
      if (this.cleared >= this.stageCfg.target) {
        this.startKoFinisher();
        return true;
      }
      this.checkNearFinishBanner();
      return false;
    }

    if (
      this.stageCfg.id === 1 &&
      !this.stage1SprintTriggered &&
      this.cleared >= this.stageCfg.target * 0.75 &&
      this.subGoalProgress >= this.stageCfg.subGoalTarget
    ) {
      this.stage1SprintTriggered = true;
      this.playSfx('boost', 0.85, 1.08);
      this.spawnBigBanner('18:00 下班冲刺！双倍推力！', '#fef08a', '#92400e', 24);
    }

    const subDone =
      this.stageCfg.subGoalTarget <= 0 || this.subGoalProgress >= this.stageCfg.subGoalTarget;
    if (this.cleared >= this.stageCfg.target && subDone) {
      this.startKoFinisher();
      return true;
    }
    this.checkNearFinishBanner();
    return false;
  }

  private updateBossBreakdownState(time: number): void {
    if (this.isEnded || this.koActive || this.stageCfg.mode === 'endless' || !this.boss?.active) return;
    const shouldBeBroken = this.stageCfg.isBoss
      ? (this.stageCfg.target - this.cleared) / Math.max(1, this.stageCfg.target) <= 0.5
      : this.cleared / Math.max(1, this.stageCfg.target) >= 0.7;

    if (shouldBeBroken && !this.bossDamageBrokenState) {
      this.bossDamageBrokenState = true;
      this.boss.setTexture(this.getBossBrokenKey());
      this.boss.setTintFill(0xffffff);
      this.time.delayedCall(90, () => {
        if (this.boss?.active) this.boss.clearTint();
      });
      const panicMsg =
        this.stageCfg.bossSprite === 'boss_pm'
          ? 'PM心态崩了！'
          : this.stageCfg.bossSprite === 'boss_hr'
            ? 'HR大饼碎了一地！'
            : this.stageCfg.bossSprite === 'boss_client'
              ? '甲方爸爸彻底破防！'
              : '老板冷汗直流！';
      this.spawnComicPopup(this.bossBaseX + 8, this.bossBaseY - this.boss.displayHeight - 8, panicMsg, '#fde047');
    }

    if (this.bossDamageBrokenState && time - this.lastBossSweatTime > 650 && time >= this.freezeEndTime) {
      this.lastBossSweatTime = time;
      const hx = this.boss.x + Phaser.Math.Between(-14, 14);
      const hy = this.boss.y - this.boss.displayHeight * 0.85;
      this.sweatEmitter.explode(1, hx, hy);
      const puff = this.add
        .image(hx, hy - 4, 'pt_smoke')
        .setScale(0.18)
        .setTint(0x475569)
        .setAlpha(0.62)
        .setDepth(35);
      this.tweens.add({
        targets: puff,
        y: hy - 26,
        scale: 0.42,
        alpha: 0,
        duration: 560,
        ease: 'Quad.easeOut',
        onComplete: () => puff.destroy(),
      });
    }
  }

  private triggerEndlessTierEscalation(tier: number): void {
    const rot = ENDLESS_BOSS_ROTATION[tier % ENDLESS_BOSS_ROTATION.length];
    if (this.boss?.active) {
      this.boss.setTexture(rot.sprite);
      this.resetBossTransform();
    }
    this.applyAtmosphereOverlay(rot.atmosphere);
    this.startBgm();
    this.playVfxAnim('vfx_fire_ring_6x5', this.bossBaseX, this.bossBaseY - this.boss.displayHeight * 0.5, {
      displaySize: 165,
      tint: 0xf97316,
      depth: 34,
    });
    this.playSfx('alarm', 0.52, 1.25);
    this.playVoice(rot.voice, false);
    this.spawnBigBanner(`${rot.day} · ${rot.title}登场！`, '#fde047', '#7f1d1d', 20);
    this.spawnSpeechBubble(
      this.bossBaseX,
      this.bossBaseY - this.boss.displayHeight - 10,
      rot.quote,
      'angry',
      'boss'
    );

    // Random +1 prop grant on every endless cycle!
    const roll = Phaser.Math.Between(0, 2);
    let propName = '一键撤回 +1';
    if (roll === 0) {
      this.bombCount++;
      propName = '一键撤回 +1';
    } else if (roll === 1) {
      this.shuffleCount++;
      propName = '换个工位 +1';
    } else {
      this.freezeCount++;
      propName = '请假半天 +1';
    }
    this.emitHud();

    // Pause game & open glass Buff 3-Choose-1 modal
    const choices = Phaser.Utils.Array.Shuffle([...ENDLESS_BUFF_POOL]).slice(0, 3);
    if (this.callbacks?.onEndlessBuffPrompt) {
      this.buffModalPaused = true;
      this.pauseStartMs = this.time.now;
      this.matter.world.pause();
      this.callbacks.onEndlessBuffPrompt(`${rot.day}周目 · ${rot.title}`, propName, choices);
    }
  }

  public applyEndlessBuff(id: EndlessBuffId): void {
    this.endlessBuffs[id] = (this.endlessBuffs[id] || 0) + 1;
    if (id === 'anti_roll_rebound') {
      this.deskSlamUsed = false;
    }
    if (this.buffModalPaused) {
      this.buffModalPaused = false;
      if (!this.isPaused && !this.settingsPaused) {
        this.pausedAccumMs += this.time.now - this.pauseStartMs;
        this.lastInputMs = this.time.now;
        this.matter.world.resume();
      }
    }
    const meta = ENDLESS_BUFF_POOL.find((b) => b.id === id);
    if (meta) {
      this.callbacks?.onToast(`已获得 Buff：${meta.name}！`);
    }
    this.emitHud();
  }

  private getElapsedSec(): number {
    return Math.max(1, Math.round((this.time.now - this.startTime - this.pausedAccumMs) / 1000));
  }

  private startKoFinisher(): void {
    if (this.koActive || this.isEnded) return;
    this.koActive = true;
    this.koTaps = 0;
    this.koFinishing = false;
    this.koEndTime = this.time.now + 3500;
    this.spawnTimer?.remove();
    this.leftDangerGlow.setAlpha(0);
    this.dangerVignetteG.clear();
    this.suctionG.clear();
    this.callbacks?.onRushUpdate(false);
    this.clearIdleHint();

    // Shatter and clear all upper-stage demands!
    for (const d of this.demands) {
      if (!d.dying && d.sprite.active) {
        this.destroyDemandWithJuice(d);
      }
    }

    this.playSfx('jam_thud', 0.85, 0.92);
    this.triggerPunchShake(3.6, 120);
    this.flashScreen(0xfef08a, 0.25, 180);

    // Boss falls to upper-stage center in broken pose!
    const centerX = this.viewW * 0.5;
    this.koBossBaseY = this.stageTop + this.stageH * 0.82;
    this.tweens.killTweensOf(this.boss);
    this.boss.setTexture(this.getBossBrokenKey());
    this.boss.clearTint();
    this.boss.setDepth(46);
    this.tweens.add({
      targets: this.boss,
      x: centerX,
      y: this.koBossBaseY,
      angle: 10,
      scale: this.bossBaseScale * 1.16,
      duration: 280,
      ease: 'Bounce.easeOut',
      onComplete: () => {
        if (this.boss?.active && this.koActive) {
          this.sparkEmitter.setParticleTint(0xfde047);
          this.sparkEmitter.explode(14, centerX, this.koBossBaseY - 12);
        }
      },
    });

    // Pulsing target reticle + high-contrast tap prompt
    this.koReticleG = this.add.graphics().setDepth(45.5).setBlendMode(Phaser.BlendModes.ADD);
    const pillW = Math.min(this.viewW - 24, 300);
    const pillH = 40;
    const pillBg = this.add.graphics();
    pillBg.fillStyle(0x7f1d1d, 0.92);
    pillBg.fillRoundedRect(-pillW / 2, -pillH / 2, pillW, pillH, 20);
    pillBg.lineStyle(2.5, 0xfef08a, 1);
    pillBg.strokeRoundedRect(-pillW / 2, -pillH / 2, pillW, pillH, 20);

    this.koPromptText = this.add
      .text(0, 0, '狂点屏幕！把他轰飞！(0/5)', {
        fontSize: '15px',
        fontStyle: 'bold',
        color: '#fef08a',
        stroke: '#450a0a',
        strokeThickness: 4,
        fontFamily: '-apple-system, PingFang SC, Microsoft YaHei, sans-serif',
        resolution: this.dpr,
      })
      .setOrigin(0.5);

    this.koOverlayContainer = this.add
      .container(this.viewW / 2, this.stageTop + 26, [pillBg, this.koPromptText])
      .setDepth(49.6);
    this.tweens.add({
      targets: this.koOverlayContainer,
      scale: 1.05,
      duration: 220,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    // 3.5s safety auto-complete so player never gets stuck
    this.koTimerEvent = this.time.delayedCall(3500, () => {
      if (this.koActive && !this.koFinishing) {
        this.koTaps = 5;
        this.completeKoFinisher();
      }
    });
  }

  private handleKoTap(_wx: number, _wy: number): void {
    if (!this.koActive || this.koFinishing) return;
    this.koTaps = Math.min(5, this.koTaps + 1);
    const words = ['准点！', '不加！', '闭嘴！', '驳回！', '下班！！'];
    const word = words[this.koTaps - 1] ?? '下班！！';

    this.triggerWorkerAttackPose(420);
    this.playSfx('hit', 0.8, 0.9 + this.koTaps * 0.14);
    this.playSfx('crit_impact', 0.62, 0.94 + this.koTaps * 0.1);
    this.vibrate(14 + this.koTaps * 4);
    this.triggerPunchShake(3.0 + this.koTaps * 0.3, 105);

    const bx = this.boss.x;
    const by = this.boss.y - this.boss.displayHeight * 0.5;

    // Giant resignation letter / iced coffee hammer slammed into boss face!
    const projKey = this.koTaps % 2 === 1 ? 'special_resign' : 'tile_coffee';
    const proj = this.add
      .image(this.workerSprite.x + 12, this.workerSprite.y - 12, projKey)
      .setScale(0.32)
      .setDepth(48);
    this.tweens.add({
      targets: proj,
      x: bx,
      y: by,
      scale: 0.62,
      angle: 360,
      duration: 115,
      ease: 'Quad.easeIn',
      onComplete: () => {
        proj.destroy();
        if (!this.boss?.active) return;
        this.playVfxAnim(
          this.koTaps >= 5 ? 'vfx_star_explosion_6x5' : 'vfx_big_hit_6x5',
          bx,
          by,
          { displaySize: 135 + this.koTaps * 16, tint: 0xfef08a, depth: 48.2 }
        );
        this.starEmitter.setParticleTint(0xfef08a);
        this.starEmitter.explode(14 + this.koTaps * 3, bx, by);
        this.sparkEmitter.setParticleTint(0xfb923c);
        this.sparkEmitter.explode(14, bx, by);
      },
    });

    // Boss flashes white and bounces higher on each tap!
    this.tweens.killTweensOf(this.boss);
    this.boss.setTintFill(0xffffff);
    this.time.delayedCall(80, () => {
      if (this.boss?.active) this.boss.clearTint();
    });
    const hopH = 22 + this.koTaps * 11;
    this.tweens.add({
      targets: this.boss,
      y: Math.max(this.stageTop + 54, this.koBossBaseY - hopH),
      angle: (this.koTaps % 2 === 0 ? -1 : 1) * (14 + this.koTaps * 5),
      duration: 110,
      yoyo: true,
      ease: 'Quad.easeOut',
    });

    this.spawnComicPopup(
      bx + Phaser.Math.Between(-24, 24),
      by - 18,
      word,
      this.koTaps >= 5 ? '#fef08a' : '#fb923c'
    );
    this.koPromptText?.setText(`狂点屏幕！把他轰飞！(${this.koTaps}/5)`);

    if (this.koTaps >= 5) {
      this.completeKoFinisher();
    }
  }

  private completeKoFinisher(): void {
    if (this.koFinishing || this.isEnded) return;
    this.koFinishing = true;
    this.koActive = false;
    this.isEnded = true;
    this.koTimerEvent?.remove();
    this.koOverlayContainer?.destroy();
    this.koOverlayContainer = undefined;
    this.koPromptText = undefined;
    this.koReticleG?.destroy();
    this.koReticleG = undefined;

    this.playSfx('epic_sparkle', 0.85, 1.0);
    this.playSfx('win', 0.85, 1.0);
    this.playVoice('voice_worker_win', true, true);
    this.vibrate([25, 40, 35, 40, 55]);

    // 0.25s Highlight Freeze Frame + Golden K.O. Banner!
    this.flashScreen(0xfef08a, 0.42, 260);
    this.spawnBigBanner('K.O. 准点下班！', '#fef08a', '#92400e', 26);

    const begVoice =
      this.stageCfg.bossSprite === 'boss_pm'
        ? 'voice_pm_beg'
        : this.stageCfg.bossSprite === 'boss_hr'
          ? 'voice_hr_beg'
          : this.stageCfg.bossSprite === 'boss_client'
            ? 'voice_client_broken'
            : 'voice_boss_beg1';

    this.time.delayedCall(250, () => {
      if (this.boss?.active) {
        this.boss.clearTint();
        this.spawnExplosionBurst(this.boss.x, this.boss.y - 30, 1.5);
        this.playVoice(begVoice, false);
        this.tweens.killTweensOf(this.boss);
        this.tweens.add({
          targets: this.boss,
          x: this.viewW + 140,
          y: this.stageTop - 120,
          angle: 900,
          scale: 0.14,
          duration: 820,
          ease: 'Cubic.easeIn',
        });
      }

      if (this.workerSprite?.active) {
        this.workerSprite.setTexture('worker');
        this.tweens.add({
          targets: this.workerSprite,
          y: this.workerSprite.y - 18,
          duration: 180,
          yoyo: true,
          repeat: 3,
          ease: 'Sine.easeOut',
        });
      }

      this.confettiEmitter.explode(48, this.viewW * 0.22, this.stageBottom - 36);
      this.confettiEmitter.explode(48, this.viewW * 0.78, this.stageBottom - 36);
      this.time.delayedCall(260, () => {
        this.confettiEmitter.explode(56, this.viewW * 0.5, this.stageBottom - 56);
      });
    });

    const elapsedSec = this.getElapsedSec();
    const [s3, s2] = this.stageCfg.starThresholdsSec;
    const stars = elapsedSec <= s3 ? 3 : elapsedSec <= s2 ? 2 : 1;

    this.time.delayedCall(1320, () => {
      this.callbacks?.onGameEnd({
        won: true,
        mode: this.stageCfg.mode,
        stageId: this.stageCfg.id,
        isBoss: this.stageCfg.isBoss,
        cleared: this.cleared,
        target: this.stageCfg.target,
        elapsedSec,
        maxCombo: this.maxCombo,
        stars,
        isNewRecord: false,
        bestEndless: this.bestEndless,
      });
    });
  }

  private triggerDefeat(): void {
    if (this.isEnded || this.koActive) return;
    this.isEnded = true;
    this.spawnTimer?.remove();
    this.suctionG.clear();
    this.callbacks?.onRushUpdate(false);
    this.clearIdleHint();
    this.stopBgm();

    this.playSfx('alarm', 0.65, 0.92);
    this.playSfx('lose', 0.82, 1.0);
    this.vibrate([45, 35, 65]);
    this.flashScreen(0xdc2626, 0.44, 360);
    this.spawnBigBanner('被卷入通宵漩涡！', '#fecaca', '#7f1d1d', 24);

    this.workerSprite.setTexture('worker_cry');
    this.starEmitter.setParticleTint(0xc084fc);
    this.starEmitter.explode(20, this.vortexX, this.vortexY);
    this.tweens.add({
      targets: this.workerSprite,
      x: this.vortexX,
      y: this.vortexY,
      angle: 720,
      scale: 0.06,
      alpha: 0,
      duration: 1020,
      ease: 'Cubic.easeIn',
    });

    const elapsedSec = this.getElapsedSec();
    const isNewRecord =
      this.stageCfg.mode === 'endless' &&
      (this.endlessNewRecordReached || this.cleared > this.bestEndless);
    if (this.stageCfg.mode === 'endless' && this.cleared > this.bestEndless) {
      this.bestEndless = this.cleared;
    }

    this.time.delayedCall(1200, () => {
      this.callbacks?.onGameEnd({
        won: false,
        mode: this.stageCfg.mode,
        stageId: this.stageCfg.id,
        isBoss: this.stageCfg.isBoss,
        cleared: this.cleared,
        target: this.stageCfg.target,
        elapsedSec,
        maxCombo: this.maxCombo,
        stars: 0,
        isNewRecord,
        bestEndless: this.bestEndless,
      });
    });
  }

  update(time: number, delta: number): void {
    this.updateBgmDynamics(delta);
    this.updateStageVisualFx(time);
    this.updateFeverBorder(time);
    this.updateBossChargeBar(time);
    this.updateBigGroupGlow(time);
    if (!this.isEffectivelyPaused()) {
      this.vortex.angle += 1.9;
      if (this.vortexAnim?.active) this.vortexAnim.angle -= 0.9;
    }
    this.vortexGlow.setAlpha(0.62 + Math.sin(time * 0.006) * 0.18);

    if (this.stageCfg.isBoss) {
      this.bossAlertOverlay.setAlpha(0.55 + Math.sin(time * 0.006) * 0.35);
    }
    // Restore boss sprite after temporary break-stance expires (respecting >=70% / <=50% permanent battle-damage state)
    if (this.bossBrokenUntil > 0 && time >= this.bossBrokenUntil && !this.isEnded && !this.koActive) {
      this.bossBrokenUntil = 0;
      this.boss.setTexture(
        this.bossDamageBrokenState ? this.getBossBrokenKey() : this.getCurrentBossBaseKey()
      );
    }

    // Restore worker texture after brief worker_attack throw pose expires
    if (this.workerAttackUntil > 0 && time >= this.workerAttackUntil && !this.isEnded) {
      this.workerAttackUntil = 0;
      if (this.workerSprite?.active) {
        this.workerSprite.setTexture(this.workerCrying ? 'worker_cry' : 'worker');
      }
    }

    // Pulsing K.O. finisher reticle around fallen boss
    if (this.koActive && this.koReticleG && this.boss?.active) {
      this.koReticleG.clear();
      const pulse = 1 + Math.sin(time * 0.016) * 0.14;
      const rx = this.boss.x;
      const ry = this.boss.y - this.boss.displayHeight * 0.48;
      const rad = Math.max(36, this.boss.displayHeight * 0.56) * pulse;
      this.koReticleG.lineStyle(4, 0xfef08a, 0.92);
      this.koReticleG.strokeCircle(rx, ry, rad);
      this.koReticleG.lineStyle(2.5, 0xf97316, 0.85);
      this.koReticleG.strokeCircle(rx, ry, rad * 0.72);
      this.koReticleG.lineBetween(rx - rad - 10, ry, rx - rad + 12, ry);
      this.koReticleG.lineBetween(rx + rad - 12, ry, rx + rad + 10, ry);
      this.koReticleG.lineBetween(rx, ry - rad - 10, rx, ry - rad + 12);
      this.koReticleG.lineBetween(rx, ry + rad - 12, rx, ry + rad + 10);
      return;
    }

    // Sync glow/badges for special demands
    for (const d of this.demands) {
      if (d.dying || !d.sprite.active) continue;
      if (d.glow) {
        d.glow.setPosition(d.sprite.x, d.sprite.y);
        d.glow.setAlpha(0.55 + Math.sin(time * 0.009) * 0.22);
      }
      if (d.badge) {
        d.badge.setPosition(d.sprite.x, d.sprite.y - d.sprite.displayHeight * 0.56);
      }
    }

    if (!this.isStarted || this.isEffectivelyPaused() || this.isEnded || this.koFinishing || this.hitstopActive) return;

    this.updateBossBreakdownState(time);

    // 1. Combo bar decay
    if (this.combo > 0) {
      const elapsed = time - this.lastClearTime;
      const ratio = Math.max(0, 1 - elapsed / COMBO_WINDOW_MS);
      if (ratio <= 0) {
        this.combo = 0;
        this.fever10Played = false;
        this.fever50Played = false;
        this.callbacks?.onComboUpdate({ combo: 0, ratio: 0, fever: false });
      } else {
        this.callbacks?.onComboUpdate({ combo: this.combo, ratio, fever: this.combo >= 10 });
      }
    }

    // 2. Stage 1 Airdrop, Stage 2 Ding (7s, accelerated if cleared full), Stage 3 BSOD (9s), Endless cycle signature events
    const isFrozen = time < this.freezeEndTime;
    if (this.stageCfg.id === 1 && !isFrozen && this.nextAirdropTime > 0 && time >= this.nextAirdropTime) {
      const needMore = this.subGoalProgress < this.stageCfg.subGoalTarget;
      const hasAirdrop = this.demands.some((d) => !d.dying && d.sprite.active && d.kind === 'airdrop');
      if (needMore && !hasAirdrop) {
        this.spawnStage1Airdrop();
      }
      this.nextAirdropTime = time + (this.cleared >= this.stageCfg.target ? 4500 : 12000);
    }
    if (this.stageCfg.id === 2 && !isFrozen && this.nextDingEventTime > 0 && time >= this.nextDingEventTime) {
      const hurry = this.cleared >= this.stageCfg.target && this.subGoalProgress < this.stageCfg.subGoalTarget;
      this.nextDingEventTime = time + (hurry ? 3800 : 7000);
      this.triggerDingHarassment();
    }
    if (this.stageCfg.id === 3 && !isFrozen && this.nextBsodEventTime > 0 && time >= this.nextBsodEventTime) {
      const hurry = this.cleared >= this.stageCfg.target && this.subGoalProgress < this.stageCfg.subGoalTarget;
      this.nextBsodEventTime = time + (hurry ? 4500 : 9000);
      this.triggerBsodGlitchEvent();
    }
    if (this.stageCfg.mode === 'endless' && !isFrozen && this.nextEndlessEventTime > 0 && time >= this.nextEndlessEventTime) {
      const dayIdx = this.endlessTier % 5;
      this.nextEndlessEventTime = time + Math.max(9500, 15000 - this.endlessTier * 1000);
      if (dayIdx === 0) this.lockRandomBoardCells('unread', 2);
      else if (dayIdx === 1) this.lockRandomBoardCells('ice', 2);
      else if (dayIdx === 2) {
        this.createDemandBody(this.printer.x + 20, this.mezzY - 12, 32, 'obs_bomb_deadline', 'deadline', 3.5, -1.6, false);
      } else if (dayIdx === 3) {
        this.createDemandBody(Math.min(this.viewW - 28, this.mezzW + 34), this.mezzY + 24, 38, 'obs_mega_crate', 'mega', -0.4, 0.5, true);
      } else {
        this.lockRandomBoardCells(Math.random() < 0.5 ? 'unread' : 'ice', 2);
      }
    }
    if (this.rushActive && time >= this.rushEndTime) {
      this.rushActive = false;
      this.callbacks?.onRushUpdate(false);
    }
    if (this.stageCfg.mode === 'endless' && this.stageCfg.rushIntervalMs > 0 && time >= this.freezeEndTime) {
      if (!this.rushActive && this.nextRushTime > 0 && time >= this.nextRushTime) {
        this.rushActive = true;
        this.rushEndTime = time + this.stageCfg.rushDurationMs;
        this.nextRushTime = this.rushEndTime + this.stageCfg.rushIntervalMs;
        this.callbacks?.onRushUpdate(true);
        this.playBossChargeTell();
        this.playSfx('alarm', 0.42, 1.25);
      }
    }

    // 3. Stage 5 BOSS active skills every 7s + P3 Rage Bomb every 8s!
    if (this.stageCfg.isBoss && !isFrozen && this.nextBossSkillTime > 0 && time >= this.nextBossSkillTime) {
      this.nextBossSkillTime = time + 7000;
      this.bossSkillToggle = !this.bossSkillToggle;
      if (this.bossSkillToggle) {
        this.triggerBossChainSkill();
      } else {
        this.triggerBossHammerSkill();
      }
    }
    if (this.stageCfg.isBoss && this.bossPhase === 3 && this.nextRageBombTime > 0 && time >= this.nextRageBombTime) {
      this.nextRageBombTime = time + 8000;
      this.spawnFreeSpecialOnBoard('bomb', '怒气炸弹补给！');
    }

    // 4. Stage 4 / Endless 5s Deadline Bomb countdown ticks
    if (!isFrozen) {
      for (const d of this.demands) {
        if (d.dying || !d.sprite.active || d.kind !== 'deadline' || !d.deadlineEnd) continue;
        const remMs = d.deadlineEnd - time;
        const sec = Math.ceil(remMs / 1000);
        if (sec <= 0) {
          this.detonateDeadlineBomb(d);
        } else if (d.lastTickSec !== sec) {
          d.lastTickSec = sec;
          const prefix = d.deadlineColor ? COLOR_LABELS[d.deadlineColor] : '';
          d.badge?.setText(`${prefix}${sec}s`);
          this.playSfx('tick', 0.68, 1.0 + (5 - sec) * 0.08);
          d.sprite.setTintFill(0xfca5a5);
          this.time.delayedCall(75, () => {
            if (d.sprite.active) d.sprite.clearTint();
          });
        }
      }
    }

    // 5. Freeze countdown
    if (isFrozen) {
      const remSec = (this.freezeEndTime - time) / 1000;
      this.callbacks?.onFreezeUpdate(remSec);
      this.frostOverlay.setAlpha(0.72 + Math.sin(time * 0.01) * 0.15);
    } else if (this.freezeEndTime > 0) {
      this.freezeEndTime = 0;
      this.playSfx('ice_break', 0.85, 1.0);
      this.shardEmitter.setParticleTint(0xbae6fd);
      this.shardEmitter.explode(18, this.bossBaseX, this.bossBaseY - this.boss.displayHeight * 0.5);
      this.shardEmitter.explode(14, this.printer.x, this.printer.y - 24);
      this.boss.clearTint();
      this.printer.clearTint();
      this.bossIceBox?.destroy();
      this.bossIceBox = undefined;
      this.frostOverlay.setAlpha(0);
      this.snowEmitter?.stop();
      this.callbacks?.onFreezeUpdate(0);
    }

    // 6. 3-second idle hint
    if (time - this.lastInputMs > IDLE_HINT_MS && this.hintTiles.length === 0) {
      this.showIdleHint();
    }

    // 7. Anti-backflow one-way chute + leftward pile push
    const wx = this.workerBody.position.x;
    for (const d of this.demands) {
      if (d.dying || !d.sprite.active || !d.sprite.body) continue;
      const body = d.sprite.body as MatterJS.BodyType;

      if (!d.exitedMezz && (d.sprite.x >= this.mezzW + 8 || d.sprite.y >= this.mezzY + 14)) {
        d.exitedMezz = true;
      }

      if (d.exitedMezz && d.sprite.y < this.mezzY + 18 && d.sprite.x < this.mezzW + 14) {
        this.matter.body.setPosition(body, { x: this.mezzW + 15, y: d.sprite.y });
        this.matter.body.setVelocity(body, {
          x: Math.max(body.velocity.x, 0.9),
          y: Math.max(body.velocity.y, 0.6),
        });
      }

      if (!isFrozen && d.sprite.y > this.mezzY + 20 && d.sprite.x > wx + 14) {
        const pushBonus = this.stageCfg.mode === 'endless' ? this.endlessTier * 0.000018 : 0;
        const resistMul = Math.pow(0.82, this.endlessBuffs.read_no_reply);
        this.matter.body.applyForce(
          body,
          { x: d.sprite.x, y: d.sprite.y },
          { x: -(this.stageCfg.pushForce + pushBonus) * resistMul, y: 0 }
        );
      }
    }

    // Smooth rightward slide-back for worker chair
    const maxSafeX = Math.round(this.viewW * 0.58);
    if (this.workerSlideTargetX !== null) {
      const dx = this.workerSlideTargetX - wx;
      if (dx <= 1.2 || time > this.workerSlideEndTime) {
        this.workerSlideTargetX = null;
      } else {
        const step = Math.min(dx, Math.max(1.3, dx * 0.2));
        const nextX = Phaser.Math.Clamp(wx + step, this.loseX + 10, maxSafeX);
        this.matter.body.setPosition(this.workerBody, { x: nextX, y: this.workerBody.position.y });
        this.matter.body.setVelocity(this.workerBody, { x: Math.max(0.4, step * 0.25), y: 0 });
      }
    }

    const curWx = this.workerBody.position.x;
    const floorBodyY = this.floorY - Math.round(this.workerSprite.displayHeight * 0.46);
    if (this.workerBody.position.y > floorBodyY + 4) {
      this.matter.body.setPosition(this.workerBody, { x: curWx, y: floorBodyY });
    }
    if (curWx > maxSafeX) {
      this.matter.body.setPosition(this.workerBody, { x: maxSafeX, y: this.workerBody.position.y });
      this.workerSlideTargetX = null;
    }

    // 8. Danger feedback, <25% near-death heartbeat red vignette, worker_cry struggle & vortex suction wind lines
    const safeRatio = Phaser.Math.Clamp((curWx - this.loseX) / Math.max(1, maxSafeX - this.loseX), 0, 1);
    const dangerStart = this.loseX + Math.round(this.viewW * 0.28);
    this.dangerLevel = Phaser.Math.Clamp((dangerStart - curWx) / (dangerStart - this.loseX), 0, 1);

    const nearDeath = safeRatio < 0.25;
    // Engine 3: Once-per-stage Desperate Desk Slam Save when pushed to last 15%!
    if (safeRatio < 0.15 && !this.deskSlamUsed && !this.isEnded) {
      this.triggerDeskSlamSave();
    }
    this.dangerVignetteG.clear();
    if (nearDeath) {
      const intensity = Phaser.Math.Clamp((0.25 - safeRatio) / 0.25, 0.25, 1);
      // Lub-dub double-beat heartbeat pulse
      const hb = Math.pow(Math.abs(Math.sin(time * 0.0085)), 3);
      const a = (0.18 + 0.32 * hb) * intensity;
      const edgeW = 24;
      this.dangerVignetteG.fillStyle(0xdc2626, a);
      this.dangerVignetteG.fillRect(0, 0, this.viewW, edgeW);
      this.dangerVignetteG.fillRect(0, this.viewH - edgeW, this.viewW, edgeW);
      this.dangerVignetteG.fillRect(0, 0, edgeW, this.viewH);
      this.dangerVignetteG.fillRect(this.viewW - edgeW, 0, edgeW, this.viewH);
      this.dangerVignetteG.lineStyle(4, 0xfef2f2, a * 0.85);
      this.dangerVignetteG.strokeRect(2, 2, this.viewW - 4, this.viewH - 4);
    }

    if (this.dangerLevel > 0.5 && !this.workerCrying) {
      this.workerCrying = true;
      if (time >= this.workerAttackUntil) {
        this.workerSprite.setTexture('worker_cry');
      }
    } else if (this.dangerLevel <= 0.45 && this.workerCrying) {
      this.workerCrying = false;
      if (time >= this.workerAttackUntil) {
        this.workerSprite.setTexture('worker');
      }
    }

    const struggleMul = nearDeath ? 2.4 : 1;
    const idleTypingBob = this.dangerLevel <= 0.05 ? Math.sin(time * 0.0085) * 1.4 : 0;
    const idleChairSway = this.dangerLevel <= 0.05 ? Math.sin(time * 0.0045) * 2.2 : 0;
    const jitterX =
      this.dangerLevel > 0.05
        ? Math.sin(time * (0.024 + this.dangerLevel * 0.04)) * this.dangerLevel * 1.6 * struggleMul
        : 0;
    const jitterAngle =
      this.dangerLevel > 0.05
        ? (nearDeath ? -12 : 0) + Math.cos(time * (0.022 + this.dangerLevel * 0.035)) * this.dangerLevel * 3.4 * struggleMul
        : idleChairSway;

    this.workerSprite.setPosition(this.workerBody.position.x + jitterX, this.workerBody.position.y + idleTypingBob);
    if (!this.tweens.isTweening(this.workerSprite)) {
      this.workerSprite.setAngle(jitterAngle);
      if (this.dangerLevel <= 0.05) {
        const breath = Math.sin(time * 0.0085) * 0.024;
        this.workerSprite.setScale(this.workerBaseScale * (1 - breath * 0.5), this.workerBaseScale * (1 + breath));
      }
    }

    // Boss arms-crossed breathing & patrol micro-motion (strictly anchored to bossBaseX / bossBaseY, zero drift!)
    if (this.boss?.active && !isFrozen && !this.tweens.isTweening(this.boss) && time >= this.bossBrokenUntil) {
      const patrolOffset = Math.sin(time * 0.0022) * 2.2;
      const bossBreath = Math.sin(time * 0.0048) * 0.026;
      this.boss.setPosition(this.bossBaseX + patrolOffset, this.bossBaseY);
      this.boss.setScale(this.bossBaseScale * (1 - bossBreath * 0.5), this.bossBaseScale * (1 + bossBreath));
    }

    // Draw purple vortex suction airflow streaks when worker is in danger or near death
    this.suctionG.clear();
    if (this.dangerLevel > 0.35 || nearDeath) {
      const lines = nearDeath ? 6 : 4;
      for (let i = 0; i < lines; i++) {
        const phase = ((time * (nearDeath ? 0.004 : 0.0028) + i / lines) % 1);
        const sx = Phaser.Math.Linear(this.workerSprite.x - 4, this.vortexX + 10, phase);
        const sy = this.workerSprite.y - 20 + i * 7 + Math.sin(phase * Math.PI) * -6;
        const ex = Phaser.Math.Linear(this.workerSprite.x - 4, this.vortexX + 10, Math.min(1, phase + 0.24));
        const ey = Phaser.Math.Linear(sy, this.vortexY, 0.38);
        this.suctionG.lineStyle(nearDeath ? 2.5 : 2, nearDeath ? 0xe879f9 : 0xc084fc, (1 - phase) * Math.max(0.65, this.dangerLevel) * 0.9);
        this.suctionG.lineBetween(sx, sy, ex, ey);
      }
    }

    if (this.dangerLevel > 0.05) {
      const pulse = 0.55 + 0.45 * Math.sin(time * (0.008 + this.dangerLevel * 0.012));
      this.leftDangerGlow.setAlpha(this.dangerLevel * 0.85 * pulse);

      if (Math.random() < 0.03 + this.dangerLevel * 0.14) {
        this.sweatEmitter.explode(1, this.workerSprite.x - 10, this.workerSprite.y - 20);
      }

      if (this.dangerLevel > 0.35 && time - this.lastAlarmTime > 1550 - this.dangerLevel * 500) {
        this.lastAlarmTime = time;
        this.playSfx('alarm', 0.3 + this.dangerLevel * 0.22, 1.0 + this.dangerLevel * 0.12);
      }

      if (this.dangerLevel > 0.65) {
        this.playVoice('voice_worker_danger', false);
      }

      if (this.dangerLevel > 0.28 && time - this.lastWorkerBubbleTime > 3800) {
        this.lastWorkerBubbleTime = time;
        this.spawnSpeechBubble(
          this.workerSprite.x,
          this.workerSprite.y - this.workerSprite.displayHeight * 0.65,
          Phaser.Utils.Array.GetRandom(WORKER_QUOTES),
          true
        );
      }
    } else {
      this.leftDangerGlow.setAlpha(0);
    }

    if (!isFrozen && time - this.lastBossBubbleTime > 4200) {
      this.lastBossBubbleTime = time;
      this.spawnSpeechBubble(
        this.boss.x,
        this.boss.y - this.boss.displayHeight - 10,
        Phaser.Utils.Array.GetRandom(this.stageCfg.bossQuotes),
        this.stageCfg.isBoss || this.bossPhase2 ? 'angry' : 'normal',
        'boss'
      );
      if (this.stageCfg.bossSprite === 'boss_pm') {
        this.playVoicePool('pmTaunt', VOICE_POOLS.pmTaunt, false);
      } else if (this.stageCfg.bossSprite === 'boss_hr') {
        this.playVoicePool('hrTaunt', VOICE_POOLS.hrTaunt, false);
      } else if (this.stageCfg.bossSprite === 'boss_client') {
        this.playVoicePool('clientTaunt', VOICE_POOLS.clientTaunt, false);
      } else {
        this.playVoicePool('bossTaunt', VOICE_POOLS.bossTaunt, false);
      }
      this.scheduleWorkerRetort();
    }

    if (curWx <= this.loseX) {
      this.triggerDefeat();
    }
  }

  private getBossChargeRatio(time: number): number {
    if (this.stageCfg.id < 2 || this.stageCfg.mode !== 'stage') return 0;
    if (this.stageCfg.id === 2 && this.nextDingEventTime > 0) {
      return Phaser.Math.Clamp(1 - (this.nextDingEventTime - time) / 6000, 0, 1);
    }
    if (this.stageCfg.id === 3 && this.nextBsodEventTime > 0) {
      return Phaser.Math.Clamp(1 - (this.nextBsodEventTime - time) / 8000, 0, 1);
    }
    if (this.stageCfg.id === 4 && this.stageCfg.deadlineBombEvery > 0) {
      return (this.spawnCounter % this.stageCfg.deadlineBombEvery) / this.stageCfg.deadlineBombEvery;
    }
    if (this.stageCfg.isBoss && this.nextBossSkillTime > 0) {
      return Phaser.Math.Clamp(1 - (this.nextBossSkillTime - time) / 6500, 0, 1);
    }
    return 0;
  }

  private updateBossChargeBar(time: number): void {
    this.bossChargeBarG.clear();
    if (!this.isStarted || this.isEnded || this.onHome || this.stageCfg.id < 2 || this.stageCfg.mode !== 'stage') {
      return;
    }
    const ratio = this.getBossChargeRatio(time);
    const barW = 48;
    const barH = 5;
    const almostFull = ratio >= 0.8;
    const shakeX = almostFull ? Math.sin(time * 0.06) * 1.8 : 0;
    const bx = this.bossBaseX - barW / 2 + shakeX;
    const by = this.bossBaseY - this.boss.displayHeight - 10;

    this.bossChargeBarG.fillStyle(0x0f172a, 0.82);
    this.bossChargeBarG.fillRoundedRect(bx - 1, by - 1, barW + 2, barH + 2, 3);
    const fillColor = almostFull
      ? Math.sin(time * 0.03) > 0
        ? 0xff1e42
        : 0xfef08a
      : ratio >= 0.5
        ? 0xf97316
        : 0xfbbf24;
    this.bossChargeBarG.fillStyle(fillColor, 0.96);
    this.bossChargeBarG.fillRoundedRect(bx, by, Math.max(2, barW * ratio), barH, 2.5);
  }

  private updateFeverBorder(time: number): void {
    this.feverBorderG.clear();
    const isRampage = time < this.feverRampageUntil;
    if (!this.isStarted || this.isEnded || this.onHome || (this.combo < 10 && !isRampage)) return;

    const isSuperFever = this.combo >= 50;
    const primary = isSuperFever ? 0xc084fc : 0xf97316;
    const secondary = isSuperFever ? 0xfef08a : 0xfbbf24;
    const pulse = 0.55 + 0.35 * Math.sin(time * (isSuperFever ? 0.012 : 0.008));

    // Glowing 4-side flowing neon border
    this.feverBorderG.lineStyle(isSuperFever ? 12 : 9, primary, 0.35 * pulse);
    this.feverBorderG.strokeRect(4, 4, this.viewW - 8, this.viewH - 8);
    this.feverBorderG.lineStyle(isSuperFever ? 4 : 3, secondary, 0.82 * pulse);
    this.feverBorderG.strokeRect(1.5, 1.5, this.viewW - 3, this.viewH - 3);

    // Flowing light runners along top/bottom/left/right edges
    const phase = (time * (isSuperFever ? 0.0014 : 0.001)) % 1;
    const segLen = 90;
    const topX = phase * this.viewW;
    this.feverBorderG.lineStyle(4, secondary, 0.95);
    this.feverBorderG.lineBetween(topX, 2, Math.min(this.viewW, topX + segLen), 2);
    const botX = (1 - phase) * this.viewW;
    this.feverBorderG.lineBetween(Math.max(0, botX - segLen), this.viewH - 2, botX, this.viewH - 2);

    // Floating edge sparkles
    if (Math.random() < (isSuperFever ? 0.35 : 0.2)) {
      const side = Phaser.Math.Between(0, 3);
      const sx = side === 0 ? 6 : side === 1 ? this.viewW - 6 : Phaser.Math.Between(12, this.viewW - 12);
      const sy = side === 2 ? 6 : side === 3 ? this.viewH - 6 : Phaser.Math.Between(12, this.viewH - 12);
      this.starEmitter.setParticleTint(Math.random() < 0.5 ? primary : secondary);
      this.starEmitter.explode(1, sx, sy);
    }
  }

  // --- Audio & BGM ---
  public unlockAudioContext(): void {
    const soundMgr = this.sound as Phaser.Sound.WebAudioSoundManager | undefined;
    if (!soundMgr || !soundMgr.context) return;
    if (soundMgr.context.state === 'suspended') {
      soundMgr.context.resume().catch(() => {});
    }
    if (!this.audioPrewarmed && soundMgr.context.state === 'running') {
      try {
        const ctx = soundMgr.context;
        const buf = ctx.createBuffer(1, 1, 22050);
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.connect(ctx.destination);
        src.start(0);
        this.audioPrewarmed = true;
      } catch {
        // Ignore
      }
    }
  }

  private getTargetBgmKey(): 'bgm' | 'bgm_boss' {
    if (this.stageCfg.isBoss) return 'bgm_boss';
    if (this.stageCfg.mode === 'endless' && this.endlessTier % 5 === 4) return 'bgm_boss';
    return 'bgm';
  }

  private computeTargetBgmRate(): number {
    if (!this.isStarted || this.isEnded || this.onHome || this.isEffectivelyPaused()) {
      return 1.0;
    }
    let target = 1.0;
    if (this.dangerLevel > 0.65) {
      const t = Phaser.Math.Clamp((this.dangerLevel - 0.65) / 0.35, 0, 1);
      target = Math.max(target, 1.08 + t * 0.04);
    }
    if (this.stageCfg.isBoss && this.stageCfg.target > 0) {
      if (this.bossPhase === 3) {
        target = Math.max(target, 1.12);
      } else if (this.bossPhase === 2) {
        target = Math.max(target, 1.06);
      } else {
        const hpRatio = Math.max(0, (this.stageCfg.target - this.cleared) / this.stageCfg.target);
        if (hpRatio <= 0.5) {
          const rageT = Phaser.Math.Clamp((0.5 - hpRatio) / 0.5, 0, 1);
          target = Math.max(target, 1.08 + rageT * 0.04);
        }
      }
    }
    return target;
  }

  private updateBgmDynamics(delta: number): void {
    const dt = Math.min(Math.max(delta, 0), 100) / 1000;
    if (dt <= 0) return;

    const targetRate = this.computeTargetBgmRate();
    const rateStep = Math.min(1, dt * 3.5);
    this.bgmRateCurrent = Phaser.Math.Linear(this.bgmRateCurrent, targetRate, rateStep);
    if (Math.abs(this.bgmRateCurrent - targetRate) < 0.001) {
      this.bgmRateCurrent = targetRate;
    }

    const voicePlaying = Boolean(this.activeVoice && this.activeVoice.isPlaying);
    const targetDuck = voicePlaying ? 0.35 : 1.0;
    const duckSpeed = voicePlaying ? 10 : 4;
    const duckStep = Math.min(1, dt * duckSpeed);
    this.bgmDuckCurrent = Phaser.Math.Linear(this.bgmDuckCurrent, targetDuck, duckStep);
    if (Math.abs(this.bgmDuckCurrent - targetDuck) < 0.002) {
      this.bgmDuckCurrent = targetDuck;
    }

    if (this.bgmSound && this.bgmSound.isPlaying) {
      const webBgm = this.bgmSound as Phaser.Sound.WebAudioSound;
      if (typeof webBgm.setRate === 'function') {
        webBgm.setRate(this.bgmRateCurrent);
      }
      const baseVol = this.settings.bgmEnabled ? 0.3 * this.settings.bgmVolume : 0;
      const effVol = (this.isEffectivelyPaused() ? baseVol * 0.25 : baseVol) * this.bgmDuckCurrent;
      webBgm.setVolume(effVol);
    }
  }

  private syncBgmVolume(): void {
    const baseVol = this.settings.bgmEnabled ? 0.3 * this.settings.bgmVolume : 0;
    const effVol = (this.isEffectivelyPaused() ? baseVol * 0.25 : baseVol) * this.bgmDuckCurrent;
    if (this.bgmSound) {
      if (!this.settings.bgmEnabled || this.settings.bgmVolume <= 0) {
        if (this.bgmSound.isPlaying) this.bgmSound.pause();
      } else {
        if (!this.bgmSound.isPlaying && this.isStarted && !this.isEnded && !this.onHome) {
          this.bgmSound.resume();
        }
        const webBgm = this.bgmSound as Phaser.Sound.WebAudioSound;
        webBgm.setVolume(effVol);
        if (typeof webBgm.setRate === 'function') {
          webBgm.setRate(this.bgmRateCurrent);
        }
      }
    } else if (
      this.settings.bgmEnabled &&
      this.settings.bgmVolume > 0 &&
      this.isStarted &&
      !this.isEnded &&
      !this.onHome
    ) {
      this.startBgm();
    }
  }

  private startBgm(): void {
    if (!this.settings.bgmEnabled || this.settings.bgmVolume <= 0) return;
    const desiredKey = this.cache.audio.exists(this.getTargetBgmKey()) ? this.getTargetBgmKey() : 'bgm';
    // Reuse persistent BGM across stages if same track; switch cleanly when entering/leaving BOSS track!
    if (persistentBgmSound && persistentBgmSound.manager === this.sound) {
      if (persistentBgmKey === desiredKey) {
        this.bgmSound = persistentBgmSound;
        if (this.bgmSound.isPlaying) {
          this.syncBgmVolume();
          return;
        }
        if (this.bgmSound.isPaused) {
          this.bgmSound.resume();
          this.syncBgmVolume();
          return;
        }
      } else {
        this.stopBgm();
      }
    }
    if (this.bgmSound && this.bgmSound.isPlaying && persistentBgmKey === desiredKey) {
      this.syncBgmVolume();
      return;
    }
    try {
      if (this.cache.audio.exists(desiredKey)) {
        this.bgmRateCurrent = 1.0;
        this.bgmDuckCurrent = this.activeVoice?.isPlaying ? 0.35 : 1.0;
        const vol = 0.3 * this.settings.bgmVolume * this.bgmDuckCurrent;
        this.bgmSound = this.sound.add(desiredKey, { loop: true, volume: vol, rate: this.bgmRateCurrent });
        persistentBgmSound = this.bgmSound;
        persistentBgmKey = desiredKey;
        this.bgmSound.play();
      }
    } catch {
      // Autoplay blocked until gesture
    }
  }

  private stopBgm(): void {
    const target = this.bgmSound || persistentBgmSound;
    if (target) {
      try {
        target.stop();
        target.destroy();
      } catch {
        // Ignore already destroyed sound
      }
    }
    this.bgmSound = undefined;
    persistentBgmSound = undefined;
    persistentBgmKey = undefined;
  }

  // --- Public Controls ---
  public launchStage(stageId: number): void {
    this.unlockAudioContext();
    this.stageCfg = getStageConfig(stageId);
    this.onHome = false;
    // Keep persistentBgmSound playing seamlessly across stages!
    this.scene.restart();
  }

  public returnToHome(): void {
    this.onHome = true;
    this.isStarted = false;
    this.isPaused = false;
    this.stopBgm();
    this.callbacks?.onRushUpdate(false);
    this.scene.restart();
  }

  public togglePause(): boolean {
    if (!this.isStarted || this.isEnded || this.onHome) return false;
    this.isPaused = !this.isPaused;
    if (this.isPaused) {
      this.pauseStartMs = this.time.now;
      this.matter.world.pause();
    } else {
      this.pausedAccumMs += this.time.now - this.pauseStartMs;
      this.lastInputMs = this.time.now;
      this.matter.world.resume();
    }
    this.syncBgmVolume();
    this.emitHud();
    return this.isPaused;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    this.sound.mute = this.muted;
    this.emitHud();
    return this.muted;
  }

  public toggleBombMode(): void {
    if (!this.isStarted || this.isEffectivelyPaused() || this.isEnded) return;
    if (this.bombCount <= 0) {
      this.callbacks?.onToast('一键撤回已用完！');
      return;
    }
    this.bombMode = !this.bombMode;
    this.emitHud();
  }

  public cancelBombMode(): void {
    if (!this.bombMode) return;
    this.bombMode = false;
    this.emitHud();
  }

  public useShuffleProp(): void {
    if (!this.isStarted || this.isEffectivelyPaused() || this.isEnded) return;
    if (this.shuffleCount <= 0) {
      this.callbacks?.onToast('换个工位已用完！');
      return;
    }
    this.bombMode = false;
    this.shuffleCount--;
    this.lastInputMs = this.time.now;
    this.emitHud();
    this.callbacks?.onToast('青金旋风！工位重排并吹退需求！');
    this.playVoice('voice_worker_shuffle', true);
    this.triggerHaptic('combo5plus');

    // Cyan-gold whirlwind sweeping across the whole screen
    this.flashScreen(0x2dd4bf, 0.28, 180);
    this.playVfxAnim('vfx_wavy_blue_6x5', this.viewW / 2, this.viewH * 0.46, {
      displayW: this.viewW * 1.15,
      displayH: this.viewH * 0.9,
      tint: 0x2dd4bf,
      depth: 46,
    });
    this.playVfxAnim('vfx_lightstreaks_6x5', this.viewW / 2, this.stageTop + this.stageH * 0.55, {
      displayW: this.viewW * 1.1,
      displayH: this.stageH * 1.2,
      tint: 0xfef08a,
      depth: 46.5,
    });

    // Blow approaching demands far back to the right + slide worker to safety!
    for (const d of this.demands) {
      if (d.dying || !d.sprite.active || !d.sprite.body) continue;
      if (d.sprite.y > this.mezzY + 12) {
        const pushedX = Math.min(this.viewW - 18, d.sprite.x + 76);
        this.matter.body.setPosition(d.sprite.body as MatterJS.BodyType, {
          x: pushedX,
          y: Math.max(this.mezzY + 26, d.sprite.y - 18),
        });
        d.sprite.setVelocity(Phaser.Math.FloatBetween(3.6, 6.2), Phaser.Math.FloatBetween(-3.8, -1.6));
      }
    }
    this.queueWorkerSlideRight(64);
    this.shuffleBoard(false);
  }

  public useFreezeProp(): void {
    if (!this.isStarted || this.isEffectivelyPaused() || this.isEnded) return;
    if (this.freezeCount <= 0) {
      this.callbacks?.onToast('请假半天已用完！');
      return;
    }
    this.bombMode = false;
    this.freezeCount--;
    this.freezeEndTime = this.time.now + FREEZE_DURATION_MS;
    this.boss.setTint(0x7dd3fc);
    this.printer.setTint(0x7dd3fc);
    this.playSfx('freeze', 0.82, 1.0);
    this.triggerHaptic('combo34');
    this.playFreezeCutscene();
    this.spawnComicPopup(
      this.viewW / 2,
      this.stageTop + this.stageH * 0.45,
      '请假半天！老板冻结8秒',
      '#bae6fd'
    );
    this.emitHud();
  }

  public restartGame(): void {
    this.onHome = false;
    // Keep climax BGM looping smoothly on quick restart
    this.scene.restart();
  }

  private emitHud(): void {
    let clockLabel = '18:00';
    let clockPhase: 1 | 2 | 3 = 1;
    let subGoalLabel = '';
    let subGoalDone = true;

    if (this.stageCfg.mode === 'endless') {
      const rot = ENDLESS_BOSS_ROTATION[this.endlessTier % ENDLESS_BOSS_ROTATION.length];
      clockLabel = rot.day;
      clockPhase = this.endlessTier >= 3 ? 3 : this.endlessTier >= 1 ? 2 : 1;
      subGoalLabel = `${rot.title}`;
    } else {
      const pct = this.cleared / Math.max(1, this.stageCfg.target);
      if (pct >= 0.7) {
        clockLabel = '21:00';
        clockPhase = 3;
      } else if (pct >= 0.35) {
        clockLabel = '19:30';
        clockPhase = 2;
      }
      if (this.stageCfg.subGoalKind === 'airdrop') {
        subGoalDone = this.subGoalProgress >= this.stageCfg.subGoalTarget;
        subGoalLabel = `空投 ${Math.min(this.subGoalProgress, this.stageCfg.subGoalTarget)}/${this.stageCfg.subGoalTarget}`;
      } else if (this.stageCfg.subGoalKind === 'unread') {
        subGoalDone = this.subGoalProgress >= this.stageCfg.subGoalTarget;
        subGoalLabel = `红点 ${Math.min(this.subGoalProgress, this.stageCfg.subGoalTarget)}/${this.stageCfg.subGoalTarget}`;
      } else if (this.stageCfg.subGoalKind === 'ice') {
        subGoalDone = this.subGoalProgress >= this.stageCfg.subGoalTarget;
        subGoalLabel = `蓝屏冰 ${Math.min(this.subGoalProgress, this.stageCfg.subGoalTarget)}/${this.stageCfg.subGoalTarget}`;
      } else if (this.stageCfg.subGoalKind === 'deadline') {
        subGoalDone = this.subGoalProgress >= this.stageCfg.subGoalTarget;
        subGoalLabel = `死线 ${Math.min(this.subGoalProgress, this.stageCfg.subGoalTarget)}/${this.stageCfg.subGoalTarget}`;
      }
    }

    this.callbacks?.onHudUpdate({
      stageId: this.stageCfg.id,
      mode: this.stageCfg.mode,
      stageTitle: this.stageCfg.shortTitle,
      clockLabel,
      clockPhase,
      subGoalLabel,
      subGoalDone,
      isBoss: this.stageCfg.isBoss,
      bossPhase: this.bossPhase,
      bossShieldActive: this.isBossShieldActive(),
      bossWeakActive: this.time.now < this.bossWeakUntil,
      cleared: this.cleared,
      target: this.stageCfg.target,
      bestEndless: this.bestEndless,
      bombCount: this.bombCount,
      shuffleCount: this.shuffleCount,
      freezeCount: this.freezeCount,
      bombMode: this.bombMode,
      muted: this.muted,
      paused: this.isPaused,
      started: this.isStarted,
      onHome: this.onHome,
    });
  }

  private stopActiveVoice(): void {
    if (this.activeVoice) {
      this.activeVoice.stop();
      this.activeVoice.destroy();
      this.activeVoice = undefined;
    }
  }

  private pickNonRepeatVoice(poolKey: string, keys: string[]): string {
    if (keys.length <= 1) return keys[0];
    let queue = this.voiceQueues[poolKey];
    if (!queue || queue.length === 0) {
      queue = Phaser.Utils.Array.Shuffle([...keys]);
      const last = this.lastVoiceByPool[poolKey];
      if (last && queue.length > 1 && queue[0] === last) {
        [queue[0], queue[queue.length - 1]] = [queue[queue.length - 1], queue[0]];
      }
      this.voiceQueues[poolKey] = queue;
    }
    const next = queue.shift()!;
    this.lastVoiceByPool[poolKey] = next;
    return next;
  }

  private playVoicePool(poolKey: string, keys: string[], forceManual = false): void {
    const picked = this.pickNonRepeatVoice(poolKey, keys);
    this.playVoice(picked, forceManual);
  }

  private playVoice(key: string, forceManual = false, highPriority = false): void {
    if (this.muted || !this.settings.voiceEnabled) return;
    const now = this.time.now;
    if (!highPriority) {
      if (forceManual) {
        if (now - this.lastManualVoiceTime < 600) return;
        this.lastManualVoiceTime = now;
      } else {
        if (now - this.lastAutoVoiceTime < 4800) return;
        this.lastAutoVoiceTime = now;
      }
    } else {
      this.lastManualVoiceTime = now;
    }
    try {
      if (!this.cache.audio.exists(key)) return;
      this.stopActiveVoice();
      const vol = Math.min(1, 0.95 * Math.max(0.45, this.settings.sfxVolume));
      const snd = this.sound.add(key, { volume: vol });
      this.activeVoice = snd;
      snd.once(Phaser.Sound.Events.COMPLETE, () => {
        if (this.activeVoice === snd) {
          this.activeVoice = undefined;
        }
        snd.destroy();
      });
      snd.play();
    } catch {
      // Ignore autoplay lock before gesture
    }
  }

  public playUiSfx(kind: 'ui_click' | 'ui_confirm' | 'ui_pause' | 'ui_unpause'): void {
    if (!this.sound) return;
    this.unlockAudioContext();
    const vol = kind === 'ui_confirm' ? 0.66 : kind === 'ui_click' ? 0.6 : 0.62;
    this.playSfx(kind, vol, 1.0);
  }

  private playSfx(key: string, volume = 0.7, rate = 1.0): void {
    if (this.muted || !this.settings.sfxEnabled || this.settings.sfxVolume <= 0) return;
    if (!this.cache?.audio || !this.sound) return;
    const now = this.time.now;
    const throttleKey = key.startsWith('pop_') ? 'pop' : key;
    const isShortSfx =
      throttleKey === 'pop' ||
      throttleKey === 'hit' ||
      throttleKey === 'whoosh' ||
      throttleKey === 'printer' ||
      throttleKey === 'tick' ||
      throttleKey === 'powerup' ||
      throttleKey === 'unlock' ||
      throttleKey.startsWith('ui_');

    if (
      throttleKey === 'pop' ||
      throttleKey === 'hit' ||
      throttleKey === 'whoosh' ||
      throttleKey === 'printer' ||
      throttleKey === 'tick'
    ) {
      if (now - (this.lastSfxTime[throttleKey] ?? -999) < 45) return;
      this.lastSfxTime[throttleKey] = now;
    }

    // 40ms sliding-window concurrency limiter (max 2 short SFX simultaneously) to prevent mobile speaker clipping!
    let duckMul = 1.0;
    if (isShortSfx) {
      this.recentSfxTimestamps = this.recentSfxTimestamps.filter((t) => now - t <= SHORT_SFX_WINDOW_MS);
      if (this.recentSfxTimestamps.length >= SHORT_SFX_MAX_CONCURRENT) return;
      if (this.recentSfxTimestamps.length === 1) duckMul = 0.86;
      this.recentSfxTimestamps.push(now);
    }

    try {
      if (this.cache.audio.exists(key)) {
        const scaledVol = Math.min(1, volume * SFX_MASTER_SCALE * duckMul * this.settings.sfxVolume);
        if (SINGLE_SLOT_SFX.has(key)) {
          // Single-slot override: stop previous tail on the same channel so skills never pile up into noise!
          const prev = this.activeLongSfx[key];
          if (prev) {
            try {
              prev.stop();
              prev.destroy();
            } catch {
              // ignore
            }
          }
          const snd = this.sound.add(key, { volume: scaledVol, rate });
          this.activeLongSfx[key] = snd;
          snd.once(Phaser.Sound.Events.COMPLETE, () => {
            if (this.activeLongSfx[key] === snd) delete this.activeLongSfx[key];
            snd.destroy();
          });
          snd.play();
        } else {
          this.sound.play(key, { volume: scaledVol, rate });
        }
      }
    } catch {
      // Ignore autoplay lock before gesture
    }
  }

  private vibrate(pattern: number | number[]): void {
    if (!this.settings.hapticsEnabled) return;
    try {
      const nav = typeof navigator !== 'undefined' ? navigator : undefined;
      const active =
        !nav ||
        !('userActivation' in nav) ||
        (nav as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation
          ?.hasBeenActive;
      if (active && nav && typeof nav.vibrate === 'function') {
        navigator.vibrate(pattern);
      }
    } catch {
      // Ignore unsupported environments
    }
  }

  private exposeDebugHook(): void {
    (window as unknown as Record<string, unknown>).__GAME_DEBUG__ = {
      getState: () => {
        const wv = this.cameras.main.worldView;
        const aliveDemands = this.demands.filter((d) => !d.dying && d.sprite.active);
        const backflowCount = aliveDemands.filter(
          (d) => d.exitedMezz && d.sprite.y < this.mezzY + 10 && d.sprite.x < this.mezzW
        ).length;
        let lockedCount = 0;
        for (let r = 0; r < ROWS; r++) {
          for (let c = 0; c < COLS; c++) {
            if (this.grid[r]?.[c]?.lockType !== 'none') lockedCount++;
          }
        }
        return {
          renderer: this.game.renderer.type === Phaser.WEBGL ? 'WebGL' : 'Canvas',
          stageId: this.stageCfg.id,
          isBoss: this.stageCfg.isBoss,
          bossTexture: this.boss.texture.key,
          dpr: this.dpr,
          bufW: this.bufW,
          bufH: this.bufH,
          viewW: this.viewW,
          viewH: this.viewH,
          worldView: {
            x: Number(wv.x.toFixed(2)),
            y: Number(wv.y.toFixed(2)),
            w: Number(wv.width.toFixed(2)),
            h: Number(wv.height.toFixed(2)),
          },
          cellSize: this.cellSize,
          stageH: this.stageH,
          cleared: this.cleared,
          target: this.stageCfg.target,
          demandsActive: aliveDemands.length,
          megaCratesActive: aliveDemands.filter((d) => d.kind === 'mega').length,
          deadlineBombsActive: aliveDemands.filter((d) => d.kind === 'deadline').length,
          lockedCount,
          backflowCount,
          workerX: Math.round(this.workerBody.position.x),
          interactionCounts: { ...this.interactionCounts },
          printerJammed: this.time.now < this.printerJamUntil,
          voicesLoaded: Object.keys(AUDIO_ASSETS)
            .filter((k) => k.startsWith('voice_'))
            .every((k) => this.cache.audio.exists(k)),
          voiceCount: Object.keys(AUDIO_ASSETS).filter((k) => k.startsWith('voice_')).length,
          audioAllLoaded: Object.keys(AUDIO_ASSETS).every((k) => this.cache.audio.exists(k)),
          audioTotalCount: Object.keys(AUDIO_ASSETS).length,
          bossPhase: this.bossPhase,
          bossPhase2: this.bossPhase2,
          bossShieldActive: this.isBossShieldActive(),
          bossWeakActive: this.time.now < this.bossWeakUntil,
          subGoalProgress: this.subGoalProgress,
          subGoalTarget: this.stageCfg.subGoalTarget,
          feverGauge: Math.round(this.feverGauge),
          feverRampageActive: this.time.now < this.feverRampageUntil,
          deskSlamUsed: this.deskSlamUsed,
          buffModalPaused: this.buffModalPaused,
          bossBaseX: Math.round(this.bossBaseX),
          bossX: Math.round(this.boss.x),
          boardLayerPos: { x: Number(this.boardLayer.x.toFixed(2)), y: Number(this.boardLayer.y.toFixed(2)) },
          camScrollDrift: {
            x: Number((this.cameras.main.scrollX - this.baseCamScrollX).toFixed(2)),
            y: Number((this.cameras.main.scrollY - this.baseCamScrollY).toFixed(2)),
          },
          sfxMasterScale: SFX_MASTER_SCALE,
          endlessTier: this.endlessTier,
          bestEndless: this.bestEndless,
          vfxSheetsLoaded: VFX_SHEETS.every((s) => this.textures.exists(s.key)),
          vfxAnimsLoaded: VFX_SHEETS.every((s) => this.anims.exists(s.key)),
          vfxCount: VFX_SHEETS.length,
          bigGroupCount: this.bigGroupTiles.length,
          bossChargeRatio: Number(this.getBossChargeRatio(this.time.now).toFixed(3)),
          audioPrewarmed: this.audioPrewarmed,
          combo: this.combo,
          dangerLevel: Number(this.dangerLevel.toFixed(3)),
          bgmRate: Number(this.bgmRateCurrent.toFixed(3)),
          bgmDuck: Number(this.bgmDuckCurrent.toFixed(3)),
          bgmPlaying: Boolean(this.bgmSound?.isPlaying),
          bgmKey: persistentBgmKey ?? 'none',
          bossBgmLoaded: this.cache.audio.exists('bgm_boss'),
          officeBgKey: this.officeBg?.texture?.key ?? 'none',
          bossTextureKey: this.boss?.texture?.key ?? 'none',
          koActive: this.koActive,
          koTaps: this.koTaps,
          charPositions: {
            boss: { x: Math.round(this.boss.x), y: Math.round(this.boss.y - this.boss.displayHeight * 0.5) },
            printer: { x: Math.round(this.printer.x), y: Math.round(this.printer.y - this.printer.displayHeight * 0.5) },
            worker: { x: Math.round(this.workerSprite.x), y: Math.round(this.workerSprite.y) },
          },
          texturesAllLoaded: [
            'bg_office',
            'bg_server_bsod',
            'bg_meeting_hr',
            'bg_boss_penthouse',
            'boss',
            'boss_broken',
            'boss_pm',
            'boss_pm_broken',
            'boss_hr',
            'boss_hr_broken',
            'boss_client',
            'boss_client_broken',
            'worker_attack',
            'worker_cry',
            'tile_redbull',
            'special_laser',
            'special_bomb',
            'special_resign',
            'overlay_ice_lock',
            'overlay_chain_lock',
            'overlay_unread_lock',
            'obs_coffee_airdrop',
            'obs_voice60',
            'obs_bsod_pc',
            'obs_calendar',
            'obs_pancake',
            'obs_bomb_deadline',
            'obs_hammer',
            'obs_mega_crate',
            'vfx_explosion_burst',
            'vfx_ice_shards',
            'pt_star',
            'pt_glow',
            'pt_ring',
            'pt_fire',
            'pt_smoke',
            'pt_spark',
            'pt_flare',
            'pt_shard',
          ].every((k) => this.textures.exists(k)),
        };
      },
      launchStage: (id: number) => this.launchStage(id),
      triggerBossSkills: () => {
        this.triggerBossChainSkill();
        this.triggerBossHammerSkill();
      },
      triggerBossPhase2: () => {
        if (this.stageCfg.isBoss) {
          this.advanceProgress(Math.ceil(this.stageCfg.target * 0.55));
        }
      },
      triggerDingEvent: () => this.triggerDingHarassment(),
      triggerBsodEvent: () => this.triggerBsodGlitchEvent(),
      triggerKoTest: () => this.startKoFinisher(),
      tapKo: () => this.handleKoTap(this.viewW * 0.5, this.viewH * 0.5),
      playCutscene: (kind: 'laser' | 'bomb' | 'resign' | 'freeze' | 'undo' | 'shuffle') => {
        if (kind === 'laser') this.playLaserCutscene();
        else if (kind === 'bomb') this.playBombCutscene();
        else if (kind === 'resign') this.playResignCutscene();
        else if (kind === 'freeze') this.playFreezeCutscene();
        else if (kind === 'undo') this.playUndoCutscene();
        else if (kind === 'shuffle') this.useShuffleProp();
      },
      setCombo: (n: number) => {
        this.combo = n;
        this.lastClearTime = this.time.now;
      },
      addEndlessCleared: (n: number) => {
        this.advanceProgress(n);
      },
      triggerChainDemo: () => {
        // Place 3 adjacent bombs + 1 laser on row 4 and tap to test staggered multi-chain detonation!
        const specs: Array<[number, number, SpecialType]> = [
          [4, 3, 'bomb'],
          [4, 4, 'bomb'],
          [4, 5, 'laser'],
        ];
        for (const [r, c, sp] of specs) {
          this.grid[r][c]?.container.destroy();
          this.grid[r][c] = this.createTile(r, c, 'coffee', sp);
        }
        this.handleCellTap(4, 3);
      },
      seedBigGroupDemo: () => {
        // Paint a 10-tile connected coffee cluster to verify >=8 golden breathing glow
        for (let r = 2; r <= 3; r++) {
          for (let c = 2; c <= 6; c++) {
            this.grid[r][c]?.container.destroy();
            this.grid[r][c] = this.createTile(r, c, 'coffee', 'none');
          }
        }
        this.refreshBigGroupHighlight();
        return this.bigGroupTiles.length;
      },
      triggerPunchShake: (px = 4.0) => this.triggerPunchShake(px, 120),
      triggerComboFusionDemo: (kind: 'laser+laser' | 'bomb+bomb' | 'laser+bomb' | 'resign+bomb') => {
        const [s1, s2] = kind.split('+') as [SpecialType, SpecialType];
        this.grid[4][4]?.container.destroy();
        this.grid[4][5]?.container.destroy();
        this.grid[4][4] = this.createTile(4, 4, 'coffee', s1);
        this.grid[4][5] = this.createTile(4, 5, 'fish', s2);
        this.handleCellTap(4, 4);
      },
      triggerFeverDemo: () => this.triggerFeverRampage(),
      triggerDeskSlamDemo: () => this.triggerDeskSlamSave(),
      spawnDemoSpecials: () => {
        const specs: SpecialType[] = ['laser', 'bomb', 'resign'];
        specs.forEach((sp, i) => {
          const old = this.grid[0][i];
          old?.container.destroy();
          this.grid[0][i] = this.createTile(0, i, ALL_COLORS[i], sp);
        });
      },
      findFirstValidMove: () => {
        for (let r = 0; r < ROWS; r++) {
          for (let c = 0; c < COLS; c++) {
            const g = this.findConnectedGroup(r, c);
            if (g.length >= 2) {
              const p = this.cellCenter(r, c);
              return { row: r, col: c, size: g.length, x: p.x, y: p.y };
            }
          }
        }
        return null;
      },
      tapCell: (r: number, c: number) => this.handleCellTap(r, c),
    };
  }
}
