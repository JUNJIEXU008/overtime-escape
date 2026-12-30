const STORAGE_KEY = 'overtime_escape_save_v1';

export interface UserSettings {
  bgmEnabled: boolean;
  bgmVolume: number; // 0..1
  sfxEnabled: boolean;
  sfxVolume: number; // 0..1
  voiceEnabled: boolean;
  hapticsEnabled: boolean;
  screenShakeEnabled: boolean;
}

export interface SaveData {
  stars: Record<number, number>; // stageId (1..5) -> 0..3
  currentStage: number; // 1..5
  bestEndless: number;
  muted: boolean;
  settings: UserSettings;
}

export const DEFAULT_SETTINGS: UserSettings = {
  bgmEnabled: true,
  bgmVolume: 0.7,
  sfxEnabled: true,
  sfxVolume: 0.85,
  voiceEnabled: true,
  hapticsEnabled: true,
  screenShakeEnabled: true,
};

const DEFAULT_SAVE: SaveData = {
  stars: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
  currentStage: 1,
  bestEndless: 0,
  muted: false,
  settings: { ...DEFAULT_SETTINGS },
};

function clamp01(v: unknown, fallback: number): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.min(1, n));
}

export function loadSave(): SaveData {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return {
        ...DEFAULT_SAVE,
        stars: { ...DEFAULT_SAVE.stars },
        settings: { ...DEFAULT_SETTINGS },
      };
    }
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    const stars: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    if (parsed.stars && typeof parsed.stars === 'object') {
      for (const id of [1, 2, 3, 4, 5]) {
        const v = Number(parsed.stars[id] ?? 0);
        stars[id] = Number.isFinite(v) ? Math.max(0, Math.min(3, Math.round(v))) : 0;
      }
    }
    const cs = Number(parsed.currentStage ?? 1);
    const s = (parsed.settings ?? {}) as Partial<UserSettings>;
    const settings: UserSettings = {
      bgmEnabled: s.bgmEnabled !== undefined ? Boolean(s.bgmEnabled) : DEFAULT_SETTINGS.bgmEnabled,
      bgmVolume: clamp01(s.bgmVolume, DEFAULT_SETTINGS.bgmVolume),
      sfxEnabled: s.sfxEnabled !== undefined ? Boolean(s.sfxEnabled) : DEFAULT_SETTINGS.sfxEnabled,
      sfxVolume: clamp01(s.sfxVolume, DEFAULT_SETTINGS.sfxVolume),
      voiceEnabled:
        s.voiceEnabled !== undefined ? Boolean(s.voiceEnabled) : DEFAULT_SETTINGS.voiceEnabled,
      hapticsEnabled:
        s.hapticsEnabled !== undefined ? Boolean(s.hapticsEnabled) : DEFAULT_SETTINGS.hapticsEnabled,
      screenShakeEnabled:
        s.screenShakeEnabled !== undefined
          ? Boolean(s.screenShakeEnabled)
          : DEFAULT_SETTINGS.screenShakeEnabled,
    };
    return {
      stars,
      currentStage: Number.isFinite(cs) ? Math.max(1, Math.min(5, Math.round(cs))) : 1,
      bestEndless: Math.max(0, Math.round(Number(parsed.bestEndless ?? 0) || 0)),
      muted: Boolean(parsed.muted),
      settings,
    };
  } catch {
    return {
      ...DEFAULT_SAVE,
      stars: { ...DEFAULT_SAVE.stars },
      settings: { ...DEFAULT_SETTINGS },
    };
  }
}

export function writeSave(data: SaveData): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore private mode / quota errors
  }
}

export function getTotalStars(data: SaveData): number {
  return [1, 2, 3, 4, 5].reduce((sum, id) => sum + (data.stars[id] || 0), 0);
}
