export type Suit = 'spades' | 'hearts' | 'diamonds' | 'clubs';
export type Rank = 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14;

export interface Card {
  id: string;
  suit: Suit;
  rank: Rank;
}

export interface TablePair {
  attack: Card;
  defense: Card | null;
}

export type PlayerSeat = 'player' | 'opponent';
export type MatchMode = 'bot' | 'pvp';
export type MatchOutcome = 'win' | 'loss' | 'draw';
export type FinishResult = 'win' | 'loss' | 'abort';

export type DeckThemeId = 'classic' | 'obsidian' | 'gold';
export type TableThemeId = 'emerald' | 'graphite' | 'burgundy';
export type HandSortMode = 'suit' | 'rank';

export interface GameSettings {
  soundEnabled: boolean;
  handSort: HandSortMode;
  autoPass: boolean;
}

export interface PersistedGameState {
  selectedDeckTheme: DeckThemeId;
  selectedTableTheme: TableThemeId;
  lastStake: number;
  settings: GameSettings;
}

export type BoutPhase =
  | 'attack' // Attacker plays initial card or throws in cards
  | 'defend' // Defender must beat uncovered cards or choose to take
  | 'throw_in_after_take' // Defender declared "Take"; attacker may throw in extra matching ranks
  | 'resolving' // Brief visual transition before clearing table
  | 'finished';

export interface GameSnapshot {
  matchId: string;
  mode: MatchMode;
  roomCode?: string;
  stakeCoins: number;
  potCoins: number;
  trumpSuit: Suit;
  trumpCard: Card | null;
  deckCount: number;
  discardCount: number;
  boutNumber: number; // 1-indexed; first bout caps attacks at 5
  firstBitoDone: boolean;
  attacker: PlayerSeat;
  phase: BoutPhase;
  table: TablePair[];
  playerHand: Card[];
  opponentCardCount: number;
  opponentName: string;
  defenderMaxCards: number; // Cards defender had at start of this bout
  outcome: MatchOutcome | null;
  loser: PlayerSeat | null;
  lastActionText: string;
  turnStartedAt: number;
  isBusy: boolean;
}

/**
 * Full authoritative internal state used only by gameEngine.ts and BotTransport.
 * In online PvP mode the client never holds opponentHand or deck.
 */
export interface AuthoritativeMatchState extends Omit<GameSnapshot, 'opponentCardCount'> {
  deck: Card[];
  discard: Card[];
  opponentHand: Card[];
}

export type MoveAction =
  | { type: 'attack'; cardId: string }
  | { type: 'defend'; cardId: string; targetAttackId: string }
  | { type: 'throw_in'; cardId: string }
  | { type: 'bito' }
  | { type: 'take' }
  | { type: 'finish_throw_in' };

export const SUIT_SYMBOLS: Record<Suit, string> = {
  spades: '♠',
  hearts: '♥',
  diamonds: '♦',
  clubs: '♣',
};

export const SUIT_LABELS_RU: Record<Suit, string> = {
  spades: 'Пики',
  hearts: 'Черви',
  diamonds: 'Бубны',
  clubs: 'Трефы',
};

export const RANK_LABELS: Record<Rank, string> = {
  6: '6',
  7: '7',
  8: '8',
  9: '9',
  10: '10',
  11: 'В',
  12: 'Д',
  13: 'К',
  14: 'Т',
};

export const STAKE_OPTIONS = [0, 50, 100, 250, 500] as const;

export const DEFAULT_GAME_STATE: PersistedGameState = {
  selectedDeckTheme: 'classic',
  selectedTableTheme: 'emerald',
  lastStake: 50,
  settings: {
    soundEnabled: true,
    handSort: 'suit',
    autoPass: false,
  },
};
