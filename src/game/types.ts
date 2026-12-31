import type { GameMode } from './stages';

export type TileColor = 'coffee' | 'fish' | 'leave' | 'redbull';
export type SpecialType = 'none' | 'laser' | 'bomb' | 'resign';
export type LockType = 'none' | 'unread' | 'ice' | 'chain';

export interface HudState {
  stageId: number;
  mode: GameMode;
  stageTitle: string;
  isBoss: boolean;
  cleared: number;
  target: number;
  bestEndless: number;
  bombCount: number;
  shuffleCount: number;
  freezeCount: number;
  bombMode: boolean;
  muted: boolean;
  paused: boolean;
  started: boolean;
  onHome: boolean;
}

export interface ComboUiState {
  combo: number;
  ratio: number;
  fever: boolean;
}

export interface LayoutMetrics {
  comboBarTop: number;
  freezePillTop: number;
}

export interface GameEndStats {
  won: boolean;
  mode: GameMode;
  stageId: number;
  isBoss: boolean;
  cleared: number;
  target: number;
  elapsedSec: number;
  maxCombo: number;
  stars: number;
  isNewRecord: boolean;
  bestEndless: number;
}

export interface GameCallbacks {
  onHudUpdate: (state: HudState) => void;
  onComboUpdate: (combo: ComboUiState) => void;
  onFreezeUpdate: (remainingSec: number) => void;
  onRushUpdate: (active: boolean) => void;
  onLayoutUpdate: (metrics: LayoutMetrics) => void;
  onToast: (message: string) => void;
  onGameEnd: (stats: GameEndStats) => void;
  onEndlessRecordUpdate?: (best: number) => void;
}
