import Phaser from 'phaser';
import { AUDIO_ASSETS } from './audioAssets';
import { getStageConfig, type StageConfig } from './stages';
import { DEFAULT_SETTINGS, type UserSettings } from './storage';
import { createProceduralParticleTextures } from './textures';
import type { GameCallbacks, LockType, SpecialType, TileColor } from './types';

const COLS = 9;
const ROWS = 9;
const COMBO_WINDOW_MS = 3000;
const IDLE_HINT_MS = 3000;
const FREEZE_DURATION_MS = 6000;

const ALL_COLORS: TileColor[] = ['coffee', 'fish', 'leave', 'redbull'];
const TILE_TEXTURES: Record<TileColor, string> = {
  coffee: 'tile_coffee',
  fish: 'tile_fish',
  leave: 'tile_leave',
  redbull: 'tile_redbull',
};
const TILE_TINTS: Record<TileColor, number> = {
  coffee: 0xffb347,
  fish: 0x38bdf8,
  leave: 0x4ade80,
  redbull: 0xfb923c,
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

type DemandKind = 'normal' | 'pancake' | 'deadline' | 'mega';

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
}

export class GameScene extends Phaser.Scene {
  private callbacks!: GameCallbacks;

  // Dynamic layout & Retina DPR metrics
  private viewW = 390;
  private viewH = 844;
  private dpr = 1;
  private bufW = 390;
  private bufH = 844;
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
  private hammerWarnActive = false;
  private bossBrokenUntil = 0;
  private workerCrying = false;
  private bossPhase2 = false;
  private nextDingEventTime = 0;
  private nextBsodEventTime = 0;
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
  private printer!: Phaser.GameObjects.Image;
  private vortex!: Phaser.GameObjects.Image;
  private vortexGlow!: Phaser.GameObjects.Image;
  private vortexParticles!: Phaser.GameObjects.Particles.ParticleEmitter;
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
  private lastSfxTime: Record<string, number> = {};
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
    cam.setViewport(0, 0, bufW, bufH);
    cam.setZoom(dpr);
    cam.setScroll(-(bufW - cssW) / 2, -(bufH - cssH) / 2);
  }

  preload(): void {
    const sprites = [
      'bg_office',
      'boss',
      'boss_pm',
      'boss_hr',
      'boss_client',
      'boss_client_broken',
      'printer',
      'worker',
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

    for (const [key, url] of Object.entries(AUDIO_ASSETS)) {
      this.load.audio(key, url);
    }
  }

  create(): void {
    createProceduralParticleTextures(this);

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
    this.nextChainSkillTime =
      this.stageCfg.chainSkillIntervalMs > 0 ? this.time.now + 4500 : 0;
    this.nextHammerSkillTime =
      this.stageCfg.hammerSkillIntervalMs > 0 ? this.time.now + 7500 : 0;
    this.hammerWarnActive = false;
    this.bossBrokenUntil = 0;
    this.workerCrying = false;
    this.bossPhase2 = false;
    this.nextDingEventTime = this.stageCfg.id === 2 ? this.time.now + 7500 : 0;
    this.nextBsodEventTime = this.stageCfg.id === 3 ? this.time.now + 12000 : 0;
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

    this.officeBg = this.add.image(0, 0, 'bg_office').setDepth(4);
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
    this.warmOverlay.clear();
    switch (this.stageCfg.atmosphere) {
      case 'bsod':
        this.warmOverlay.fillGradientStyle(0x0ea5e9, 0x2563eb, 0x0f172a, 0x1e3a8a, 0.24, 0.26, 0.36, 0.36);
        break;
      case 'deadline':
        this.warmOverlay.fillGradientStyle(0xf97316, 0xdc2626, 0x450a0a, 0x1c1917, 0.24, 0.26, 0.36, 0.36);
        break;
      case 'boss':
        this.warmOverlay.fillGradientStyle(0x9333ea, 0xe11d48, 0x3b0764, 0x1e1b4b, 0.3, 0.32, 0.42, 0.42);
        break;
      case 'ding':
        this.warmOverlay.fillGradientStyle(0x38bdf8, 0xfbbf24, 0x1e293b, 0x1e1b2e, 0.14, 0.14, 0.3, 0.3);
        break;
      default:
        this.warmOverlay.fillGradientStyle(0xfff1d0, 0xfff1d0, 0x1e1b2e, 0x1e1b2e, 0.1, 0.1, 0.28, 0.28);
        break;
    }
    this.warmOverlay.fillRect(0, this.stageTop, this.viewW, this.stageH);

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
    this.frostOverlay.fillStyle(0x38bdf8, 0.22);
    this.frostOverlay.fillRect(0, this.stageTop, this.viewW, this.stageH);
    this.frostOverlay.lineStyle(3, 0xbae6fd, 0.8);
    this.frostOverlay.strokeRect(1.5, this.stageTop + 1.5, this.viewW - 3, this.stageH - 3);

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
    const bossX = printerX - Math.round((this.printer.displayWidth + this.boss.displayWidth) * 0.42);
    this.boss.setPosition(Math.max(42, bossX), this.mezzY + 2);

    const vortexTarget = Math.max(52, Math.min(72, Math.round(this.stageH * 0.28)));
    const vScale = Math.min(vortexTarget / this.vortex.width, vortexTarget / this.vortex.height);
    this.vortex.setScale(vScale).setPosition(this.vortexX, this.vortexY);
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

    if (kind === 'pancake') {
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
      glow = this.add
        .image(x, y, 'pt_glow')
        .setScale((targetSize * 1.8) / 128)
        .setTint(0xef4444)
        .setAlpha(0.68)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(12.5);
      badge = this.add
        .text(x, y - targetSize * 0.58, '5s', {
          fontSize: '10px',
          fontStyle: 'bold',
          color: '#ffffff',
          backgroundColor: '#dc2626',
          padding: { x: 4, y: 1 },
          fontFamily: '-apple-system, PingFang SC, Microsoft YaHei, sans-serif',
          resolution: this.dpr,
        })
        .setOrigin(0.5)
        .setDepth(17);
    } else if (kind === 'mega') {
      const isPhase2Gold = this.stageCfg.isBoss && this.bossPhase2;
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
        .text(x, y - targetSize * 0.58, isPhase2Gold ? '金边终版PRO' : '6连击碎', {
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
    };
    this.demands.push(rec);
    return rec;
  }

  private onSpawnTick(): void {
    if (!this.isStarted || this.isEffectivelyPaused() || this.isEnded || this.hitstopActive) return;
    if (this.time.now < this.freezeEndTime || this.time.now < this.printerJamUntil) return;

    this.spawnDemandFromPrinter();

    if (this.spawnTimer) {
      let progress = 0;
      if (this.stageCfg.mode === 'endless') {
        progress = Math.min(1, this.getElapsedSec() / 180);
      } else {
        progress = Math.min(1, this.cleared / Math.max(1, this.stageCfg.target));
      }
      const baseDelay =
        this.stageCfg.spawnStartMs - progress * (this.stageCfg.spawnStartMs - this.stageCfg.spawnMinMs);
      const isRush = this.time.now < this.rushEndTime;
      const nextDelay = Math.max(220, Math.round(isRush ? baseDelay * 0.5 : baseDelay));
      (this.spawnTimer as unknown as { delay: number }).delay = nextDelay;
    }
  }

  private spawnDemandFromPrinter(): void {
    this.demands = this.demands.filter((d) => !d.dying && d.sprite.active);
    if (this.demands.length >= this.stageCfg.maxDemands) return;

    this.spawnCounter++;

    if (this.time.now >= this.bossBrokenUntil) {
      this.tweens.killTweensOf(this.boss);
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

    if (
      this.stageCfg.megaCrateEvery > 0 &&
      this.spawnCounter % this.stageCfg.megaCrateEvery === 0 &&
      activeMegas < 3
    ) {
      kind = 'mega';
      key = 'obs_mega_crate';
      size = 38;
    } else if (
      this.stageCfg.deadlineBombEvery > 0 &&
      this.spawnCounter % this.stageCfg.deadlineBombEvery === 0 &&
      activeDeadlines < 2 &&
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
    const count = Math.min(Phaser.Math.Between(2, 3), candidates.length);
    this.playSfx('hammer', 0.55, 1.35);
    this.spawnSpeechBubble(this.boss.x, this.boss.y - this.boss.displayHeight - 10, '锁死需求！不准动！', true);
    this.spawnComicPopup(this.viewW / 2, this.boardY + 26, '甲方铁链锁盘！', '#fda4af');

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
          this.shakeCamera(145, 0.0046);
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
      if (this.bossPhase2) {
        this.time.delayedCall(520, () => {
          dropHammerAt(Math.round(this.viewW * 0.56), true);
        });
      }
    });
  }

  private enterBossPhase2(): void {
    if (this.bossPhase2 || !this.stageCfg.isBoss || this.isEnded) return;
    this.bossPhase2 = true;
    this.bossAlertOverlay.clear();
    this.bossAlertOverlay.fillGradientStyle(0xdc2626, 0x991b1b, 0xdc2626, 0x991b1b, 0.42, 0.42, 0.08, 0.08);
    this.bossAlertOverlay.fillRect(0, this.stageTop, this.viewW, this.stageH);
    this.bossAlertOverlay.lineStyle(3, 0xef4444, 0.92);
    this.bossAlertOverlay.strokeRect(1.5, this.stageTop + 1.5, this.viewW - 3, this.stageH - 3);

    this.playSfx('alarm', 0.72, 1.35);
    this.playVoice('voice_client_rage', true);
    this.triggerHaptic('ultimate');
    this.shakeCamera(180, 0.005);
    this.spawnComicPopup(this.viewW / 2, this.stageTop + this.stageH * 0.45, '甲方红温！二阶段狂暴！', '#fca5a5');
    this.spawnSpeechBubble(
      this.boss.x,
      this.boss.y - this.boss.displayHeight - 10,
      '我要五彩斑斓的黑，全部重做！',
      'angry',
      'boss'
    );
    this.scheduleWorkerRetort();
    // Spawn a gold-rimmed mega crate immediately to showcase Phase 2
    this.createDemandBody(
      Math.min(this.viewW - 28, this.mezzW + 46),
      this.mezzY + 24,
      38,
      'obs_mega_crate',
      'mega',
      -0.4,
      0.5,
      true
    );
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
    this.playSfx('alarm', 0.36, 1.4);
    this.playVoice('voice_boss_angry2', false);

    // Top sliding mock "DingTalk 60s voice message" harassment banner
    this.dingBannerContainer?.destroy();
    const bannerY = this.stageTop + 20;
    const c = this.add.container(this.viewW / 2, this.stageTop - 22).setDepth(46);
    const w = Math.min(this.viewW - 36, 250);
    const bg = this.add.graphics();
    bg.fillStyle(0x065f46, 0.94);
    bg.fillRoundedRect(-w / 2, -14, w, 28, 14);
    bg.lineStyle(1.5, 0x34d399, 0.95);
    bg.strokeRoundedRect(-w / 2, -14, w, 28, 14);
    // Voice wave bars
    bg.fillStyle(0xa7f3d0, 1);
    bg.fillRect(-w / 2 + 16, -4, 3, 8);
    bg.fillRect(-w / 2 + 22, -7, 3, 14);
    bg.fillRect(-w / 2 + 28, -5, 3, 10);
    const txt = this.add
      .text(10, 0, '钉钉 · 老板发来 60" 语音  • 未读+2', {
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
          delay: 2400,
          onComplete: () => {
            if (this.dingBannerContainer === c) this.dingBannerContainer = undefined;
            c.destroy();
          },
        });
      },
    });

    const locked = this.lockRandomBoardCells('unread', 2);
    if (locked > 0) {
      this.spawnComicPopup(this.viewW / 2, this.boardY + 26, `未读红点+${locked}！`, '#fda4af');
    }
    this.scheduleWorkerRetort();
  }

  private triggerBsodGlitchEvent(): void {
    if (this.isEnded || this.onHome || this.stageCfg.id !== 3) return;
    this.playBossChargeTell();
    this.playSfx('ice_break', 0.62, 0.85);
    this.playVoice('voice_pm_bsod', false);

    // Classic BSOD glitch flash overlay across upper stage
    this.bsodFlashContainer?.destroy();
    const c = this.add.container(this.viewW / 2, this.stageTop + this.stageH / 2).setDepth(46);
    const bg = this.add.graphics();
    bg.fillStyle(0x0078d7, 0.82);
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
      .text(-this.viewW * 0.32, 16, 'SYSTEM_BSOD: 棋盘已冰封 2 格\nSTOP CODE: OVERTIME_OVERFLOW', {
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

    const frozen = this.lockRandomBoardCells('ice', 2);
    if (frozen > 0) {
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
    if (!this.stageCfg.isBoss || this.isEnded) return;
    this.bossBrokenUntil = this.time.now + 1450;
    this.boss.setTexture('boss_client_broken');
    this.boss.setTintFill(0xffffff);
    this.time.delayedCall(90, () => {
      if (this.boss.active) this.boss.clearTint();
    });

    const origX = this.boss.x;
    this.tweens.killTweensOf(this.boss);
    this.tweens.add({
      targets: this.boss,
      x: origX - 10,
      angle: -14,
      duration: 110,
      yoyo: true,
      ease: 'Cubic.easeOut',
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
    this.playSfx('blast', 0.85, 0.9);
    this.playVoice('voice_hr_deadline', false);
    this.triggerHaptic('bomb');
    this.shakeCamera(140, 0.0042);
    this.spawnExplosionBurst(bx, by, 1.05);
    this.spawnComicPopup(bx, by - 22, '死线爆炸！锁定2格！', '#fca5a5');

    // Shove worker leftward by a dramatic chunk!
    this.workerSlideTargetX = null;
    const wx = this.workerBody.position.x;
    this.matter.body.setPosition(this.workerBody, {
      x: Math.max(this.loseX + 4, wx - 34),
      y: this.workerBody.position.y,
    });

    // Spawn 2 obstacle chain locks on board!
    this.lockRandomBoardCells('chain', 2);
  }

  private spawnExplosionBurst(x: number, y: number, scale = 1): void {
    this.fireEmitter.explode(Math.round(16 * scale), x, y);
    this.smokeEmitter.explode(Math.round(8 * scale), x, y);
    this.spawnRing(x, y, 0xfb923c, 1.35 * scale);

    const burst = this.add
      .image(x, y, 'vfx_explosion_burst')
      .setScale(0.18 * scale)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(44);
    this.tweens.add({
      targets: burst,
      scale: 0.52 * scale,
      alpha: 0,
      angle: Phaser.Math.Between(-25, 25),
      duration: 280,
      ease: 'Cubic.easeOut',
      onComplete: () => burst.destroy(),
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
    const baseY = this.mezzY + 2;
    this.boss.setTint(0xfca5a5);
    this.tweens.killTweensOf(this.boss);
    this.tweens.add({
      targets: this.boss,
      y: baseY - 7,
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
          this.boss.setPosition(this.boss.x, baseY);
          this.boss.setScale(this.bossBaseScale);
          this.boss.setAngle(0);
        }
        onReady?.();
      },
    });
    this.sparkEmitter.setParticleTint(0xef4444);
    this.sparkEmitter.explode(8, this.boss.x + 10, this.boss.y - this.boss.displayHeight * 0.6);
  }

  private playLaserCutscene(): void {
    // Worker leans forward slamming keyboard -> shoots cyan-white laser beam up-stage blowing boss back!
    const wx = this.workerSprite.x;
    const wy = this.workerSprite.y;
    this.playVoice('voice_worker_laser', true);
    this.spawnSpeechBubble(wx, wy - this.workerSprite.displayHeight * 0.68, '摸鱼激光！接招！', 'hype', 'worker');

    this.tweens.killTweensOf(this.workerSprite);
    this.workerSprite.setScale(this.workerBaseScale * 1.16, this.workerBaseScale * 0.86);
    this.tweens.add({
      targets: this.workerSprite,
      angle: { from: 12, to: -6 },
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
    this.sparkEmitter.explode(14, wx + 12, wy - 6);

    const bx = this.boss.x;
    const by = this.boss.y - this.boss.displayHeight * 0.52;
    const beamG = this.add.graphics().setDepth(45).setBlendMode(Phaser.BlendModes.ADD);
    beamG.lineStyle(18, 0x38bdf8, 0.55);
    beamG.lineBetween(wx + 8, wy - 10, bx, by);
    beamG.lineStyle(7, 0xe0f2fe, 0.98);
    beamG.lineBetween(wx + 8, wy - 10, bx, by);
    this.tweens.add({
      targets: beamG,
      alpha: 0,
      duration: 340,
      ease: 'Cubic.easeOut',
      onComplete: () => beamG.destroy(),
    });

    // Blow boss backwards with smoke
    const origX = this.boss.x;
    this.tweens.killTweensOf(this.boss);
    this.boss.setTintFill(0xe0f2fe);
    this.time.delayedCall(90, () => {
      if (this.boss?.active) this.boss.clearTint();
    });
    this.tweens.add({
      targets: this.boss,
      x: Math.max(24, origX - 18),
      angle: -24,
      duration: 130,
      yoyo: true,
      ease: 'Back.easeOut',
      onComplete: () => {
        if (this.boss?.active) this.boss.setAngle(0);
      },
    });
    this.smokeEmitter.explode(10, bx, by);
    this.sparkEmitter.explode(12, bx, by);
  }

  private playBombCutscene(): void {
    // Worker raises glowing bomb, lobs parabola into demand pile -> jumps & spins 360° happily!
    const wx = this.workerSprite.x;
    const wy = this.workerSprite.y;
    const targetX = Phaser.Math.Clamp(this.viewW * 0.72, this.mezzW, this.viewW - 28);
    const targetY = this.floorY - 26;
    this.playVoice('voice_worker_bomb', true);
    this.spawnSpeechBubble(wx, wy - this.workerSprite.displayHeight * 0.68, '吃我一记年假炸弹！', 'hype', 'worker');

    const bombImg = this.add
      .image(wx, wy - 28, 'special_bomb')
      .setScale(0.28)
      .setDepth(46);
    const curve = new Phaser.Curves.QuadraticBezier(
      new Phaser.Math.Vector2(wx, wy - 28),
      new Phaser.Math.Vector2((wx + targetX) / 2, this.stageTop + 16),
      new Phaser.Math.Vector2(targetX, targetY)
    );
    const st = { t: 0 };
    const tmp = new Phaser.Math.Vector2();
    this.tweens.add({
      targets: st,
      t: 1,
      duration: 280,
      ease: 'Quad.easeIn',
      onUpdate: () => {
        curve.getPoint(st.t, tmp);
        bombImg.setPosition(tmp.x, tmp.y);
        bombImg.angle += 18;
      },
      onComplete: () => {
        bombImg.destroy();
        this.spawnExplosionBurst(targetX, targetY, 1.25);
        this.confettiEmitter.explode(18, targetX, targetY);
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
          this.starEmitter.explode(10, this.workerSprite.x, baseY - 14);
        }
      },
    });
  }

  private playResignCutscene(): void {
    // Worker leaps & slaps giant glowing resignation letter onto boss's face -> boss blackened + ??? + printer jams 2s!
    const wx = this.workerSprite.x;
    const wy = this.workerSprite.y;
    const bx = this.boss.x;
    const by = this.boss.y - this.boss.displayHeight * 0.56;
    this.playVoice('voice_worker_resign', true);
    this.spawnSpeechBubble(wx, wy - this.workerSprite.displayHeight * 0.68, '离职信糊你脸上！', 'hype', 'worker');

    // Printer short-circuits and jams for 2 seconds!
    this.printerJamUntil = Math.max(this.printerJamUntil, this.time.now + 2000);

    const letter = this.add
      .image(wx, wy - 20, 'special_resign')
      .setScale(0.22)
      .setDepth(47);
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
      duration: 240,
      ease: 'Cubic.easeIn',
      onUpdate: () => {
        curve.getPoint(st.t, tmp);
        letter.setPosition(tmp.x, tmp.y);
        letter.setScale(Phaser.Math.Linear(0.22, 0.56, st.t));
        letter.angle = Phaser.Math.Linear(-25, 8, st.t);
      },
      onComplete: () => {
        // SLAP onto boss face!
        this.spawnRing(bx, by, 0xc084fc, 1.5);
        this.sparkEmitter.setParticleTint(0xfef08a);
        this.sparkEmitter.explode(16, bx, by);
        this.smokeEmitter.explode(12, bx, by - 8);
        this.boss.setTint(0x475569);
        this.tweens.killTweensOf(this.boss);
        this.boss.setAngle(-12);

        const qm = this.add
          .text(bx, this.boss.y - this.boss.displayHeight - 10, '???', {
            fontSize: '20px',
            fontStyle: 'bold',
            color: '#fef08a',
            stroke: '#1e1b4b',
            strokeThickness: 5,
            fontFamily: '-apple-system, PingFang SC, Microsoft YaHei, sans-serif',
            resolution: this.dpr,
          })
          .setOrigin(0.5)
          .setDepth(48);

        // Printer sparks & jams
        this.sparkEmitter.setParticleTint(0x38bdf8);
        this.sparkEmitter.explode(12, this.printer.x, this.printer.y - 24);
        this.smokeEmitter.explode(10, this.printer.x, this.printer.y - 26);
        this.spawnComicPopup(this.printer.x, this.printer.y - 42, '打印机短路停机2秒！', '#e9d5ff');

        // Boss begs after 550ms
        this.time.delayedCall(550, () => {
          if (this.isEnded || this.onHome) return;
          const begVoice =
            this.stageCfg.bossSprite === 'boss_pm'
              ? 'voice_pm_beg'
              : this.stageCfg.bossSprite === 'boss_hr'
                ? 'voice_hr_beg'
                : this.pickNonRepeatVoice('bossBeg', VOICE_POOLS.bossBeg);
          this.playVoice(begVoice, false);
          this.spawnSpeechBubble(
            this.boss.x,
            this.boss.y - this.boss.displayHeight - 10,
            '别走啊！工资好商量！',
            'angry',
            'boss'
          );
        });

        // Letter slowly slides off & boss recovers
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
            this.boss.setAngle(0);
          }
        });
      },
    });
  }

  private playFreezeCutscene(): void {
    // Worker throws glowing leave slip -> boss frozen inside ice block shivering!
    const wx = this.workerSprite.x;
    const wy = this.workerSprite.y;
    const bx = this.boss.x;
    const by = this.boss.y - this.boss.displayHeight * 0.5;
    this.playVoice('voice_worker_freeze', true);
    this.spawnSpeechBubble(wx, wy - this.workerSprite.displayHeight * 0.68, '假条已批，先冻会儿！', 'hype', 'worker');

    const slip = this.add.image(wx, wy - 18, 'tile_leave').setScale(0.28).setDepth(46);
    this.tweens.add({
      targets: slip,
      x: bx,
      y: by,
      angle: 360,
      duration: 240,
      ease: 'Quad.easeOut',
      onComplete: () => {
        slip.destroy();
        this.shardEmitter.setParticleTint(0x7dd3fc);
        this.shardEmitter.explode(18, bx, by);
        this.shardEmitter.explode(12, this.printer.x, this.printer.y - 24);

        // Translucent ice cube around boss
        this.bossIceBox?.destroy();
        const ice = this.add.graphics().setDepth(15);
        const bw = this.boss.displayWidth + 14;
        const bh = this.boss.displayHeight + 10;
        ice.fillStyle(0x7dd3fc, 0.36);
        ice.fillRoundedRect(bx - bw / 2, this.boss.y - bh + 2, bw, bh, 8);
        ice.lineStyle(2, 0xe0f2fe, 0.9);
        ice.strokeRoundedRect(bx - bw / 2, this.boss.y - bh + 2, bw, bh, 8);
        this.bossIceBox = ice;

        // Boss shivers inside ice
        const origX = this.boss.x;
        this.tweens.add({
          targets: [this.boss, ice],
          x: '+=2.5',
          duration: 55,
          yoyo: true,
          repeat: 14,
          onComplete: () => {
            if (this.boss?.active) this.boss.x = origX;
          },
        });

        this.time.delayedCall(650, () => {
          if (this.isEnded || this.onHome) return;
          this.playVoice('voice_boss_frozen', false);
          this.spawnSpeechBubble(bx, this.boss.y - this.boss.displayHeight - 10, '好冷啊，谁批的假条！', 'angry', 'boss');
        });
      },
    });
  }

  private playUndoCutscene(): void {
    // "你撤回了一条加班消息" grey banner + 3~4 demands fly backwards into printer + boss jumps & slams printer!
    this.playSfx('undo', 0.85, 1.0);
    this.playVoice('voice_worker_undo', true);

    const bannerY = this.stageTop + 26;
    const banner = this.add.container(this.viewW / 2, bannerY).setDepth(47);
    const txt = this.add
      .text(0, 0, '你撤回了一条加班消息', {
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#e2e8f0',
        fontFamily: '-apple-system, PingFang SC, Microsoft YaHei, sans-serif',
        resolution: this.dpr,
      })
      .setOrigin(0.5);
    const bw = txt.width + 24;
    const bg = this.add.graphics();
    bg.fillStyle(0x0f172a, 0.84);
    bg.fillRoundedRect(-bw / 2, -12, bw, 24, 12);
    bg.lineStyle(1, 0x94a3b8, 0.55);
    bg.strokeRoundedRect(-bw / 2, -12, bw, 24, 12);
    banner.add([bg, txt]);
    banner.setScale(0.7).setAlpha(0);
    this.tweens.add({
      targets: banner,
      scale: 1,
      alpha: 1,
      duration: 140,
      ease: 'Back.easeOut',
      onComplete: () => {
        this.tweens.add({
          targets: banner,
          alpha: 0,
          y: bannerY - 12,
          duration: 300,
          delay: 1200,
          onComplete: () => banner.destroy(),
        });
      },
    });

    // Pull 3~4 active demands flying backwards into printer nozzle!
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
          this.sparkEmitter.explode(4, nozzleX, nozzleY);
        },
      });
    }

    // Boss jumps angrily & slaps printer
    this.time.delayedCall(280, () => {
      if (this.isEnded || this.onHome) return;
      const baseY = this.mezzY + 2;
      this.tweens.add({
        targets: this.boss,
        y: baseY - 10,
        angle: 10,
        duration: 85,
        yoyo: true,
        repeat: 2,
        onComplete: () => {
          if (this.boss?.active) {
            this.boss.y = baseY;
            this.boss.setAngle(0);
          }
        },
      });
      this.smokeEmitter.explode(8, this.printer.x, this.printer.y - 24);
      this.playVoice('voice_boss_undo', false);
      this.spawnSpeechBubble(
        this.boss.x,
        this.boss.y - this.boss.displayHeight - 10,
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
        const color = Phaser.Utils.Array.GetRandom(palette);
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
    } else if (this.stageCfg.iceLockCount > 0) {
      this.seedInitialLocks('ice', this.stageCfg.iceLockCount);
    }

    if (!this.hasValidMoves()) {
      this.shuffleBoard(true);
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

    for (const t of hitSet) {
      const pos = this.cellCenter(t.row, t.col);
      t.lockHp--;
      if (t.lockHp > 0) {
        // 2-HP Ice lock cracked!
        this.playSfx('ice_break', 0.55, 1.18);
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
        } else if (prev === 'chain') {
          this.playSfx('unlock', 0.72, 0.96);
          this.sparkEmitter.setParticleTint(0xfbbf24);
          this.sparkEmitter.explode(10, pos.x, pos.y);
        } else {
          this.playSfx('unlock', 0.72, 1.06);
          this.sparkEmitter.setParticleTint(0xf87171);
          this.sparkEmitter.explode(8, pos.x, pos.y);
        }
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
    return this.isPaused || this.settingsPaused;
  }

  private bindInput(): void {
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (!this.isStarted || this.isEffectivelyPaused() || this.isEnded || this.onHome) return;
      this.unlockAudioContext();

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
    this.tweens.killTweensOf(this.boss);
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

      this.playSfx('blast', 0.65, 1.2);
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

    // Shockwave blows boss back + fire puff on boss head
    const origX = this.boss.x;
    this.tweens.killTweensOf(this.boss);
    this.boss.setTint(0xfca5a5);
    this.fireEmitter.explode(10, this.boss.x, this.boss.y - this.boss.displayHeight * 0.85);
    this.tweens.add({
      targets: this.boss,
      x: Math.max(24, origX - 14),
      angle: -16,
      duration: 120,
      yoyo: true,
      ease: 'Back.easeOut',
      onComplete: () => {
        if (this.boss?.active) {
          this.boss.clearTint();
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
    }
    this.lastClearTime = now;
    if (this.combo > this.maxCombo) this.maxCombo = this.combo;
  }

  private executeNormalClear(group: BoardTile[], tapR: number, tapC: number): void {
    this.bumpCombo();
    const isFever = this.combo >= 5;
    const isHeavy = group.length >= 6;

    // 10-step xylophone combo scale (pop_1..pop_10 MAX chord at natural 1.0 pitch)
    const popStep = Math.min(Math.max(this.combo, 1), 10);
    this.playSfx(`pop_${popStep}`, 0.76, 1.0);

    // Damage orthogonally adjacent locks BEFORE removing cells
    this.damageAdjacentLocks(group);

    const color = group[0].color;
    const tint = TILE_TINTS[color];
    const spawnSpecial: SpecialType =
      group.length >= 9
        ? 'resign'
        : group.length >= 7
          ? 'bomb'
          : group.length >= 5
            ? 'laser'
            : 'none';

    let cx = 0;
    let cy = 0;
    for (const t of group) {
      const pos = this.cellCenter(t.row, t.col);
      cx += pos.x;
      cy += pos.y;
      this.grid[t.row][t.col] = null;
      this.popTileVisual(t, tint);
    }
    cx /= group.length;
    cy /= group.length;

    if (spawnSpecial !== 'none') {
      this.playSfx('powerup', 0.78, 1.0);
      const specialTile = this.createTile(tapR, tapC, color, spawnSpecial);
      specialTile.container.setScale(0.25);
      this.grid[tapR][tapC] = specialTile;
      this.tweens.add({
        targets: specialTile.container,
        scale: 1,
        duration: 210,
        ease: 'Back.easeOut',
      });
      const ringTint =
        spawnSpecial === 'laser' ? 0x38bdf8 : spawnSpecial === 'bomb' ? 0xfbbf24 : 0xc084fc;
      this.spawnRing(this.cellCenter(tapR, tapC).x, this.cellCenter(tapR, tapC).y, ringTint, 1.15);
    }

    if (isHeavy || isFever) {
      if (isHeavy) {
        this.shakeCamera(95, 0.0022);
        this.spawnRing(cx, cy, tint, 1.55);
        const label =
          group.length >= 9
            ? '离职信就绪！'
            : group.length >= 7
              ? `${group.length}连大消除！`
              : Phaser.Utils.Array.GetRandom(COMIC_WORDS);
        this.spawnComicPopup(cx, cy - 12, label, '#fef08a');
        if (this.stageCfg.isBoss) {
          this.triggerBossBrokenStance();
        } else {
          this.triggerBigClearBanter();
        }
      }
      this.triggerHaptic('combo5plus');
    } else if (group.length >= 5 || this.combo >= 5) {
      this.triggerHaptic('combo5plus');
    } else if (group.length >= 3 || this.combo >= 3) {
      this.triggerHaptic('combo34');
    } else {
      this.triggerHaptic('small');
    }

    const baseOrbs = group.length >= 7 ? 3 : group.length >= 4 ? 2 : 1;
    const orbCount = Math.min(4, baseOrbs + (isFever ? 1 : 0));
    this.fireBezierOrbs(
      cx,
      cy,
      isFever ? 0xfbbf24 : tint,
      orbCount,
      group.length + (isFever ? 2 : 0),
      isHeavy
    );

    this.advanceProgress(group.length);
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

    this.playSfx('resign', 0.88, 1.0);
    this.triggerHaptic('ultimate');
    this.shakeCamera(145, 0.0046);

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

    this.fireBezierOrbs(originPos.x, originPos.y, 0xc084fc, 4, targets.length, true);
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
    const extraLasers: number[] = [];
    const extraBombs: [number, number][] = [];

    while (queue.length > 0) {
      const t = queue.shift()!;
      if (t.row === originR && t.col === originC) continue;
      if (t.special === 'laser') {
        extraLasers.push(t.row);
        for (const rt of this.collectRowTiles(t.row)) {
          if (!finalSet.has(rt)) {
            finalSet.add(rt);
            queue.push(rt);
          }
        }
      } else if (t.special === 'bomb') {
        extraBombs.push([t.row, t.col]);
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
      this.playSfx('laser', 0.85, Phaser.Math.FloatBetween(0.96, 1.04));
      this.triggerHaptic('laser');
      this.spawnLaserBeam(originR);
      this.shakeCamera(115, 0.0034);
      this.spawnRing(originPos.x, originPos.y, 0x38bdf8, 1.75);
      this.playLaserCutscene();
    } else if (kind === 'undo') {
      this.triggerHaptic('bomb');
      this.shakeCamera(115, 0.0032);
      this.spawnRing(originPos.x, originPos.y, 0x38bdf8, 1.6);
      this.confettiEmitter.explode(18, originPos.x, originPos.y);
      this.playUndoCutscene();
    } else {
      this.playSfx('blast', 0.84, Phaser.Math.FloatBetween(0.95, 1.05));
      this.triggerHaptic('bomb');
      this.shakeCamera(125, 0.0038);
      this.spawnExplosionBurst(originPos.x, originPos.y, 1.15);
      this.confettiEmitter.explode(24, originPos.x, originPos.y);
      this.playBombCutscene();
    }

    if (this.stageCfg.isBoss) {
      this.triggerBossBrokenStance();
    }

    for (const r of extraLasers) this.spawnLaserBeam(r);
    for (const [br, bc] of extraBombs) {
      const bp = this.cellCenter(br, bc);
      this.spawnExplosionBurst(bp.x, bp.y, 0.9);
      this.confettiEmitter.explode(14, bp.x, bp.y);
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

    this.fireBezierOrbs(
      originPos.x,
      originPos.y,
      kind === 'laser' ? 0x38bdf8 : 0xfbbf24,
      3,
      tiles.length,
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
    const beam = this.add
      .image(this.viewW / 2, y, 'laser_beam')
      .setDisplaySize(this.viewW, this.cellSize * 1.15)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(44);
    this.tweens.add({
      targets: beam,
      scaleY: 0.05,
      alpha: 0,
      duration: 260,
      ease: 'Cubic.easeOut',
      onComplete: () => beam.destroy(),
    });

    for (let c = 0; c < COLS; c++) {
      const p = this.cellCenter(row, c);
      this.sparkEmitter.setParticleTint(0x7dd3fc);
      this.sparkEmitter.explode(4, p.x, p.y);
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

  private shakeCamera(duration: number, intensity: number): void {
    if (!this.settings.screenShakeEnabled) return;
    this.cameras.main.shake(duration, intensity);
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

  private triggerHaptic(tier: HapticTier, dirX = 0, dirY = 1): void {
    // 6-tier vibration curves (Android) + universal iOS Hitstop & directional board recoil
    switch (tier) {
      case 'small':
        // Ordinary small match: no buzz, subtle crisp board recoil only
        this.applyBoardRecoil(0, 1.8, 90);
        break;
      case 'combo34':
        this.vibrate(15);
        this.applyBoardRecoil(dirX * 1.2, dirY * 2.8, 110);
        break;
      case 'combo5plus':
        this.vibrate([18, 25, 28]);
        this.triggerHitstop(16);
        this.applyBoardRecoil(dirX * 2, dirY * 4.2, 130);
        break;
      case 'laser':
        this.vibrate([15, 20, 15, 20, 35]);
        this.triggerHitstop(20);
        this.applyBoardRecoil(4.5, 1.5, 145);
        break;
      case 'bomb':
        this.vibrate([35, 30, 55]);
        this.triggerHitstop(28);
        this.applyBoardRecoil(dirX * 2.5, 5.5, 160);
        break;
      case 'ultimate':
        this.vibrate([45, 25, 30, 25, 70]);
        this.triggerHitstop(38);
        this.applyBoardRecoil(dirX * 3.5, 7.2, 185);
        break;
    }
  }

  private applyBoardRecoil(dx: number, dy: number, duration: number): void {
    if (!this.boardLayer || !this.boardLayer.active) return;
    this.tweens.killTweensOf(this.boardLayer);
    this.boardLayer.setPosition(dx, dy);
    this.tweens.add({
      targets: this.boardLayer,
      x: 0,
      y: 0,
      duration,
      ease: 'Back.easeOut',
    });
  }

  private fireBezierOrbs(
    startX: number,
    startY: number,
    tint: number,
    count: number,
    power: number,
    isHeavy: boolean
  ): void {
    this.playSfx('whoosh', 0.36, Phaser.Math.FloatBetween(0.98, 1.14));

    for (let i = 0; i < count; i++) {
      this.time.delayedCall(i * 22, () => {
        if (this.isEnded) return;
        const target = this.pickDemandTarget(isHeavy);
        const endX = target ? target.sprite.x : Phaser.Math.Between(Math.round(this.viewW * 0.54), this.viewW - 22);
        const endY = target ? target.sprite.y : Phaser.Math.Between(this.mezzY + 24, this.floorY - 16);

        const ctrlX = (startX + endX) / 2 + Phaser.Math.Between(-72, 72) * (i % 2 === 0 ? 1 : -1);
        const ctrlY = Math.min(startY, endY) - Phaser.Math.Between(24, 68);

        const curve = new Phaser.Curves.QuadraticBezier(
          new Phaser.Math.Vector2(startX, startY),
          new Phaser.Math.Vector2(Phaser.Math.Clamp(ctrlX, 24, this.viewW - 24), ctrlY),
          new Phaser.Math.Vector2(endX, endY)
        );

        // Kenney pt_flare glowing energy core + pt_spark trail
        const orb = this.add
          .image(startX, startY, 'pt_flare')
          .setScale(isHeavy ? 0.36 : 0.28)
          .setTint(tint)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(46);

        const trail = this.add
          .particles(0, 0, 'pt_spark', {
            speed: { min: 8, max: 30 },
            scale: { start: 0.24, end: 0 },
            alpha: { start: 0.9, end: 0 },
            lifespan: 160,
            frequency: 14,
            tint,
            blendMode: 'ADD',
            follow: orb,
          })
          .setDepth(45);

        const state = { t: 0 };
        const tmp = new Phaser.Math.Vector2();
        const flyMs = Math.min(230, 170 + i * 20);
        this.tweens.add({
          targets: state,
          t: 1,
          duration: flyMs,
          ease: 'Cubic.easeInOut',
          onUpdate: () => {
            curve.getPoint(state.t, tmp);
            orb.setPosition(tmp.x, tmp.y);
            orb.angle += 12;
          },
          onComplete: () => {
            orb.destroy();
            trail.stop();
            this.time.delayedCall(170, () => trail.destroy());
            this.onOrbImpactUpperStage(endX, endY, tint, target, power, isHeavy);
          },
        });
      });
    }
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

  private onOrbImpactUpperStage(
    x: number,
    y: number,
    tint: number,
    target: DemandBody | null,
    power: number,
    isHeavy: boolean
  ): void {
    if (this.isEnded) return;

    const victim = target && !target.dying && target.sprite.active ? target : this.pickDemandTarget(isHeavy);

    if (victim && victim.kind === 'mega' && !isHeavy) {
      this.playSfx('invalid', 0.68, 1.32);
      this.sparkEmitter.setParticleTint(0xfef08a);
      this.sparkEmitter.explode(10, victim.sprite.x, victim.sprite.y);
      victim.sprite.setTintFill(0xffffff);
      this.time.delayedCall(75, () => {
        if (victim.sprite.active) victim.sprite.clearTint();
      });
      this.spawnComicPopup(victim.sprite.x, victim.sprite.y - 24, '需6连消或炸弹击碎！', '#fda4af');
      this.queueWorkerSlideRight(12);
      return;
    }

    this.playSfx('hit', 0.62, Phaser.Math.FloatBetween(0.92, 1.14));
    const impactX = victim ? victim.sprite.x : x;
    const impactY = victim ? victim.sprite.y : y;
    this.starEmitter.setParticleTint(tint);
    this.starEmitter.explode(power >= 4 ? 10 : 6, impactX, impactY);
    this.sparkEmitter.setParticleTint(tint);
    this.sparkEmitter.explode(power >= 4 ? 12 : 8, impactX, impactY);
    this.confettiEmitter.explode(power >= 4 ? 10 : 6, impactX, impactY);
    this.spawnRing(impactX, impactY, tint, power >= 6 ? 1.4 : power >= 4 ? 1.1 : 0.8);

    const splashRadius = power >= 9 || isHeavy ? 82 : power >= 4 ? 56 : 32;
    const maxTargets = power >= 9 ? 5 : power >= 6 ? 4 : power >= 4 ? 3 : 2;

    const hitOne = (d: DemandBody): boolean => {
      if (d.kind === 'mega') {
        if (!isHeavy) return false;
        this.playSfx('blast', 0.85, 1.05);
        this.triggerHitstop(22);
        this.shakeCamera(125, 0.0038);
        this.spawnExplosionBurst(d.sprite.x, d.sprite.y, 1.15);
        this.confettiEmitter.explode(24, d.sprite.x, d.sprite.y);
        this.spawnComicPopup(d.sprite.x, d.sprite.y - 18, '终版粉碎！', '#fde047');
        this.destroyDemandWithJuice(d);
        return true;
      }
      if (d.kind === 'deadline') {
        this.spawnComicPopup(d.sprite.x, d.sprite.y - 18, '拆弹成功！', '#86efac');
        this.destroyDemandWithJuice(d);
        return true;
      }
      if (d.kind === 'pancake' && !isHeavy && d.hp > 1) {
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
    if (victim && hitOne(victim)) {
      blastedSet.add(victim);
    }

    const nearby = this.demands
      .filter((d) => !d.dying && d.sprite.active && !blastedSet.has(d))
      .map((d) => ({
        d,
        dist: Phaser.Math.Distance.Between(impactX, impactY, d.sprite.x, d.sprite.y),
      }))
      .filter((item) => item.dist <= splashRadius)
      .sort((a, b) => a.dist - b.dist);

    for (const item of nearby) {
      if (blastedSet.size >= maxTargets) break;
      if (item.d.kind === 'mega' && !isHeavy) continue;
      if (hitOne(item.d)) blastedSet.add(item.d);
    }

    const nudge = Math.min(24 + power * 1.7, 42);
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

    sp.setTintFill(0xffffff);
    sp.setSensor(true);
    sp.setVelocity(Phaser.Math.FloatBetween(-2.2, 4.4), Phaser.Math.FloatBetween(-7.0, -4.4));
    sp.setAngularVelocity(Phaser.Math.FloatBetween(-0.3, 0.3));

    this.time.delayedCall(70, () => {
      if (!sp.active) return;
      sp.clearTint();
      this.tweens.add({
        targets: sp,
        alpha: 0,
        scaleX: sp.scaleX * 0.35,
        scaleY: sp.scaleY * 0.35,
        duration: 190,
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
      this.callbacks?.onToast('暂无可消除，自动换个工位！');
      this.shuffleBoard(false);
    }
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
  }

  private advanceProgress(amount: number): void {
    if (this.stageCfg.mode === 'endless') {
      const prev = this.cleared;
      this.cleared += amount;
      if (prev < 60 && this.cleared >= 60) {
        this.callbacks?.onToast('难度升级！续命红牛加入棋盘！');
      }
      this.emitHud();
      return;
    }
    this.cleared = Math.min(this.stageCfg.target, this.cleared + amount);
    if (this.stageCfg.isBoss && !this.bossPhase2 && this.cleared >= this.stageCfg.target * 0.5) {
      this.enterBossPhase2();
    }
    this.emitHud();
    if (this.cleared >= this.stageCfg.target && !this.isEnded) {
      this.triggerVictory();
    }
  }

  private getElapsedSec(): number {
    return Math.max(1, Math.round((this.time.now - this.startTime - this.pausedAccumMs) / 1000));
  }

  private triggerVictory(): void {
    this.isEnded = true;
    this.spawnTimer?.remove();
    this.leftDangerGlow.setAlpha(0);
    this.suctionG.clear();
    this.callbacks?.onRushUpdate(false);
    this.clearIdleHint();
    // Keep BGM looping seamlessly across stages (don't reset climax intro on Next Stage!)

    this.playSfx('win', 0.85, 1.0);
    this.playVoice('voice_worker_win', true);
    this.vibrate([25, 40, 35, 40, 50]);

    for (const d of this.demands) {
      if (!d.dying && d.sprite.active) {
        this.destroyDemandWithJuice(d);
      }
    }

    // Victory finale: blast the stage boss spinning head-over-heels off-screen!
    if (this.stageCfg.isBoss) {
      this.boss.setTexture('boss_client_broken');
    }
    this.spawnExplosionBurst(this.boss.x, this.boss.y - 30, 1.35);
    this.tweens.add({
      targets: this.boss,
      x: this.viewW + 120,
      y: this.stageTop - 80,
      angle: 720,
      scale: 0.2,
      duration: 720,
      ease: 'Cubic.easeIn',
    });

    this.workerSprite.setTexture('worker');
    this.tweens.add({
      targets: this.workerSprite,
      y: this.workerSprite.y - 16,
      duration: 180,
      yoyo: true,
      repeat: 2,
      ease: 'Sine.easeOut',
    });

    this.confettiEmitter.explode(44, this.viewW * 0.25, this.stageBottom - 40);
    this.confettiEmitter.explode(44, this.viewW * 0.75, this.stageBottom - 40);
    this.time.delayedCall(300, () => {
      this.confettiEmitter.explode(50, this.viewW * 0.5, this.stageBottom - 60);
    });

    const elapsedSec = this.getElapsedSec();
    const [s3, s2] = this.stageCfg.starThresholdsSec;
    const stars = elapsedSec <= s3 ? 3 : elapsedSec <= s2 ? 2 : 1;

    this.time.delayedCall(620, () => {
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
    if (this.isEnded) return;
    this.isEnded = true;
    this.spawnTimer?.remove();
    this.suctionG.clear();
    this.callbacks?.onRushUpdate(false);
    this.clearIdleHint();
    this.stopBgm();

    this.playSfx('lose', 0.82, 1.0);
    this.shakeCamera(150, 0.0048);
    this.vibrate([45, 35, 65]);

    this.workerSprite.setTexture('worker_cry');
    this.tweens.add({
      targets: this.workerSprite,
      x: this.vortexX,
      y: this.vortexY,
      angle: 540,
      scale: 0.08,
      alpha: 0,
      duration: 540,
      ease: 'Cubic.easeIn',
    });

    const elapsedSec = this.getElapsedSec();
    const isNewRecord = this.stageCfg.mode === 'endless' && this.cleared > this.bestEndless;
    if (isNewRecord) this.bestEndless = this.cleared;

    this.time.delayedCall(600, () => {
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
    this.vortex.angle += this.isEffectivelyPaused() ? 0 : 1.9;
    this.vortexGlow.setAlpha(0.62 + Math.sin(time * 0.006) * 0.18);

    if (this.stageCfg.isBoss) {
      this.bossAlertOverlay.setAlpha(0.55 + Math.sin(time * 0.006) * 0.35);
      // Restore normal boss_client sprite after break-stance expires
      if (this.bossBrokenUntil > 0 && time >= this.bossBrokenUntil && !this.isEnded) {
        this.bossBrokenUntil = 0;
        this.boss.setTexture('boss_client');
      }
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

    if (!this.isStarted || this.isEffectivelyPaused() || this.isEnded || this.hitstopActive) return;

    // 1. Combo bar decay
    if (this.combo > 0) {
      const elapsed = time - this.lastClearTime;
      const ratio = Math.max(0, 1 - elapsed / COMBO_WINDOW_MS);
      if (ratio <= 0) {
        this.combo = 0;
        this.callbacks?.onComboUpdate({ combo: 0, ratio: 0, fever: false });
      } else {
        this.callbacks?.onComboUpdate({ combo: this.combo, ratio, fever: this.combo >= 5 });
      }
    }

    // 2. Stage 3 / Endless periodic Rush ("催命连发！") + Stage 2 Ding / Stage 3 BSOD events
    const isFrozen = time < this.freezeEndTime;
    if (this.stageCfg.id === 2 && !isFrozen && this.nextDingEventTime > 0 && time >= this.nextDingEventTime) {
      this.nextDingEventTime = time + 11000;
      this.triggerDingHarassment();
    }
    if (this.stageCfg.id === 3 && !isFrozen && this.nextBsodEventTime > 0 && time >= this.nextBsodEventTime) {
      this.nextBsodEventTime = time + 12000;
      this.triggerBsodGlitchEvent();
    }
    if (this.stageCfg.rushIntervalMs > 0 && time >= this.freezeEndTime) {
      if (!this.rushActive && this.nextRushTime > 0 && time >= this.nextRushTime) {
        this.rushActive = true;
        this.rushEndTime = time + this.stageCfg.rushDurationMs;
        this.nextRushTime = this.rushEndTime + this.stageCfg.rushIntervalMs;
        this.callbacks?.onRushUpdate(true);
        this.playBossChargeTell();
        this.playSfx('alarm', 0.42, 1.25);
        if (this.stageCfg.id === 3) {
          this.playVoice('voice_pm_rush', false);
        }
      } else if (this.rushActive && time >= this.rushEndTime) {
        this.rushActive = false;
        this.callbacks?.onRushUpdate(false);
      }
    }

    // 3. Stage 5 BOSS active skills (Chain Lock & Hammer Slam)
    if (this.stageCfg.isBoss && !isFrozen) {
      if (this.nextChainSkillTime > 0 && time >= this.nextChainSkillTime) {
        this.nextChainSkillTime = time + this.stageCfg.chainSkillIntervalMs;
        this.triggerBossChainSkill();
      }
      if (this.nextHammerSkillTime > 0 && time >= this.nextHammerSkillTime) {
        this.nextHammerSkillTime = time + this.stageCfg.hammerSkillIntervalMs;
        this.triggerBossHammerSkill();
      }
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
          d.badge?.setText(`${sec}s`);
          this.playSfx('tick', 0.55, 1.0 + (5 - sec) * 0.08);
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
      this.boss.clearTint();
      this.printer.clearTint();
      this.bossIceBox?.destroy();
      this.bossIceBox = undefined;
      this.frostOverlay.setAlpha(0);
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
        this.matter.body.applyForce(
          body,
          { x: d.sprite.x, y: d.sprite.y },
          { x: -this.stageCfg.pushForce, y: 0 }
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

    // 8. Danger feedback, worker_cry swap & vortex suction wind lines
    const dangerStart = this.loseX + Math.round(this.viewW * 0.28);
    this.dangerLevel = Phaser.Math.Clamp((dangerStart - curWx) / (dangerStart - this.loseX), 0, 1);

    if (this.dangerLevel > 0.5 && !this.workerCrying) {
      this.workerCrying = true;
      this.workerSprite.setTexture('worker_cry');
    } else if (this.dangerLevel <= 0.45 && this.workerCrying) {
      this.workerCrying = false;
      this.workerSprite.setTexture('worker');
    }

    const jitterX =
      this.dangerLevel > 0.05
        ? Math.sin(time * (0.02 + this.dangerLevel * 0.035)) * this.dangerLevel * 1.5
        : 0;
    const jitterAngle =
      this.dangerLevel > 0.05
        ? Math.cos(time * (0.018 + this.dangerLevel * 0.03)) * this.dangerLevel * 2.8
        : 0;

    this.workerSprite.setPosition(this.workerBody.position.x + jitterX, this.workerBody.position.y);
    this.workerSprite.setAngle(jitterAngle);

    // Draw purple vortex suction airflow streaks when worker is in danger
    this.suctionG.clear();
    if (this.dangerLevel > 0.35) {
      const lines = 4;
      for (let i = 0; i < lines; i++) {
        const phase = ((time * 0.0028 + i * 0.25) % 1);
        const sx = Phaser.Math.Linear(this.workerSprite.x - 6, this.vortexX + 10, phase);
        const sy = this.workerSprite.y - 16 + i * 10 + Math.sin(phase * Math.PI) * -6;
        const ex = Phaser.Math.Linear(this.workerSprite.x - 6, this.vortexX + 10, Math.min(1, phase + 0.22));
        const ey = Phaser.Math.Linear(sy, this.vortexY, 0.35);
        this.suctionG.lineStyle(2, 0xc084fc, (1 - phase) * this.dangerLevel * 0.85);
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
      const hpRatio = Math.max(0, (this.stageCfg.target - this.cleared) / this.stageCfg.target);
      if (hpRatio <= 0.5) {
        const rageT = Phaser.Math.Clamp((0.5 - hpRatio) / 0.5, 0, 1);
        target = Math.max(target, 1.08 + rageT * 0.04);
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
    // Reuse persistent BGM across stages so climax groove never resets to intro
    if (persistentBgmSound && persistentBgmSound.manager === this.sound) {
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
    }
    if (this.bgmSound && this.bgmSound.isPlaying) {
      this.syncBgmVolume();
      return;
    }
    try {
      if (this.cache.audio.exists('bgm')) {
        this.bgmRateCurrent = 1.0;
        this.bgmDuckCurrent = this.activeVoice?.isPlaying ? 0.35 : 1.0;
        const vol = 0.3 * this.settings.bgmVolume * this.bgmDuckCurrent;
        this.bgmSound = this.sound.add('bgm', { loop: true, volume: vol, rate: this.bgmRateCurrent });
        persistentBgmSound = this.bgmSound;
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
    this.callbacks?.onToast('工位已重排！');
    this.playVoice('voice_worker_shuffle', true);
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
      '请假半天！老板冻结6秒',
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
    this.callbacks?.onHudUpdate({
      stageId: this.stageCfg.id,
      mode: this.stageCfg.mode,
      stageTitle: this.stageCfg.shortTitle,
      isBoss: this.stageCfg.isBoss,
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

  private playVoice(key: string, forceManual = false): void {
    if (this.muted || !this.settings.voiceEnabled) return;
    const now = this.time.now;
    if (forceManual) {
      if (now - this.lastManualVoiceTime < 600) return;
      this.lastManualVoiceTime = now;
    } else {
      if (now - this.lastAutoVoiceTime < 4800) return;
      this.lastAutoVoiceTime = now;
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
    const vol = kind === 'ui_confirm' ? 0.74 : kind === 'ui_click' ? 0.64 : 0.68;
    this.playSfx(kind, vol, 1.0);
  }

  private playSfx(key: string, volume = 0.7, rate = 1.0): void {
    if (this.muted || !this.settings.sfxEnabled || this.settings.sfxVolume <= 0) return;
    if (!this.cache?.audio || !this.sound) return;
    const throttleKey = key.startsWith('pop_') ? 'pop' : key;
    if (
      throttleKey === 'pop' ||
      throttleKey === 'hit' ||
      throttleKey === 'whoosh' ||
      throttleKey === 'printer' ||
      throttleKey === 'tick'
    ) {
      const now = this.time.now;
      if (now - (this.lastSfxTime[throttleKey] ?? -999) < 45) return;
      this.lastSfxTime[throttleKey] = now;
    }
    try {
      if (this.cache.audio.exists(key)) {
        this.sound.play(key, { volume: Math.min(1, volume * this.settings.sfxVolume), rate });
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
          bossPhase2: this.bossPhase2,
          audioPrewarmed: this.audioPrewarmed,
          combo: this.combo,
          dangerLevel: Number(this.dangerLevel.toFixed(3)),
          bgmRate: Number(this.bgmRateCurrent.toFixed(3)),
          bgmDuck: Number(this.bgmDuckCurrent.toFixed(3)),
          bgmPlaying: Boolean(this.bgmSound?.isPlaying),
          charPositions: {
            boss: { x: Math.round(this.boss.x), y: Math.round(this.boss.y - this.boss.displayHeight * 0.5) },
            printer: { x: Math.round(this.printer.x), y: Math.round(this.printer.y - this.printer.displayHeight * 0.5) },
            worker: { x: Math.round(this.workerSprite.x), y: Math.round(this.workerSprite.y) },
          },
          texturesAllLoaded: [
            'bg_office',
            'boss',
            'boss_pm',
            'boss_hr',
            'boss_client',
            'boss_client_broken',
            'worker_cry',
            'tile_redbull',
            'special_laser',
            'special_bomb',
            'special_resign',
            'overlay_ice_lock',
            'overlay_chain_lock',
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
      playCutscene: (kind: 'laser' | 'bomb' | 'resign' | 'freeze' | 'undo') => {
        if (kind === 'laser') this.playLaserCutscene();
        else if (kind === 'bomb') this.playBombCutscene();
        else if (kind === 'resign') this.playResignCutscene();
        else if (kind === 'freeze') this.playFreezeCutscene();
        else if (kind === 'undo') this.playUndoCutscene();
      },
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
