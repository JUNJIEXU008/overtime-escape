import Phaser from 'phaser';
import { AUDIO_ASSETS } from './audioAssets';
import { getStageConfig, type StageConfig } from './stages';
import { DEFAULT_SETTINGS, type UserSettings } from './storage';
import { createProceduralParticleTextures } from './textures';
import type { GameCallbacks, SpecialType, TileColor } from './types';

const COLS = 9;
const ROWS = 9;
const COMBO_WINDOW_MS = 3000;
const IDLE_HINT_MS = 3000;
const FREEZE_DURATION_MS = 6000;

const TILE_COLORS: TileColor[] = ['coffee', 'fish', 'leave'];
const TILE_TEXTURES: Record<TileColor, string> = {
  coffee: 'tile_coffee',
  fish: 'tile_fish',
  leave: 'tile_leave',
};
const TILE_TINTS: Record<TileColor, number> = {
  coffee: 0xffb347,
  fish: 0x38bdf8,
  leave: 0x4ade80,
};
const COMIC_WORDS = ['驳回需求！', '已读不回！', '准点下班！', '需求打回！', '拒绝画饼！'];
const WORKER_QUOTES = ['救命要通宵了！', '我还没吃晚饭！', '别再提需求了！', '我想准点下班！'];

interface BoardTile {
  row: number;
  col: number;
  color: TileColor;
  special: SpecialType;
  container: Phaser.GameObjects.Container;
  bg: Phaser.GameObjects.Image;
  icon: Phaser.GameObjects.Image;
  aura?: Phaser.GameObjects.Image;
}

type DemandKind = 'normal' | 'heavy' | 'mega';

interface DemandBody {
  sprite: Phaser.Physics.Matter.Image;
  kind: DemandKind;
  hp: number;
  exitedMezz: boolean;
  dying: boolean;
  glow?: Phaser.GameObjects.Image;
  badge?: Phaser.GameObjects.Text;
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
  private mezzW = 265;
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
  private bossAlertOverlay!: Phaser.GameObjects.Graphics;
  private mezzG!: Phaser.GameObjects.Graphics;
  private shaftG!: Phaser.GameObjects.Graphics;
  private floorG!: Phaser.GameObjects.Graphics;
  private frostOverlay!: Phaser.GameObjects.Graphics;
  private leftDangerGlow!: Phaser.GameObjects.Graphics;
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

  // Shared emitters & BGM
  private sparkEmitter!: Phaser.GameObjects.Particles.ParticleEmitter;
  private confettiEmitter!: Phaser.GameObjects.Particles.ParticleEmitter;
  private bgmSound?: Phaser.Sound.BaseSound;
  private lastSfxTime: Record<string, number> = {};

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

  public applySettings(next: UserSettings): void {
    this.settings = { ...next };
    this.syncBgmVolume();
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

  public setBestEndless(val: number): void {
    this.bestEndless = val;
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
      'boss_client',
      'printer',
      'worker',
      'vortex',
      'tile_coffee',
      'tile_fish',
      'tile_leave',
      'obs_urgent',
      'obs_ppt',
      'obs_99plus',
      'obs_mega_crate',
    ];
    for (const key of sprites) {
      this.load.image(key, `assets/sprites/${key}.png`);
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

    this.sound.mute = this.muted;

    this.createSceneObjects();
    this.applyCameraDpr(this.viewW, this.viewH, this.dpr, this.bufW, this.bufH);
    this.applyLayout(this.viewW, this.viewH);
    this.initBoard();
    this.prefillDemandMountain(this.stageCfg.prefillCount);
    this.bindInput();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.stopBgm();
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
        }
      });
    }

    this.emitHud();
    this.callbacks?.onComboUpdate({ combo: 0, ratio: 0, fever: false });
    this.callbacks?.onFreezeUpdate(0);
    this.callbacks?.onRushUpdate(false);
    this.exposeDebugHook();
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
    this.bossAlertOverlay = this.add.graphics().setDepth(5.5).setAlpha(0);
    this.shaftG = this.add.graphics().setDepth(6);
    this.mezzG = this.add.graphics().setDepth(8);
    this.floorG = this.add.graphics().setDepth(18);
    this.frostOverlay = this.add.graphics().setDepth(18).setAlpha(0);
    this.leftDangerGlow = this.add.graphics().setDepth(19).setAlpha(0);

    this.boss = this.add.image(0, 0, this.stageCfg.bossSprite).setOrigin(0.5, 1).setDepth(10);
    this.printer = this.add.image(0, 0, 'printer').setOrigin(0.5, 1).setDepth(10);

    this.vortexGlow = this.add
      .image(0, 0, 'glow_orb')
      .setTint(0xa855f7)
      .setAlpha(0.75)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(9);
    this.vortex = this.add.image(0, 0, 'vortex').setOrigin(0.5, 0.5).setDepth(11);

    this.vortexParticles = this.add
      .particles(0, 0, 'star_spark', {
        speed: { min: 14, max: 34 },
        scale: { start: 0.4, end: 0 },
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

    this.sparkEmitter = this.add
      .particles(0, 0, 'star_spark', {
        speed: { min: 65, max: 195 },
        scale: { start: 0.65, end: 0 },
        alpha: { start: 1, end: 0 },
        rotate: { min: 0, max: 360 },
        lifespan: { min: 240, max: 440 },
        blendMode: 'ADD',
        emitting: false,
      })
      .setDepth(42);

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
    this.mezzW = Math.round(this.viewW * 0.64); // 64% mezzanine -> wide 36% right drop shaft for compact mountain!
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

    // Strict GeometryMask clipping the 9x9 board so refilling tiles never cross upper stage
    this.boardMaskG.clear();
    this.boardMaskG.fillStyle(0xffffff);
    this.boardMaskG.fillRect(this.boardX - 4, this.boardY - 4, boardW + 8, boardH + 8);

    this.officeBg.setPosition(this.viewW / 2, this.stageTop + this.stageH / 2);
    const scaleCover = Math.max(this.viewW / this.officeBg.width, this.stageH / this.officeBg.height);
    this.officeBg.setScale(scaleCover);

    this.stageMaskG.clear();
    this.stageMaskG.fillStyle(0xffffff);
    this.stageMaskG.fillRect(0, this.stageTop, this.viewW, this.stageH);

    this.warmOverlay.clear();
    if (this.stageCfg.isBoss) {
      // Crimson-purple BOSS stage lighting
      this.warmOverlay.fillGradientStyle(0x9333ea, 0xe11d48, 0x3b0764, 0x1e1b4b, 0.3, 0.32, 0.42, 0.42);
    } else {
      this.warmOverlay.fillGradientStyle(0xfff1d0, 0xfff1d0, 0x1e1b2e, 0x1e1b2e, 0.1, 0.1, 0.28, 0.28);
    }
    this.warmOverlay.fillRect(0, this.stageTop, this.viewW, this.stageH);

    this.bossAlertOverlay.clear();
    if (this.stageCfg.isBoss) {
      this.bossAlertOverlay.fillGradientStyle(0xf43f5e, 0x9333ea, 0xf43f5e, 0x9333ea, 0.26, 0.26, 0, 0);
      this.bossAlertOverlay.fillRect(0, this.stageTop, this.viewW, 56);
      this.bossAlertOverlay.lineStyle(2, 0xf43f5e, 0.65);
      this.bossAlertOverlay.strokeRect(1, this.stageTop + 1, this.viewW - 2, this.stageH - 2);
    }

    this.shaftG.clear();
    this.shaftG.fillStyle(this.stageCfg.isBoss ? 0xe11d48 : 0xef4444, this.stageCfg.isBoss ? 0.13 : 0.08);
    this.shaftG.fillRect(this.mezzW, this.stageTop, this.viewW - this.mezzW, this.stageH);
    this.shaftG.lineStyle(1, this.stageCfg.isBoss ? 0xf43f5e : 0xfbbf24, 0.3);
    this.shaftG.lineBetween(this.mezzW, this.stageTop, this.mezzW, this.mezzY + 11);

    this.mezzG.clear();
    this.mezzG.fillStyle(0x334155, 0.96);
    this.mezzG.fillRect(0, this.mezzY, this.mezzW, 11);
    this.mezzG.fillStyle(this.stageCfg.isBoss ? 0xf43f5e : 0xfbbf24, 0.92);
    this.mezzG.fillRect(0, this.mezzY, this.mezzW, 2.5);
    this.mezzG.fillStyle(0x0f172a, 0.55);
    this.mezzG.fillRect(0, this.mezzY + 11, this.mezzW, 3);

    this.floorG.clear();
    this.floorG.fillStyle(0x1e293b, 1);
    this.floorG.fillRect(0, this.floorY, this.viewW, this.stageBottom - this.floorY + 2);
    this.floorG.fillStyle(this.stageCfg.isBoss ? 0xf43f5e : 0xf59e0b, 0.6);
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

    // Boss tightly next to Printer on mezzanine (never buried thanks to anti-backflow!)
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

    // Vortex on far left of lower floor
    const vortexTarget = Math.max(52, Math.min(72, Math.round(this.stageH * 0.28)));
    const vScale = Math.min(vortexTarget / this.vortex.width, vortexTarget / this.vortex.height);
    this.vortex.setScale(vScale).setPosition(this.vortexX, this.vortexY);
    this.vortexGlow.setPosition(this.vortexX, this.vortexY).setScale(vortexTarget / 40);
    this.vortexParticles.setPosition(this.vortexX, this.vortexY);

    const labelY = Math.max(this.mezzY + 22, this.vortexY - vortexTarget * 0.56);
    this.vLabelBg.clear();
    this.vLabelBg.fillStyle(0x3b0764, 0.9);
    this.vLabelBg.fillRoundedRect(this.vortexX - 28, labelY - 9, 56, 17, 8.5);
    this.vLabelBg.lineStyle(1, 0xd8b4fe, 0.78);
    this.vLabelBg.strokeRoundedRect(this.vortexX - 28, labelY - 9, 56, 17, 8.5);
    this.vLabelText.setPosition(this.vortexX, labelY - 0.5);

    // Worker scale & safe floor position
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
    const iconMax = Math.round(this.cellSize * 0.68);
    const iconScale = Math.min(iconMax / tile.icon.width, iconMax / tile.icon.height);
    if (tile.special !== 'none') {
      tile.icon.setVisible(false);
    } else {
      tile.icon.setVisible(true).setScale(iconScale);
    }
    if (tile.aura) {
      tile.aura.setScale(bgSize / 38);
    }
  }

  private getCompactDemandSize(): number {
    // Compact 22-26px so 40-60 demands form a dense mountain while Boss/Printer/Worker stay the stars!
    return Math.max(22, Math.min(26, Math.round(this.stageH * 0.122)));
  }

  private pickNormalObsKey(): string {
    if (Math.random() < this.stageCfg.ping99Weight) return 'obs_99plus';
    return Math.random() < 0.5 ? 'obs_urgent' : 'obs_ppt';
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
      // Anything above the mezzanine stays strictly in the right drop shaft (zero backflow!)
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

    // In BOSS stage 5, seed 1 glowing Mega Crate right in the drop shaft so the gimmick is unmistakable!
    if (this.stageCfg.isBoss) {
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

    const img = this.matter.add.image(x, y, textureKey, undefined, {
      chamfer: { radius: 4 },
      friction: 0.14,
      frictionAir: 0.014,
      restitution: rest,
      density: kind === 'mega' ? 0.0032 : kind === 'heavy' ? 0.0024 : 0.0017,
    });
    const fitScale = Math.min(targetSize / img.width, targetSize / img.height);
    img.setScale(fitScale);
    img.setRectangle(img.displayWidth * 0.84, img.displayHeight * 0.84, {
      chamfer: { radius: 4 },
      friction: 0.14,
      frictionAir: 0.014,
      restitution: rest,
      density: kind === 'mega' ? 0.0032 : kind === 'heavy' ? 0.0024 : 0.0017,
    });
    img.setDepth(kind === 'mega' ? 14 : 13);
    img.setVelocity(vx, vy);
    img.setAngularVelocity(Phaser.Math.FloatBetween(-0.1, 0.12));

    let glow: Phaser.GameObjects.Image | undefined;
    let badge: Phaser.GameObjects.Text | undefined;

    if (kind === 'heavy') {
      img.setTint(0xffe4b5);
      badge = this.add
        .text(x, y - targetSize * 0.52, '加急×2', {
          fontSize: '9px',
          fontStyle: 'bold',
          color: '#fef08a',
          backgroundColor: '#9a3412',
          padding: { x: 3, y: 1 },
          fontFamily: '-apple-system, PingFang SC, Microsoft YaHei, sans-serif',
          resolution: this.dpr,
        })
        .setOrigin(0.5)
        .setDepth(16);
    } else if (kind === 'mega') {
      glow = this.add
        .image(x, y, 'glow_orb')
        .setScale(1.1)
        .setTint(0xf43f5e)
        .setAlpha(0.7)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(12.5);
      badge = this.add
        .text(x, y - targetSize * 0.58, '6连击碎', {
          fontSize: '9px',
          fontStyle: 'bold',
          color: '#fef08a',
          backgroundColor: '#9f1239',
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
      hp: kind === 'heavy' ? 2 : 1,
      exitedMezz,
      dying: false,
      glow,
      badge,
    };
    this.demands.push(rec);
    return rec;
  }

  private onSpawnTick(): void {
    if (!this.isStarted || this.isPaused || this.isEnded || this.hitstopActive) return;
    if (this.time.now < this.freezeEndTime) return;

    this.spawnDemandFromPrinter();

    // Dynamic spawn pacing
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

    // Synced frantic squash & shake for Boss + Printer
    this.tweens.killTweensOf(this.boss);
    this.boss.setScale(this.bossBaseScale * 1.15, this.bossBaseScale * 0.86);
    this.boss.setAngle(-5);
    this.tweens.add({
      targets: this.boss,
      scaleX: this.bossBaseScale,
      scaleY: this.bossBaseScale,
      angle: 0,
      duration: 200,
      ease: 'Back.easeOut',
    });

    this.tweens.killTweensOf(this.printer);
    this.printer.setScale(this.printerBaseScale * 1.2, this.printerBaseScale * 0.82);
    this.tweens.add({
      targets: this.printer,
      scaleX: this.printerBaseScale,
      scaleY: this.printerBaseScale,
      duration: 190,
      ease: 'Back.easeOut',
    });

    this.playSfx('printer', 0.3, Phaser.Math.FloatBetween(0.94, 1.1));

    const nozzleX = this.printer.x + this.printer.displayWidth * 0.46;
    const nozzleY = this.printer.y - this.printer.displayHeight * 0.46;
    this.sparkEmitter.setParticleTint(this.stageCfg.isBoss ? 0xfb7185 : 0xfef3c7);
    this.sparkEmitter.explode(4, nozzleX, nozzleY);

    let kind: DemandKind = 'normal';
    let key = this.pickNormalObsKey();
    let size = this.getCompactDemandSize();

    const activeMegas = this.demands.filter((d) => !d.dying && d.kind === 'mega').length;
    if (
      this.stageCfg.megaCrateEvery > 0 &&
      this.spawnCounter % this.stageCfg.megaCrateEvery === 0 &&
      activeMegas < 3
    ) {
      kind = 'mega';
      key = 'obs_mega_crate';
      size = 38;
    } else if (
      this.stageCfg.heavyFolderEvery > 0 &&
      this.spawnCounter % this.stageCfg.heavyFolderEvery === 0
    ) {
      kind = 'heavy';
      key = 'obs_urgent';
      size = Math.round(this.getCompactDemandSize() * 1.35);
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

  private spawnSpeechBubble(x: number, y: number, text: string, isDanger = false): void {
    const padX = 9;
    const bubbleH = 22;
    const container = this.add.container(x, y).setDepth(35);

    const label = this.add
      .text(0, -1, text, {
        fontSize: '11px',
        fontStyle: 'bold',
        color: isDanger ? '#991b1b' : '#1e293b',
        fontFamily: '-apple-system, PingFang SC, Microsoft YaHei, sans-serif',
        resolution: this.dpr,
      })
      .setOrigin(0.5);

    const w = Math.max(66, label.width + padX * 2);
    const bg = this.add.graphics();
    bg.fillStyle(isDanger ? 0xfef2f2 : 0xffffff, 0.96);
    bg.fillRoundedRect(-w / 2, -bubbleH / 2, w, bubbleH, 10);
    bg.lineStyle(1.5, isDanger ? 0xf87171 : 0xf59e0b, 0.95);
    bg.strokeRoundedRect(-w / 2, -bubbleH / 2, w, bubbleH, 10);
    bg.fillStyle(isDanger ? 0xfef2f2 : 0xffffff, 0.96);
    bg.fillTriangle(-4, bubbleH / 2 - 1, 4, bubbleH / 2 - 1, 0, bubbleH / 2 + 5);

    container.add([bg, label]);
    container.x = Phaser.Math.Clamp(x, w / 2 + 8, this.viewW - w / 2 - 8);
    container.y = Math.max(this.stageTop + 18, y);
    container.setScale(0.3).setAlpha(0);

    this.tweens.add({
      targets: container,
      scale: 1,
      alpha: 1,
      y: container.y - 6,
      duration: 180,
      ease: 'Back.easeOut',
      onComplete: () => {
        this.tweens.add({
          targets: container,
          alpha: 0,
          y: container.y - 10,
          duration: 320,
          delay: 1650,
          ease: 'Quad.easeIn',
          onComplete: () => container.destroy(),
        });
      },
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

    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const color = Phaser.Utils.Array.GetRandom(TILE_COLORS);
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

    if (!this.hasValidMoves()) {
      this.shuffleBoard(true);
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
        ? 'tile_bg_laser'
        : special === 'bomb'
          ? 'tile_bg_bomb'
          : special === 'resign'
            ? 'tile_bg_resign'
            : `tile_bg_${color}`;
    const bg = this.add.image(0, 0, bgKey);
    const icon = this.add.image(0, -1, TILE_TEXTURES[color]);

    let aura: Phaser.GameObjects.Image | undefined;
    if (special !== 'none') {
      const auraTint =
        special === 'laser' ? 0x38bdf8 : special === 'bomb' ? 0xfbbf24 : 0xc084fc;
      aura = this.add
        .image(0, 0, 'glow_orb')
        .setTint(auraTint)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setAlpha(0.75);
      container.add([aura, bg, icon]);
      this.tweens.add({
        targets: aura,
        alpha: { from: 0.48, to: 0.92 },
        duration: 520,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    } else {
      container.add([bg, icon]);
    }

    const tile: BoardTile = { row, col, color, special, container, bg, icon, aura };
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

      const col = Math.floor((pointer.worldX - this.boardX) / this.cellSize);
      const row = Math.floor((pointer.worldY - this.boardY) / this.cellSize);
      if (row < 0 || row >= ROWS || col < 0 || col >= COLS) return;
      this.handleCellTap(row, col);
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

    if (this.bombMode) {
      this.bombMode = false;
      this.bombCount = Math.max(0, this.bombCount - 1);
      this.emitHud();
      const targets = this.collectAreaTiles(row, col, 1);
      this.executeBlastClear(targets, row, col, 'bomb', '一键撤回！');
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
      this.playSfx('invalid', 0.55, Phaser.Math.FloatBetween(0.92, 1.08));
      this.tweens.killTweensOf(tile.container);
      const pos = this.cellCenter(row, col);
      tile.container.setPosition(pos.x, pos.y);
      this.tweens.add({
        targets: tile.container,
        x: pos.x + 4,
        duration: 40,
        yoyo: true,
        repeat: 2,
      });
      return;
    }

    this.executeNormalClear(group, row, col);
  }

  private findConnectedGroup(startR: number, startC: number): BoardTile[] {
    const start = this.grid[startR][startC];
    if (!start || start.special !== 'none') return [];
    const targetColor = start.color;
    const visited = new Set<string>();
    const queue: [number, number][] = [[startR, startC]];
    const group: BoardTile[] = [];
    visited.add(`${startR},${startC}`);

    while (queue.length > 0) {
      const [r, c] = queue.shift()!;
      const t = this.grid[r][c];
      if (!t || t.special !== 'none' || t.color !== targetColor) continue;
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
        if (!t) continue;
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

    const rate = 1.0 + Math.min(this.combo, 9) * 0.08;
    this.playSfx('pop', 0.78, rate);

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
      this.spawnShockwave(this.cellCenter(tapR, tapC).x, this.cellCenter(tapR, tapC).y, ringTint, 1.45);
    }

    if (isHeavy || isFever) {
      if (isHeavy) {
        // No 40ms hitstop on normal 6+ clears; crisp gentle shake only
        this.shakeCamera(95, 0.0022);
        this.spawnShockwave(cx, cy, tint, 2.2);
        const label =
          group.length >= 9
            ? '离职信就绪！'
            : group.length >= 7
              ? `${group.length}连大消除！`
              : Phaser.Utils.Array.GetRandom(COMIC_WORDS);
        this.spawnComicPopup(cx, cy - 12, label, '#fef08a');
      }
      this.vibrate([12, 18, 18]);
    } else {
      this.vibrate(8);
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

    const counts: Record<TileColor, BoardTile[]> = { coffee: [], fish: [], leave: [] };
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const t = this.grid[r][c];
        if (t && !(r === originR && c === originC)) {
          counts[t.color].push(t);
        }
      }
    }
    const bestColor = TILE_COLORS.reduce((a, b) => (counts[b].length > counts[a].length ? b : a));
    const targets = [origin, ...counts[bestColor]];
    const originPos = this.cellCenter(originR, originC);

    this.playSfx('blast', 0.9, 0.92);
    this.triggerHitstop(22);
    this.shakeCamera(135, 0.0044);
    this.vibrate([22, 22, 32]);

    this.spawnShockwave(originPos.x, originPos.y, 0xc084fc, 3.2);
    this.confettiEmitter.explode(36, originPos.x, originPos.y);
    this.spawnComicPopup(this.viewW / 2, originPos.y - 16, '离职信！全员清场！', '#e9d5ff');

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
    this.advanceProgress(targets.length);
    this.collapseAndRefill();
  }

  private executeBlastClear(
    initialTiles: BoardTile[],
    originR: number,
    originC: number,
    kind: 'laser' | 'bomb',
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

    this.playSfx('blast', 0.85, Phaser.Math.FloatBetween(0.94, 1.06));
    this.vibrate([18, 18, 26]);

    if (kind === 'laser') {
      this.spawnLaserBeam(originR);
      this.shakeCamera(115, 0.0034);
      this.spawnShockwave(originPos.x, originPos.y, 0x38bdf8, 2.5);
    } else {
      this.shakeCamera(125, 0.0038);
      this.spawnShockwave(originPos.x, originPos.y, 0xfbbf24, 3.0);
      this.confettiEmitter.explode(26, originPos.x, originPos.y);
    }

    for (const r of extraLasers) this.spawnLaserBeam(r);
    for (const [br, bc] of extraBombs) {
      const bp = this.cellCenter(br, bc);
      this.spawnShockwave(bp.x, bp.y, 0xf97316, 2.4);
      this.confettiEmitter.explode(16, bp.x, bp.y);
    }

    this.spawnComicPopup(
      Phaser.Math.Clamp(originPos.x, 86, this.viewW - 86),
      originPos.y - 14,
      comicLabel,
      kind === 'laser' ? '#7dd3fc' : '#fde047'
    );

    for (const t of tiles) {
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
    this.advanceProgress(tiles.length);
    this.collapseAndRefill();
  }

  private popTileVisual(tile: BoardTile, tint: number): void {
    const { x, y } = tile.container;
    this.sparkEmitter.setParticleTint(tint);
    this.sparkEmitter.explode(6, x, y);

    const flash = this.add
      .image(x, y, 'glow_orb')
      .setScale(0.45)
      .setTint(tint)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(41);
    this.tweens.add({
      targets: flash,
      scale: 1.15,
      alpha: 0,
      duration: 200,
      ease: 'Quad.easeOut',
      onComplete: () => flash.destroy(),
    });

    this.tweens.add({
      targets: tile.container,
      scale: 1.28,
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

  private spawnShockwave(x: number, y: number, tint: number, maxScale: number): void {
    const ring = this.add
      .image(x, y, 'shockwave_ring')
      .setScale(0.18)
      .setTint(tint)
      .setAlpha(0.95)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(43);
    this.tweens.add({
      targets: ring,
      scale: maxScale,
      alpha: 0,
      duration: 300,
      ease: 'Cubic.easeOut',
      onComplete: () => ring.destroy(),
    });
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

  private fireBezierOrbs(
    startX: number,
    startY: number,
    tint: number,
    count: number,
    power: number,
    isHeavy: boolean
  ): void {
    this.playSfx('whoosh', 0.42, Phaser.Math.FloatBetween(0.95, 1.12));

    for (let i = 0; i < count; i++) {
      this.time.delayedCall(i * 46, () => {
        if (this.isEnded) return;
        const target = this.pickDemandTarget(isHeavy);
        const endX = target ? target.sprite.x : Phaser.Math.Between(Math.round(this.viewW * 0.54), this.viewW - 22);
        const endY = target ? target.sprite.y : Phaser.Math.Between(this.mezzY + 24, this.floorY - 16);

        const ctrlX = (startX + endX) / 2 + Phaser.Math.Between(-84, 84) * (i % 2 === 0 ? 1 : -1);
        const ctrlY = Math.min(startY, endY) - Phaser.Math.Between(28, 82);

        const curve = new Phaser.Curves.QuadraticBezier(
          new Phaser.Math.Vector2(startX, startY),
          new Phaser.Math.Vector2(Phaser.Math.Clamp(ctrlX, 24, this.viewW - 24), ctrlY),
          new Phaser.Math.Vector2(endX, endY)
        );

        const orb = this.add
          .image(startX, startY, 'glow_orb')
          .setScale(isHeavy ? 0.68 : 0.54)
          .setTint(tint)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(46);

        const trail = this.add
          .particles(0, 0, 'star_spark', {
            speed: { min: 8, max: 30 },
            scale: { start: 0.42, end: 0 },
            alpha: { start: 0.9, end: 0 },
            lifespan: 210,
            frequency: 16,
            tint,
            blendMode: 'ADD',
            follow: orb,
          })
          .setDepth(45);

        const state = { t: 0 };
        const tmp = new Phaser.Math.Vector2();
        this.tweens.add({
          targets: state,
          t: 1,
          duration: 300 + i * 30,
          ease: 'Cubic.easeInOut',
          onUpdate: () => {
            curve.getPoint(state.t, tmp);
            orb.setPosition(tmp.x, tmp.y);
          },
          onComplete: () => {
            orb.destroy();
            trail.stop();
            this.time.delayedCall(220, () => trail.destroy());
            this.onOrbImpactUpperStage(endX, endY, tint, target, power, isHeavy);
          },
        });
      });
    }
  }

  private pickDemandTarget(isHeavy: boolean): DemandBody | null {
    const alive = this.demands.filter((d) => !d.dying && d.sprite.active);
    if (alive.length === 0) return null;
    if (isHeavy) {
      const mega = alive.find((d) => d.kind === 'mega');
      if (mega) return mega;
      alive.sort((a, b) => a.sprite.x - b.sprite.x);
      return alive[0];
    }
    // Small clears bypass Mega Crates whenever normal/heavy demands exist!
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

    // BOSS Stage 5 Mega Crate mechanic: small orbs bounce off with sparks + hint!
    if (victim && victim.kind === 'mega' && !isHeavy) {
      this.playSfx('invalid', 0.72, 1.35);
      this.sparkEmitter.setParticleTint(0xfef08a);
      this.sparkEmitter.explode(10, victim.sprite.x, victim.sprite.y);
      victim.sprite.setTintFill(0xffffff);
      this.time.delayedCall(75, () => {
        if (victim.sprite.active) victim.sprite.clearTint();
      });
      this.spawnComicPopup(victim.sprite.x, victim.sprite.y - 24, '需6连消或炸弹击碎！', '#fda4af');
      // Smooth glide nudge rightward (no 1-frame teleport)
      this.queueWorkerSlideRight(12);
      return;
    }

    this.playSfx('hit', 0.65, Phaser.Math.FloatBetween(0.92, 1.14));
    const impactX = victim ? victim.sprite.x : x;
    const impactY = victim ? victim.sprite.y : y;
    this.sparkEmitter.setParticleTint(tint);
    this.sparkEmitter.explode(power >= 4 ? 14 : 10, impactX, impactY);
    this.confettiEmitter.explode(power >= 4 ? 12 : 8, impactX, impactY);
    this.spawnShockwave(impactX, impactY, tint, power >= 6 ? 1.55 : power >= 4 ? 1.25 : 0.9);

    // Juicy AOE splash blast: 4+ clears blast 3-5 nearby demands in a visible chunk!
    const splashRadius = power >= 9 || isHeavy ? 82 : power >= 4 ? 56 : 32;
    const maxTargets = power >= 9 ? 5 : power >= 6 ? 4 : power >= 4 ? 3 : 2;

    const hitOne = (d: DemandBody): boolean => {
      if (d.kind === 'mega') {
        if (!isHeavy) return false;
        this.playSfx('blast', 0.85, 1.05);
        this.triggerHitstop(22);
        this.shakeCamera(125, 0.0038);
        this.spawnShockwave(d.sprite.x, d.sprite.y, 0xfbbf24, 2.3);
        this.confettiEmitter.explode(24, d.sprite.x, d.sprite.y);
        this.spawnComicPopup(d.sprite.x, d.sprite.y - 18, '终版粉碎！', '#fde047');
        this.destroyDemandWithJuice(d);
        return true;
      }
      if (d.kind === 'heavy' && !isHeavy && d.hp > 1) {
        d.hp--;
        d.sprite.setTintFill(0xffffff);
        d.badge?.setText('残血×1');
        this.time.delayedCall(70, () => {
          if (d.sprite.active) d.sprite.setTint(0xfca5a5);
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

    // Gather nearby demands within splashRadius, sorted closest first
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
          const color = Phaser.Utils.Array.GetRandom(TILE_COLORS);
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
        if (!t) continue;
        if (t.special !== 'none') return true;
        if (c + 1 < COLS) {
          const right = this.grid[r][c + 1];
          if (right && right.special === 'none' && right.color === t.color) return true;
        }
        if (r + 1 < ROWS) {
          const down = this.grid[r + 1][c];
          if (down && down.special === 'none' && down.color === t.color) return true;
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

    if (tiles.length >= 2 && tiles[0].special === 'none' && tiles[1].special === 'none') {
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
      this.playSfx('whoosh', 0.55, 1.15);
    }
  }

  private advanceProgress(amount: number): void {
    if (this.stageCfg.mode === 'endless') {
      this.cleared += amount;
      this.emitHud();
      return;
    }
    this.cleared = Math.min(this.stageCfg.target, this.cleared + amount);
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
    this.callbacks?.onRushUpdate(false);
    this.clearIdleHint();
    this.stopBgm();

    this.playSfx('win', 0.85, 1.0);
    this.vibrate([25, 40, 35, 40, 50]);

    for (const d of this.demands) {
      if (!d.dying && d.sprite.active) {
        this.destroyDemandWithJuice(d);
      }
    }

    this.confettiEmitter.explode(44, this.viewW * 0.25, this.stageBottom - 40);
    this.confettiEmitter.explode(44, this.viewW * 0.75, this.stageBottom - 40);
    this.time.delayedCall(300, () => {
      this.confettiEmitter.explode(50, this.viewW * 0.5, this.stageBottom - 60);
    });

    const elapsedSec = this.getElapsedSec();
    const [s3, s2] = this.stageCfg.starThresholdsSec;
    const stars = elapsedSec <= s3 ? 3 : elapsedSec <= s2 ? 2 : 1;

    this.time.delayedCall(500, () => {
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
    this.callbacks?.onRushUpdate(false);
    this.clearIdleHint();
    this.stopBgm();

    this.playSfx('lose', 0.82, 1.0);
    this.shakeCamera(150, 0.0048);
    this.vibrate([45, 35, 65]);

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

  update(time: number, _delta: number): void {
    this.vortex.angle += this.isEffectivelyPaused() ? 0 : 1.9;
    this.vortexGlow.setAlpha(0.62 + Math.sin(time * 0.006) * 0.18);

    if (this.stageCfg.isBoss) {
      this.bossAlertOverlay.setAlpha(0.55 + Math.sin(time * 0.006) * 0.35);
    }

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

    // 2. Stage 3 / 5 / Endless periodic Rush ("催命连发！")
    if (this.stageCfg.rushIntervalMs > 0 && time >= this.freezeEndTime) {
      if (!this.rushActive && this.nextRushTime > 0 && time >= this.nextRushTime) {
        this.rushActive = true;
        this.rushEndTime = time + this.stageCfg.rushDurationMs;
        this.nextRushTime = this.rushEndTime + this.stageCfg.rushIntervalMs;
        this.callbacks?.onRushUpdate(true);
        this.playSfx('alarm', 0.42, 1.25);
      } else if (this.rushActive && time >= this.rushEndTime) {
        this.rushActive = false;
        this.callbacks?.onRushUpdate(false);
      }
    }

    // 3. Freeze countdown
    const isFrozen = time < this.freezeEndTime;
    if (isFrozen) {
      const remSec = (this.freezeEndTime - time) / 1000;
      this.callbacks?.onFreezeUpdate(remSec);
      this.frostOverlay.setAlpha(0.72 + Math.sin(time * 0.01) * 0.15);
    } else if (this.freezeEndTime > 0) {
      this.freezeEndTime = 0;
      this.boss.clearTint();
      this.printer.clearTint();
      this.frostOverlay.setAlpha(0);
      this.callbacks?.onFreezeUpdate(0);
    }

    // 4. 3-second idle hint
    if (time - this.lastInputMs > IDLE_HINT_MS && this.hintTiles.length === 0) {
      this.showIdleHint();
    }

    // 5. Anti-backflow one-way chute + leftward pile push
    const wx = this.workerBody.position.x;
    for (const d of this.demands) {
      if (d.dying || !d.sprite.active || !d.sprite.body) continue;
      const body = d.sprite.body as MatterJS.BodyType;

      // Mark once demand leaves the mezzanine lip into the right drop shaft
      if (!d.exitedMezz && (d.sprite.x >= this.mezzW + 8 || d.sprite.y >= this.mezzY + 14)) {
        d.exitedMezz = true;
      }

      // STRICT ONE-WAY GUARD: once exited mezzanine, NEVER allow spilling back onto mezzanine!
      if (d.exitedMezz && d.sprite.y < this.mezzY + 18 && d.sprite.x < this.mezzW + 14) {
        this.matter.body.setPosition(body, { x: this.mezzW + 15, y: d.sprite.y });
        this.matter.body.setVelocity(body, {
          x: Math.max(body.velocity.x, 0.9),
          y: Math.max(body.velocity.y, 0.6),
        });
      }

      // Apply leftward push only on lower floor (below mezzanine)
      if (!isFrozen && d.sprite.y > this.mezzY + 20 && d.sprite.x > wx + 14) {
        this.matter.body.applyForce(
          body,
          { x: d.sprite.x, y: d.sprite.y },
          { x: -this.stageCfg.pushForce, y: 0 }
        );
      }
    }

    // Smooth rightward slide-back for worker chair (zero 1-frame teleport)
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

    // Keep worker grounded on lower floor
    const curWx = this.workerBody.position.x;
    const floorBodyY = this.floorY - Math.round(this.workerSprite.displayHeight * 0.46);
    if (this.workerBody.position.y > floorBodyY + 4) {
      this.matter.body.setPosition(this.workerBody, { x: curWx, y: floorBodyY });
    }
    if (curWx > maxSafeX) {
      this.matter.body.setPosition(this.workerBody, { x: maxSafeX, y: this.workerBody.position.y });
      this.workerSlideTargetX = null;
    }

    // 6. Danger feedback + bubbles
    const dangerStart = this.loseX + Math.round(this.viewW * 0.26);
    this.dangerLevel = Phaser.Math.Clamp((dangerStart - wx) / (dangerStart - this.loseX), 0, 1);

    // Tamed danger jitter: comical panic without eye-strain (<= 1.5px, <= 2.8 deg)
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

    if (this.dangerLevel > 0.05) {
      const pulse = 0.55 + 0.45 * Math.sin(time * (0.008 + this.dangerLevel * 0.012));
      this.leftDangerGlow.setAlpha(this.dangerLevel * 0.85 * pulse);

      if (Math.random() < 0.03 + this.dangerLevel * 0.14) {
        this.sweatEmitter.explode(1, this.workerSprite.x - 10, this.workerSprite.y - 20);
      }

      if (this.dangerLevel > 0.35 && time - this.lastAlarmTime > 1550 - this.dangerLevel * 500) {
        this.lastAlarmTime = time;
        this.playSfx('alarm', 0.32 + this.dangerLevel * 0.24, 1.0 + this.dangerLevel * 0.12);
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
        this.stageCfg.isBoss
      );
    }

    if (wx <= this.loseX) {
      this.triggerDefeat();
    }
  }

  // --- Audio & BGM ---
  private unlockAudioContext(): void {
    const soundMgr = this.sound as Phaser.Sound.WebAudioSoundManager;
    if (soundMgr.context && soundMgr.context.state === 'suspended') {
      soundMgr.context.resume().catch(() => {});
    }
  }

  private syncBgmVolume(): void {
    const baseVol = this.settings.bgmEnabled ? 0.36 * this.settings.bgmVolume : 0;
    const effVol = this.isEffectivelyPaused() ? baseVol * 0.25 : baseVol;
    if (this.bgmSound) {
      if (!this.settings.bgmEnabled || this.settings.bgmVolume <= 0) {
        if (this.bgmSound.isPlaying) this.bgmSound.pause();
      } else {
        if (!this.bgmSound.isPlaying && this.isStarted && !this.isEnded && !this.onHome) {
          this.bgmSound.resume();
        }
        (this.bgmSound as Phaser.Sound.WebAudioSound).setVolume(effVol);
      }
    } else if (this.settings.bgmEnabled && this.settings.bgmVolume > 0 && this.isStarted && !this.isEnded && !this.onHome) {
      this.startBgm();
    }
  }

  private startBgm(): void {
    if (!this.settings.bgmEnabled || this.settings.bgmVolume <= 0) return;
    if (this.bgmSound && this.bgmSound.isPlaying) {
      this.syncBgmVolume();
      return;
    }
    try {
      if (this.cache.audio.exists('bgm')) {
        const vol = 0.36 * this.settings.bgmVolume;
        this.bgmSound = this.sound.add('bgm', { loop: true, volume: vol });
        this.bgmSound.play();
      }
    } catch {
      // Autoplay blocked until gesture
    }
  }

  private stopBgm(): void {
    if (this.bgmSound) {
      this.bgmSound.stop();
      this.bgmSound.destroy();
      this.bgmSound = undefined;
    }
  }

  // --- Public Controls ---
  public launchStage(stageId: number): void {
    this.unlockAudioContext();
    this.stageCfg = getStageConfig(stageId);
    this.onHome = false;
    this.stopBgm();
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
      if (this.bgmSound && this.bgmSound.isPlaying) {
        (this.bgmSound as Phaser.Sound.WebAudioSound).setVolume(0.08);
      }
    } else {
      this.pausedAccumMs += this.time.now - this.pauseStartMs;
      this.lastInputMs = this.time.now;
      this.matter.world.resume();
      if (this.bgmSound && this.bgmSound.isPlaying) {
        (this.bgmSound as Phaser.Sound.WebAudioSound).setVolume(0.28);
      }
    }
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
    if (!this.isStarted || this.isPaused || this.isEnded) return;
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
    if (!this.isStarted || this.isPaused || this.isEnded) return;
    if (this.shuffleCount <= 0) {
      this.callbacks?.onToast('换个工位已用完！');
      return;
    }
    this.bombMode = false;
    this.shuffleCount--;
    this.lastInputMs = this.time.now;
    this.emitHud();
    this.callbacks?.onToast('工位已重排！');
    this.shuffleBoard(false);
  }

  public useFreezeProp(): void {
    if (!this.isStarted || this.isPaused || this.isEnded) return;
    if (this.freezeCount <= 0) {
      this.callbacks?.onToast('请假半天已用完！');
      return;
    }
    this.bombMode = false;
    this.freezeCount--;
    this.freezeEndTime = this.time.now + FREEZE_DURATION_MS;
    this.boss.setTint(0x7dd3fc);
    this.printer.setTint(0x7dd3fc);
    this.playSfx('freeze', 0.85, 1.0);
    this.sparkEmitter.setParticleTint(0x7dd3fc);
    this.sparkEmitter.explode(18, this.boss.x, this.boss.y - 30);
    this.sparkEmitter.explode(18, this.printer.x, this.printer.y - 25);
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
    this.stopBgm();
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

  private playSfx(key: string, volume = 0.7, rate = 1.0): void {
    if (this.muted || !this.settings.sfxEnabled || this.settings.sfxVolume <= 0) return;
    if (key === 'hit' || key === 'whoosh' || key === 'printer') {
      const now = this.time.now;
      if (now - (this.lastSfxTime[key] ?? -999) < 45) return;
      this.lastSfxTime[key] = now;
    }
    try {
      if (this.cache.audio.exists(key)) {
        this.sound.play(key, { volume: volume * this.settings.sfxVolume, rate });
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
    let lastHitCell: { row: number; col: number; worldX: number; worldY: number } | null = null;
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      const col = Math.floor((pointer.worldX - this.boardX) / this.cellSize);
      const row = Math.floor((pointer.worldY - this.boardY) / this.cellSize);
      lastHitCell = {
        row,
        col,
        worldX: Number(pointer.worldX.toFixed(1)),
        worldY: Number(pointer.worldY.toFixed(1)),
      };
    });

    (window as unknown as Record<string, unknown>).__GAME_DEBUG__ = {
      getState: () => {
        const wv = this.cameras.main.worldView;
        const aliveDemands = this.demands.filter((d) => !d.dying && d.sprite.active);
        const backflowCount = aliveDemands.filter(
          (d) => d.exitedMezz && d.sprite.y < this.mezzY + 10 && d.sprite.x < this.mezzW
        ).length;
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
          onHome: this.onHome,
          started: this.isStarted,
          paused: this.isPaused,
          cleared: this.cleared,
          target: this.stageCfg.target,
          combo: this.combo,
          demandsActive: aliveDemands.length,
          megaCratesActive: aliveDemands.filter((d) => d.kind === 'mega').length,
          backflowCount,
          demandSizePx: this.getCompactDemandSize(),
          workerX: Math.round(this.workerBody.position.x),
          lastHitCell,
          texturesLoaded: [
            'bg_office',
            'boss',
            'boss_client',
            'printer',
            'worker',
            'vortex',
            'tile_coffee',
            'tile_fish',
            'tile_leave',
            'obs_urgent',
            'obs_ppt',
            'obs_99plus',
            'obs_mega_crate',
          ].every((k) => this.textures.exists(k)),
        };
      },
      launchStage: (id: number) => this.launchStage(id),
      cellCenter: (r: number, c: number) => this.cellCenter(r, c),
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
