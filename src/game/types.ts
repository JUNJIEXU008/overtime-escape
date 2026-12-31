import type { GameMode } from './stages';

export type TileColor = 'coffee' | 'fish' | 'leave' | 'redbull';
export type SpecialType = 'none' | 'laser' | 'bomb' | 'resign';
export type LockType = 'none' | 'unread' | 'ice' | 'chain';
export type EndlessBuffId =
  | 'double_espresso'
  | 'read_no_reply'
  | 'paid_poop'
  | 'rectify_office'
  | 'turbo_charge'
  | 'anti_roll_rebound';

export interface EndlessBuffOption {
  id: EndlessBuffId;
  name: string;
  desc: string;
  tag: string;
}

export interface HudState {
  stageId: number;
  mode: GameMode;
  stageTitle: string;
  clockLabel: string;
  clockPhase: 1 | 2 | 3;
  subGoalLabel: string;
  subGoalDone: boolean;
  isBoss: boolean;
  bossPhase: 1 | 2 | 3;
  bossShieldActive: boolean;
  bossWeakActive: boolean;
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
  onEndlessBuffPrompt?: (
    weekDayLabel: string,
    propGranted: string,
    options: EndlessBuffOption[]
  ) => void;
}
