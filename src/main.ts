import Phaser from 'phaser';
import './style.css';
import { GameScene } from './game/GameScene';
import { STAGES } from './game/stages';
import { getTotalStars, loadSave, writeSave } from './game/storage';
import type {
  ComboUiState,
  EndlessBuffOption,
  GameEndStats,
  HudState,
  LayoutMetrics,
} from './game/types';

// HUD & Controls
const stageTrack = document.getElementById('stage-track') as HTMLDivElement;
const endlessBadge = document.getElementById('endless-badge') as HTMLDivElement;
const hudBestEndless = document.getElementById('hud-best-endless') as HTMLSpanElement;
const hudClockEl = document.getElementById('hud-clock') as HTMLSpanElement;
const stageTitleEl = document.getElementById('stage-title') as HTMLSpanElement;
const progressFill = document.getElementById('progress-fill') as HTMLDivElement;
const progressLabel = document.getElementById('progress-label') as HTMLSpanElement;
const btnFullscreen = document.getElementById('btn-fullscreen') as HTMLButtonElement;
const btnSettings = document.getElementById('btn-settings') as HTMLButtonElement;
const btnPause = document.getElementById('btn-pause') as HTMLButtonElement;
const btnMute = document.getElementById('btn-mute') as HTMLButtonElement;
const iconSoundOn = document.getElementById('icon-sound-on') as Element;
const iconSoundOff = document.getElementById('icon-sound-off') as Element;

// Floating Combo, Freeze, Rush, Toast, Bomb
const comboBar = document.getElementById('combo-bar') as HTMLDivElement;
const comboPill = document.getElementById('combo-pill') as HTMLDivElement;
const comboText = document.getElementById('combo-text') as HTMLSpanElement;
const feverTag = document.getElementById('fever-tag') as HTMLSpanElement;
const comboFill = document.getElementById('combo-fill') as HTMLDivElement;
const freezePill = document.getElementById('freeze-pill') as HTMLDivElement;
const freezeLabel = document.getElementById('freeze-label') as HTMLSpanElement;
const rushBanner = document.getElementById('rush-banner') as HTMLDivElement;
const bombBanner = document.getElementById('bomb-banner') as HTMLDivElement;
const btnCancelBomb = document.getElementById('btn-cancel-bomb') as HTMLButtonElement;
const gameToast = document.getElementById('game-toast') as HTMLDivElement;

// Bottom 3 Props
const btnBomb = document.getElementById('btn-prop-bomb') as HTMLButtonElement;
const btnShuffle = document.getElementById('btn-prop-shuffle') as HTMLButtonElement;
const btnFreeze = document.getElementById('btn-prop-freeze') as HTMLButtonElement;
const countBomb = document.getElementById('count-bomb') as HTMLSpanElement;
const countShuffle = document.getElementById('count-shuffle') as HTMLSpanElement;
const countFreeze = document.getElementById('count-freeze') as HTMLSpanElement;

// Home Screen & Stage Select Drawer
const screenHome = document.getElementById('screen-home') as HTMLDivElement;
const homeTotalStars = document.getElementById('home-total-stars') as HTMLElement;
const homeBestEndless = document.getElementById('home-best-endless') as HTMLElement;
const btnHomeFullscreen = document.getElementById('btn-home-fullscreen') as HTMLButtonElement;
const btnHomeSettings = document.getElementById('btn-home-settings') as HTMLButtonElement;
const btnHomeMute = document.getElementById('btn-home-mute') as HTMLButtonElement;
const homeSoundOn = document.getElementById('home-sound-on') as Element;
const homeSoundOff = document.getElementById('home-sound-off') as Element;
const btnHomePlay = document.getElementById('btn-home-play') as HTMLButtonElement;
const btnOpenStages = document.getElementById('btn-open-stages') as HTMLButtonElement;
const btnStartEndless = document.getElementById('btn-start-endless') as HTMLButtonElement;
const modalStages = document.getElementById('modal-stages') as HTMLDivElement;
const btnCloseStages = document.getElementById('btn-close-stages') as HTMLButtonElement;
const stageGrid = document.getElementById('stage-grid') as HTMLDivElement;

// Settings Modal
const modalSettings = document.getElementById('modal-settings') as HTMLDivElement;
const btnCloseSettings = document.getElementById('btn-close-settings') as HTMLButtonElement;
const btnSettingsDone = document.getElementById('btn-settings-done') as HTMLButtonElement;
const toggleBgm = document.getElementById('toggle-bgm') as HTMLButtonElement;
const sliderBgm = document.getElementById('slider-bgm') as HTMLInputElement;
const valBgm = document.getElementById('val-bgm') as HTMLSpanElement;
const toggleSfx = document.getElementById('toggle-sfx') as HTMLButtonElement;
const sliderSfx = document.getElementById('slider-sfx') as HTMLInputElement;
const valSfx = document.getElementById('val-sfx') as HTMLSpanElement;
const toggleVoice = document.getElementById('toggle-voice') as HTMLButtonElement;
const toggleHaptics = document.getElementById('toggle-haptics') as HTMLButtonElement;
const toggleShake = document.getElementById('toggle-shake') as HTMLButtonElement;

// Endless Buff 3-Choose-1 Modal
const modalBuff = document.getElementById('modal-buff') as HTMLDivElement;
const buffCyclePill = document.getElementById('buff-cycle-pill') as HTMLDivElement;
const buffPropBonus = document.getElementById('buff-prop-bonus') as HTMLParagraphElement;
const buffGrid = document.getElementById('buff-grid') as HTMLDivElement;

// Pause / Win / Lose Modals
const modalPause = document.getElementById('modal-pause') as HTMLDivElement;
const btnResume = document.getElementById('btn-resume') as HTMLButtonElement;
const btnRestartPause = document.getElementById('btn-restart-pause') as HTMLButtonElement;
const btnHomePause = document.getElementById('btn-home-pause') as HTMLButtonElement;

const modalWin = document.getElementById('modal-win') as HTMLDivElement;
const masterBadge = document.getElementById('master-badge') as HTMLDivElement;
const winStars = document.getElementById('win-stars') as HTMLDivElement;
const winSub = document.getElementById('win-sub') as HTMLParagraphElement;
const statCleared = document.getElementById('stat-cleared') as HTMLSpanElement;
const statTime = document.getElementById('stat-time') as HTMLSpanElement;
const statCombo = document.getElementById('stat-combo') as HTMLSpanElement;
const btnWinPrimary = document.getElementById('btn-win-primary') as HTMLButtonElement;
const btnWinHome = document.getElementById('btn-win-home') as HTMLButtonElement;

const modalLose = document.getElementById('modal-lose') as HTMLDivElement;
const newRecordBadge = document.getElementById('new-record-badge') as HTMLDivElement;
const loseTitle = document.getElementById('lose-title') as HTMLHeadingElement;
const loseSub = document.getElementById('lose-sub') as HTMLParagraphElement;
const loseCleared = document.getElementById('lose-cleared') as HTMLSpanElement;
const loseTime = document.getElementById('lose-time') as HTMLSpanElement;
const loseCombo = document.getElementById('lose-combo') as HTMLSpanElement;
const btnReplayLose = document.getElementById('btn-replay-lose') as HTMLButtonElement;
const btnLoseHome = document.getElementById('btn-lose-home') as HTMLButtonElement;

const saveData = loadSave();
let lastWinStageId = 1;

function syncHomeUi(): void {
  homeTotalStars.textContent = String(getTotalStars(saveData));
  homeBestEndless.textContent = String(saveData.bestEndless);
  hudBestEndless.textContent = String(saveData.bestEndless);
  const label = saveData.currentStage === 5 ? 'BOSS关' : `第${saveData.currentStage}关`;
  btnHomePlay.textContent = `开始挑战 · ${label}`;

  homeSoundOn.classList.toggle('hidden', saveData.muted);
  homeSoundOff.classList.toggle('hidden', !saveData.muted);

  // Build 5-stage select list (all 5 directly playable!)
  stageGrid.innerHTML = '';
  for (const st of STAGES) {
    const stars = saveData.stars[st.id] || 0;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `stage-item-btn${st.isBoss ? ' boss-card' : ''}`;
    btn.dataset.stageId = String(st.id);

    const starHtml = [1, 2, 3]
      .map((n) => `<span class="${n <= stars ? 'lit' : ''}">★</span>`)
      .join('');

    btn.innerHTML = `
      <div class="stage-item-left">
        <span class="stage-num-badge">${st.isBoss ? 'BOSS' : st.id}</span>
        <div class="stage-meta">
          <span class="stage-item-name">${st.shortTitle}</span>
          <span class="stage-item-sub">${st.subtitle}</span>
        </div>
      </div>
      <div class="stage-item-stars">${starHtml}</div>
    `;
    btn.addEventListener('click', () => {
      gameScene.playUiSfx('ui_confirm');
      modalStages.classList.add('hidden');
      startStage(st.id);
    });
    stageGrid.appendChild(btn);
  }
}

let toastTimer: number | undefined;
function showToast(msg: string): void {
  gameToast.textContent = msg;
  gameToast.classList.remove('hidden');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    gameToast.classList.add('hidden');
  }, 1800);
}

function renderHud(state: HudState): void {
  screenHome.classList.toggle('hidden', !state.onHome);
  if (state.onHome) {
    syncHomeUi();
  }

  stageTrack.classList.toggle('hidden', state.mode === 'endless');
  endlessBadge.classList.toggle('hidden', state.mode !== 'endless');
  hudBestEndless.textContent = String(state.bestEndless);

  // Update 1-2-3-4-BOSS tracker
  const nodes = stageTrack.querySelectorAll<HTMLElement>('.stage-node');
  nodes.forEach((node) => {
    const id = Number(node.dataset.stage);
    const isActive = state.mode === 'stage' && state.stageId === id;
    const isCleared = (saveData.stars[id] || 0) > 0;
    node.classList.toggle('active', isActive);
    node.classList.toggle('cleared', !isActive && isCleared);
    if (id === 5) {
      node.textContent = 'BOSS';
    } else {
      node.textContent = !isActive && isCleared ? '✓' : String(id);
    }
  });

  stageTitleEl.textContent = state.stageTitle;
  hudClockEl.textContent = state.clockLabel;
  hudClockEl.classList.remove('phase-1', 'phase-2', 'phase-3');
  hudClockEl.classList.add(`phase-${state.clockPhase}`);

  if (state.mode === 'endless') {
    progressFill.classList.remove('boss-hp');
    progressFill.style.width = '100%';
    progressLabel.textContent = state.subGoalLabel
      ? `已驳回 ${state.cleared} · ${state.subGoalLabel}`
      : `无尽摸鱼 · 已驳回 ${state.cleared} 份`;
  } else if (state.isBoss) {
    const hpLeft = Math.max(0, state.target - state.cleared);
    const pct = Math.max(0, Math.min(100, (hpLeft / Math.max(1, state.target)) * 100));
    progressFill.classList.add('boss-hp');
    progressFill.style.width = `${pct.toFixed(1)}%`;
    const tag = state.bossShieldActive
      ? '护盾减伤70%'
      : state.bossWeakActive
        ? '破防×2暴击!'
        : `P${state.bossPhase}`;
    progressLabel.textContent = `HP ${hpLeft}/${state.target} · ${tag}`;
  } else {
    progressFill.classList.remove('boss-hp');
    const pct = Math.min(100, (state.cleared / Math.max(1, state.target)) * 100);
    progressFill.style.width = `${pct.toFixed(1)}%`;
    progressLabel.textContent = state.subGoalLabel
      ? `${state.cleared}/${state.target} · ${state.subGoalLabel}`
      : `驳回需求: ${state.cleared}/${state.target}`;
  }

  countBomb.textContent = `×${state.bombCount}`;
  countShuffle.textContent = `×${state.shuffleCount}`;
  countFreeze.textContent = `×${state.freezeCount}`;
  btnBomb.disabled = !state.started || state.bombCount <= 0;
  btnShuffle.disabled = !state.started || state.shuffleCount <= 0;
  btnFreeze.disabled = !state.started || state.freezeCount <= 0;
  btnBomb.classList.toggle('active-mode', state.bombMode);
  bombBanner.classList.toggle('hidden', !state.bombMode);

  iconSoundOn.classList.toggle('hidden', state.muted);
  iconSoundOff.classList.toggle('hidden', !state.muted);
  homeSoundOn.classList.toggle('hidden', state.muted);
  homeSoundOff.classList.toggle('hidden', !state.muted);

  modalPause.classList.toggle('hidden', !state.paused);
}

function renderCombo(state: ComboUiState): void {
  comboBar.classList.toggle('hidden', state.combo <= 0);
  if (state.combo <= 0) return;
  comboText.textContent = `COMBO ×${state.combo}`;
  comboFill.style.width = `${Math.round(state.ratio * 100)}%`;
  comboPill.classList.toggle('idle', false);
  comboPill.classList.toggle('active', !state.fever);
  comboPill.classList.toggle('fever', state.fever);
  feverTag.classList.toggle('hidden', !state.fever);
  comboFill.classList.toggle('fever', state.fever);
}

function renderFreeze(remainingSec: number): void {
  if (remainingSec > 0.05) {
    freezePill.classList.remove('hidden');
    freezeLabel.textContent = `请假冻结中 ${remainingSec.toFixed(1)}s`;
  } else {
    freezePill.classList.add('hidden');
  }
}

function renderRush(active: boolean): void {
  rushBanner.classList.toggle('hidden', !active);
}

function renderLayout(metrics: LayoutMetrics): void {
  comboBar.style.top = `${metrics.comboBarTop}px`;
  freezePill.style.top = `${metrics.freezePillTop}px`;
  rushBanner.style.top = `${metrics.freezePillTop + 26}px`;
}

function renderEndModal(stats: GameEndStats): void {
  if (stats.won) {
    lastWinStageId = stats.stageId;
    if (stats.mode === 'stage' && stats.stageId >= 1 && stats.stageId <= 5) {
      saveData.stars[stats.stageId] = Math.max(saveData.stars[stats.stageId] || 0, stats.stars);
      if (stats.stageId >= saveData.currentStage && stats.stageId < 5) {
        saveData.currentStage = stats.stageId + 1;
      }
      writeSave(saveData);
    }

    statCleared.textContent = `${stats.cleared}`;
    statTime.textContent = `${stats.elapsedSec}s`;
    statCombo.textContent = `${stats.maxCombo}连`;
    const stars = winStars.querySelectorAll('.star-svg');
    stars.forEach((s, idx) => s.classList.toggle('lit', idx < stats.stars));

    const isFinalBoss = stats.stageId === 5;
    masterBadge.classList.toggle('hidden', !isFinalBoss);
    winSub.textContent = isFinalBoss
      ? '甲方爸爸已被彻底击退，恭喜解锁全勤下班大师！'
      : '所有临时需求已成功驳回，准备迎接下一关挑战！';
    btnWinPrimary.textContent = isFinalBoss ? '挑战无尽摸鱼' : '下一关';

    modalWin.classList.remove('hidden');
  } else {
    if (stats.mode === 'endless' && stats.cleared > saveData.bestEndless) {
      saveData.bestEndless = stats.cleared;
      writeSave(saveData);
      gameScene.setBestEndless(saveData.bestEndless);
    }

    newRecordBadge.classList.toggle('hidden', !stats.isNewRecord);
    loseTitle.textContent = stats.mode === 'endless' ? '摸鱼止步于此！' : '被迫通宵…';
    loseSub.textContent =
      stats.mode === 'endless'
        ? `本局共驳回 ${stats.cleared} 份需求，历史最高 ${saveData.bestEndless} 份！`
        : '需求堆积如山，已被卷入通宵加班漩涡！';
    loseCleared.textContent =
      stats.mode === 'endless' ? `${stats.cleared}份` : `${stats.cleared}/${stats.target}`;
    loseTime.textContent = `${stats.elapsedSec}s`;
    loseCombo.textContent = `${stats.maxCombo}连`;
    modalLose.classList.remove('hidden');
  }
}

const gameScene = new GameScene();
let lastEndlessPersistMs = 0;
let endlessPersistTimer: number | undefined;
function persistBestEndlessThrottled(best: number): void {
  if (best <= saveData.bestEndless) return;
  saveData.bestEndless = best;
  hudBestEndless.textContent = String(best);
  homeBestEndless.textContent = String(best);
  const now = Date.now();
  const elapsed = now - lastEndlessPersistMs;
  if (elapsed >= 800) {
    lastEndlessPersistMs = now;
    writeSave(saveData);
  } else {
    window.clearTimeout(endlessPersistTimer);
    endlessPersistTimer = window.setTimeout(() => {
      lastEndlessPersistMs = Date.now();
      writeSave(saveData);
    }, 800 - elapsed);
  }
}

function renderEndlessBuffModal(
  weekDayLabel: string,
  propGranted: string,
  options: EndlessBuffOption[]
): void {
  buffCyclePill.textContent = weekDayLabel;
  buffPropBonus.textContent = `周目补给：已获得 ${propGranted}！请选择 1 项本局永久强化`;
  buffGrid.innerHTML = '';
  for (const opt of options) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'buff-opt-btn';
    btn.dataset.buffId = opt.id;
    btn.innerHTML = `
      <div class="buff-opt-head">
        <span class="buff-opt-name">${opt.name}</span>
        <span class="buff-opt-tag">${opt.tag}</span>
      </div>
      <div class="buff-opt-desc">${opt.desc}</div>
    `;
    btn.addEventListener('click', () => {
      gameScene.playUiSfx('ui_confirm');
      modalBuff.classList.add('hidden');
      gameScene.applyEndlessBuff(opt.id);
    });
    buffGrid.appendChild(btn);
  }
  modalBuff.classList.remove('hidden');
}

gameScene.setCallbacks({
  onHudUpdate: renderHud,
  onComboUpdate: renderCombo,
  onFreezeUpdate: renderFreeze,
  onRushUpdate: renderRush,
  onLayoutUpdate: renderLayout,
  onToast: showToast,
  onGameEnd: renderEndModal,
  onEndlessRecordUpdate: persistBestEndlessThrottled,
  onEndlessBuffPrompt: renderEndlessBuffModal,
});

const phaserRoot = document.getElementById('phaser-root') as HTMLDivElement;

function getViewportMetrics() {
  const cssW = Math.max(300, Math.round(phaserRoot.clientWidth || 390));
  const cssH = Math.max(480, Math.round(phaserRoot.clientHeight || 844));
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  const bufW = Math.round(cssW * dpr);
  const bufH = Math.round(cssH * dpr);
  return { cssW, cssH, dpr, bufW, bufH };
}

const initM = getViewportMetrics();
gameScene.setInitialState(
  initM.cssW,
  initM.cssH,
  initM.dpr,
  initM.bufW,
  initM.bufH,
  saveData.currentStage,
  saveData.bestEndless,
  saveData.muted,
  saveData.settings
);

const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.WEBGL,
  parent: phaserRoot,
  width: initM.bufW,
  height: initM.bufH,
  backgroundColor: '#161a28',
  pixelArt: false,
  antialias: true,
  antialiasGL: true,
  roundPixels: false,
  scale: {
    mode: Phaser.Scale.NONE,
    autoCenter: Phaser.Scale.NO_CENTER,
  },
  physics: {
    default: 'matter',
    matter: {
      gravity: { x: 0, y: 1.05 },
      enableSleeping: false,
      debug: false,
    },
  },
  scene: [gameScene],
};

const game = new Phaser.Game(config);

let lastSyncKey = '';
function syncCanvasSize(): void {
  const m = getViewportMetrics();
  const key = `${m.cssW}x${m.cssH}@${m.dpr}`;
  if (game.canvas) {
    game.canvas.style.width = `${m.cssW}px`;
    game.canvas.style.height = `${m.cssH}px`;
  }
  if (key !== lastSyncKey) {
    lastSyncKey = key;
    if (game.scale.width !== m.bufW || game.scale.height !== m.bufH) {
      game.scale.resize(m.bufW, m.bufH);
    }
    game.scale.updateBounds();
    gameScene.applyViewportLayout(m.cssW, m.cssH, m.dpr, m.bufW, m.bufH);
  } else {
    game.scale.updateBounds();
  }
}

game.events.once(Phaser.Core.Events.READY, () => {
  syncCanvasSize();
  syncHomeUi();
});

// Force-unlock & prewarm WebAudio on very first touch/pointerdown (home or in-game) for zero-latency mobile SFX
const forceUnlockAudio = () => {
  gameScene.unlockAudioContext();
};
document.addEventListener('pointerdown', forceUnlockAudio, { capture: true, passive: true });
document.addEventListener('touchstart', forceUnlockAudio, { capture: true, passive: true });

if (typeof ResizeObserver !== 'undefined') {
  const ro = new ResizeObserver(() => syncCanvasSize());
  ro.observe(phaserRoot);
}
window.addEventListener('resize', syncCanvasSize);

function hideAllModals(): void {
  modalWin.classList.add('hidden');
  modalLose.classList.add('hidden');
  modalPause.classList.add('hidden');
  modalStages.classList.add('hidden');
  modalSettings.classList.add('hidden');
  modalBuff.classList.add('hidden');
  gameScene.setSettingsOpen(false);
}

// --- Settings UI & Persistence ---
function syncSettingsUi(): void {
  const s = saveData.settings;
  toggleBgm.classList.toggle('on', s.bgmEnabled);
  toggleBgm.setAttribute('aria-checked', String(s.bgmEnabled));
  const bgmPct = Math.round(s.bgmVolume * 100);
  sliderBgm.value = String(bgmPct);
  sliderBgm.disabled = !s.bgmEnabled;
  valBgm.textContent = `${bgmPct}%`;

  toggleSfx.classList.toggle('on', s.sfxEnabled);
  toggleSfx.setAttribute('aria-checked', String(s.sfxEnabled));
  const sfxPct = Math.round(s.sfxVolume * 100);
  sliderSfx.value = String(sfxPct);
  sliderSfx.disabled = !s.sfxEnabled;
  valSfx.textContent = `${sfxPct}%`;

  toggleVoice.classList.toggle('on', s.voiceEnabled);
  toggleVoice.setAttribute('aria-checked', String(s.voiceEnabled));

  toggleHaptics.classList.toggle('on', s.hapticsEnabled);
  toggleHaptics.setAttribute('aria-checked', String(s.hapticsEnabled));

  toggleShake.classList.toggle('on', s.screenShakeEnabled);
  toggleShake.setAttribute('aria-checked', String(s.screenShakeEnabled));
}

function commitSettings(): void {
  writeSave(saveData);
  syncSettingsUi();
  gameScene.applySettings(saveData.settings);
}

function openSettings(): void {
  gameScene.playUiSfx('ui_pause');
  syncSettingsUi();
  modalSettings.classList.remove('hidden');
  gameScene.setSettingsOpen(true);
}

function closeSettings(): void {
  gameScene.playUiSfx('ui_unpause');
  modalSettings.classList.add('hidden');
  gameScene.setSettingsOpen(false);
}

// Anti-click-through backdrop close (down & up both on backdrop)
let settingsBackdropDown = false;
modalSettings.addEventListener('pointerdown', (e) => {
  settingsBackdropDown = e.target === modalSettings;
});
modalSettings.addEventListener('pointerup', (e) => {
  if (settingsBackdropDown && e.target === modalSettings) {
    closeSettings();
  }
  settingsBackdropDown = false;
});

toggleBgm.addEventListener('click', () => {
  saveData.settings.bgmEnabled = !saveData.settings.bgmEnabled;
  commitSettings();
  gameScene.playUiSfx('ui_click');
});
sliderBgm.addEventListener('input', () => {
  saveData.settings.bgmVolume = Number(sliderBgm.value) / 100;
  commitSettings();
});
toggleSfx.addEventListener('click', () => {
  saveData.settings.sfxEnabled = !saveData.settings.sfxEnabled;
  commitSettings();
  gameScene.playUiSfx('ui_click');
});
sliderSfx.addEventListener('input', () => {
  saveData.settings.sfxVolume = Number(sliderSfx.value) / 100;
  commitSettings();
});
toggleVoice.addEventListener('click', () => {
  saveData.settings.voiceEnabled = !saveData.settings.voiceEnabled;
  commitSettings();
  gameScene.playUiSfx('ui_click');
});
toggleHaptics.addEventListener('click', () => {
  saveData.settings.hapticsEnabled = !saveData.settings.hapticsEnabled;
  commitSettings();
  gameScene.playUiSfx('ui_click');
});
toggleShake.addEventListener('click', () => {
  saveData.settings.screenShakeEnabled = !saveData.settings.screenShakeEnabled;
  commitSettings();
  gameScene.playUiSfx('ui_click');
});
btnSettings.addEventListener('click', openSettings);
btnHomeSettings.addEventListener('click', openSettings);
btnCloseSettings.addEventListener('click', closeSettings);
btnSettingsDone.addEventListener('click', closeSettings);

// --- One-Tap Fullscreen API (with graceful iOS Safari fallback toast) ---
type FullscreenDoc = Document & {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
};
type FullscreenEl = HTMLElement & {
  webkitRequestFullscreen?: () => Promise<void> | void;
};

function isFullscreenActive(): boolean {
  const doc = document as FullscreenDoc;
  return Boolean(doc.fullscreenElement || doc.webkitFullscreenElement);
}

function syncFullscreenIcons(): void {
  const active = isFullscreenActive();
  document.querySelectorAll('.fs-enter').forEach((el) => el.classList.toggle('hidden', active));
  document.querySelectorAll('.fs-exit').forEach((el) => el.classList.toggle('hidden', !active));
}

async function handleToggleFullscreen(): Promise<void> {
  const doc = document as FullscreenDoc;
  const target = document.documentElement as FullscreenEl;
  try {
    if (isFullscreenActive()) {
      if (doc.exitFullscreen) await doc.exitFullscreen();
      else if (doc.webkitExitFullscreen) await doc.webkitExitFullscreen();
    } else if (target.requestFullscreen) {
      await target.requestFullscreen();
    } else if (target.webkitRequestFullscreen) {
      await target.webkitRequestFullscreen();
    } else {
      showToast('可点击浏览器菜单“添加到主屏幕”体验沉浸全屏');
      return;
    }
  } catch {
    showToast('可点击浏览器菜单“添加到主屏幕”体验沉浸全屏');
  }
  syncFullscreenIcons();
  syncCanvasSize();
}

document.addEventListener('fullscreenchange', () => {
  syncFullscreenIcons();
  syncCanvasSize();
});
document.addEventListener('webkitfullscreenchange', () => {
  syncFullscreenIcons();
  syncCanvasSize();
});

btnFullscreen.addEventListener('click', () => {
  gameScene.playUiSfx('ui_click');
  void handleToggleFullscreen();
});
btnHomeFullscreen.addEventListener('click', () => {
  gameScene.playUiSfx('ui_click');
  void handleToggleFullscreen();
});
syncSettingsUi();
syncFullscreenIcons();

function startStage(stageId: number): void {
  hideAllModals();
  screenHome.classList.add('hidden');
  gameScene.launchStage(stageId);
}

function goHome(): void {
  hideAllModals();
  syncHomeUi();
  gameScene.returnToHome();
}

function handleToggleMute(): void {
  const muted = gameScene.toggleMute();
  saveData.muted = muted;
  writeSave(saveData);
  syncHomeUi();
  if (!muted) {
    gameScene.playUiSfx('ui_click');
  }
}

btnHomePlay.addEventListener('click', () => {
  gameScene.playUiSfx('ui_confirm');
  startStage(saveData.currentStage);
});
btnOpenStages.addEventListener('click', () => {
  gameScene.playUiSfx('ui_click');
  syncHomeUi();
  modalStages.classList.remove('hidden');
});
btnCloseStages.addEventListener('click', () => {
  gameScene.playUiSfx('ui_unpause');
  modalStages.classList.add('hidden');
});
btnStartEndless.addEventListener('click', () => {
  gameScene.playUiSfx('ui_confirm');
  startStage(0);
});
btnHomeMute.addEventListener('click', handleToggleMute);

btnPause.addEventListener('click', () => {
  const paused = gameScene.togglePause();
  gameScene.playUiSfx(paused ? 'ui_pause' : 'ui_unpause');
});
btnResume.addEventListener('click', () => {
  const paused = gameScene.togglePause();
  gameScene.playUiSfx(paused ? 'ui_pause' : 'ui_unpause');
});
btnRestartPause.addEventListener('click', () => {
  gameScene.playUiSfx('ui_confirm');
  hideAllModals();
  gameScene.restartGame();
});
btnHomePause.addEventListener('click', () => {
  gameScene.playUiSfx('ui_click');
  goHome();
});

btnMute.addEventListener('click', handleToggleMute);
btnBomb.addEventListener('click', () => {
  gameScene.playUiSfx('ui_click');
  gameScene.toggleBombMode();
});
btnCancelBomb.addEventListener('click', () => {
  gameScene.playUiSfx('ui_click');
  gameScene.cancelBombMode();
});
btnShuffle.addEventListener('click', () => {
  gameScene.playUiSfx('ui_click');
  gameScene.useShuffleProp();
});
btnFreeze.addEventListener('click', () => {
  gameScene.playUiSfx('ui_click');
  gameScene.useFreezeProp();
});

btnWinPrimary.addEventListener('click', () => {
  gameScene.playUiSfx('ui_confirm');
  if (lastWinStageId >= 5) {
    startStage(0); // Endless!
  } else {
    startStage(lastWinStageId + 1);
  }
});
btnWinHome.addEventListener('click', () => {
  gameScene.playUiSfx('ui_click');
  goHome();
});

btnReplayLose.addEventListener('click', () => {
  gameScene.playUiSfx('ui_confirm');
  hideAllModals();
  gameScene.restartGame();
});
btnLoseHome.addEventListener('click', () => {
  gameScene.playUiSfx('ui_click');
  goHome();
});
