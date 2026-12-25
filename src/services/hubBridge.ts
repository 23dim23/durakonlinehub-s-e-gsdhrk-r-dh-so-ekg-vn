import {
  DEFAULT_GAME_STATE,
  type FinishResult,
  type MatchMode,
  type MatchOutcome,
  type PersistedGameState,
} from '../types/game';

export const HUB_PROTOCOL = 'HUB_BRIDGE_V1';
export const GAME_ID = 'durak_online';
export const GAME_VERSION = '1.0.0';
export const ALLOWED_HUB_ORIGIN = 'https://gamehubtg-orinao-icjnvsl-e-pkwnd.karpenkoov32.workers.dev';
const STANDALONE_STATE_KEY = 'durak_online_standalone_state_v1';
const STANDALONE_BALANCE_KEY = 'durak_online_standalone_balance_v1';
const MAX_SAVED_STATE_BYTES = 16 * 1024;
const SAVE_THROTTLE_MS = 1400;
const HEARTBEAT_INTERVAL_MS = 15000;

export interface HubUser {
  id: number;
  username: string;
  avatarUrl?: string;
  equippedSkins: string[];
  coins?: number;
}

export interface HubEnvelope<T = unknown> {
  protocol: typeof HUB_PROTOCOL;
  type: string;
  requestId: string;
  payload: T;
}

export interface GameInitPayload {
  sessionToken: string;
  gameId: string;
  user: HubUser;
  locale?: string;
  soundEnabled?: boolean;
  theme?: string;
  gameState?: Partial<PersistedGameState> | null;
}

export interface StakeLockedPayload {
  matchId: string;
  stakeCoins: number;
  potCoins: number;
  newBalance: number;
}

export interface StakeRejectedPayload {
  reason: string;
}

export interface MatchSettledPayload {
  matchId: string;
  outcome: MatchOutcome;
  payoutCoins: number;
  newBalance: number;
}

export interface PurchaseGrantedPayload {
  itemId: string;
  grantedAt: string;
}

export interface PurchaseFailedPayload {
  itemId: string;
  reason: string;
}

export interface AchievementUnlockedPayload {
  achievementId: string;
  title?: string;
  rewardCoins?: number;
  rewardXp?: number;
  alreadyUnlocked?: boolean;
}

export interface HubCallbacks {
  onInit?: (payload: GameInitPayload, isStandalone: boolean) => void;
  onPause?: () => void;
  onResume?: () => void;
  onAudioToggle?: (soundEnabled: boolean) => void;
  onStakeLocked?: (payload: StakeLockedPayload) => void;
  onStakeRejected?: (payload: StakeRejectedPayload) => void;
  onMatchSettled?: (payload: MatchSettledPayload) => void;
  onPurchaseGranted?: (payload: PurchaseGrantedPayload) => void;
  onPurchaseFailed?: (payload: PurchaseFailedPayload) => void;
  onAchievementUnlocked?: (payload: AchievementUnlockedPayload) => void;
  onStateSaved?: () => void;
  onStateError?: (reason: string) => void;
}

export interface FinishMatchInput {
  score: number;
  result: FinishResult;
  durationSec: number;
  mode: MatchMode;
  stakeCoins: number;
  outcome: MatchOutcome;
  roomCode?: string;
}

function makeRequestId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
}

function getOriginFromUrl(url: string): string | null {
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
}

function isLocalDevHost(): boolean {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname;
  return host === 'localhost' || host === '127.0.0.1' || host.endsWith('.local');
}

function sanitizePersistedState(raw?: Partial<PersistedGameState> | null): PersistedGameState {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_GAME_STATE, settings: { ...DEFAULT_GAME_STATE.settings } };
  }
  const deck =
    raw.selectedDeckTheme === 'classic' ||
    raw.selectedDeckTheme === 'obsidian' ||
    raw.selectedDeckTheme === 'gold'
      ? raw.selectedDeckTheme
      : DEFAULT_GAME_STATE.selectedDeckTheme;
  const table =
    raw.selectedTableTheme === 'emerald' ||
    raw.selectedTableTheme === 'graphite' ||
    raw.selectedTableTheme === 'burgundy'
      ? raw.selectedTableTheme
      : DEFAULT_GAME_STATE.selectedTableTheme;
  const lastStake =
    typeof raw.lastStake === 'number' && Number.isFinite(raw.lastStake) && raw.lastStake >= 0
      ? Math.floor(raw.lastStake)
      : DEFAULT_GAME_STATE.lastStake;
  const settingsRaw = raw.settings;
  return {
    selectedDeckTheme: deck,
    selectedTableTheme: table,
    lastStake,
    settings: {
      soundEnabled:
        typeof settingsRaw?.soundEnabled === 'boolean'
          ? settingsRaw.soundEnabled
          : DEFAULT_GAME_STATE.settings.soundEnabled,
      handSort:
        settingsRaw?.handSort === 'rank' || settingsRaw?.handSort === 'suit'
          ? settingsRaw.handSort
          : DEFAULT_GAME_STATE.settings.handSort,
      autoPass:
        typeof settingsRaw?.autoPass === 'boolean'
          ? settingsRaw.autoPass
          : DEFAULT_GAME_STATE.settings.autoPass,
    },
  };
}

class HubBridgeService {
  public readonly isInsideHub: boolean;
  private trustedOrigins: Set<string>;
  private targetOrigin: string;
  private callbacks: HubCallbacks = {};
  private initialized = false;
  private standaloneMode = false;
  private sessionToken = '';
  private sessionFinished = false;
  private activeMatchId: string | null = null;
  private activeStakeCoins = 0;
  private heartbeatTimer: number | null = null;
  private initFallbackTimer: number | null = null;
  private lastSaveAt = 0;
  private pendingSaveState: PersistedGameState | null = null;
  private pendingSaveTimer: number | null = null;
  private standaloneBalance = 1500;
  private messageHandler: ((event: MessageEvent) => void) | null = null;

  constructor() {
    this.isInsideHub = typeof window !== 'undefined' && window.parent !== window;
    this.trustedOrigins = new Set([ALLOWED_HUB_ORIGIN]);

    const refOrigin =
      typeof document !== 'undefined' && document.referrer
        ? getOriginFromUrl(document.referrer)
        : null;

    if (refOrigin && (refOrigin === ALLOWED_HUB_ORIGIN || isLocalDevHost())) {
      this.trustedOrigins.add(refOrigin);
    }

    if (refOrigin && refOrigin === ALLOWED_HUB_ORIGIN) {
      this.targetOrigin = ALLOWED_HUB_ORIGIN;
    } else if (refOrigin && isLocalDevHost()) {
      this.targetOrigin = refOrigin;
    } else {
      this.targetOrigin = ALLOWED_HUB_ORIGIN;
    }

    this.standaloneBalance = this.readStandaloneBalance();
  }

  private readStandaloneBalance(): number {
    try {
      const saved = window.localStorage.getItem(STANDALONE_BALANCE_KEY);
      if (saved) {
        const parsed = Number.parseInt(saved, 10);
        if (Number.isFinite(parsed) && parsed >= 0) return parsed;
      }
    } catch {
      // Ignore storage access errors in strict iframes
    }
    return 1500;
  }

  private writeStandaloneBalance(balance: number): void {
    this.standaloneBalance = Math.max(0, Math.floor(balance));
    try {
      window.localStorage.setItem(STANDALONE_BALANCE_KEY, String(this.standaloneBalance));
    } catch {
      // Ignore storage access errors
    }
  }

  private readStandaloneState(): PersistedGameState {
    try {
      const raw = window.localStorage.getItem(STANDALONE_STATE_KEY);
      if (raw) {
        return sanitizePersistedState(JSON.parse(raw) as Partial<PersistedGameState>);
      }
    } catch {
      // Ignore parse/storage errors
    }
    return sanitizePersistedState(null);
  }

  private writeStandaloneState(state: PersistedGameState): void {
    try {
      const json = JSON.stringify(state);
      if (new Blob([json]).size <= MAX_SAVED_STATE_BYTES) {
        window.localStorage.setItem(STANDALONE_STATE_KEY, json);
      }
    } catch {
      // Ignore storage errors
    }
  }

  public isStandalone(): boolean {
    return this.standaloneMode;
  }

  public connect(callbacks: HubCallbacks): () => void {
    this.callbacks = callbacks;

    if (this.messageHandler) {
      window.removeEventListener('message', this.messageHandler);
    }

    this.messageHandler = (event: MessageEvent) => {
      if (!this.isInsideHub) return;
      if (event.source !== window.parent) return;
      if (!this.isOriginTrusted(event.origin)) return;

      const data = event.data as HubEnvelope | null | undefined;
      if (!data || data.protocol !== HUB_PROTOCOL || typeof data.type !== 'string') return;

      // Once a real trusted hub replies, lock onto its origin for outgoing messages.
      if (event.origin && this.trustedOrigins.has(event.origin)) {
        this.targetOrigin = event.origin;
      }

      this.handleIncomingMessage(data);
    };

    window.addEventListener('message', this.messageHandler);

    if (this.isInsideHub) {
      this.send('GAME_READY', { gameId: GAME_ID, version: GAME_VERSION });

      // If opened inside an unrelated preview iframe (not NEXUS PLAY) that never sends GAME_INIT,
      // gracefully enter standalone test mode so preview stays responsive.
      const refOrigin =
        typeof document !== 'undefined' && document.referrer
          ? getOriginFromUrl(document.referrer)
          : null;
      const isKnownNexusOrigin = refOrigin === ALLOWED_HUB_ORIGIN;

      if (!isKnownNexusOrigin && !this.initialized) {
        this.initFallbackTimer = window.setTimeout(() => {
          if (!this.initialized) {
            this.activateStandalone();
          }
        }, 1000);
      }
    } else {
      window.setTimeout(() => {
        if (!this.initialized) {
          this.activateStandalone();
        }
      }, 0);
    }

    return () => {
      if (this.messageHandler) {
        window.removeEventListener('message', this.messageHandler);
        this.messageHandler = null;
      }
      this.stopHeartbeat();
      if (this.initFallbackTimer !== null) {
        window.clearTimeout(this.initFallbackTimer);
        this.initFallbackTimer = null;
      }
      if (this.pendingSaveTimer !== null) {
        window.clearTimeout(this.pendingSaveTimer);
        this.pendingSaveTimer = null;
      }
    };
  }

  private isOriginTrusted(origin: string): boolean {
    if (!origin) return false;
    return this.trustedOrigins.has(origin);
  }

  private activateStandalone(): void {
    this.initialized = true;
    this.standaloneMode = true;
    this.sessionToken = `standalone-${makeRequestId()}`;
    this.sessionFinished = false;
    const savedState = this.readStandaloneState();

    this.callbacks.onInit?.(
      {
        sessionToken: this.sessionToken,
        gameId: GAME_ID,
        user: {
          id: 10001,
          username: 'Игрок',
          equippedSkins: [],
          coins: this.standaloneBalance,
        },
        locale: 'ru',
        soundEnabled: savedState.settings.soundEnabled,
        theme: 'dark',
        gameState: savedState,
      },
      true,
    );
  }

  private handleIncomingMessage(message: HubEnvelope): void {
    switch (message.type) {
      case 'GAME_INIT': {
        if (this.initFallbackTimer !== null) {
          window.clearTimeout(this.initFallbackTimer);
          this.initFallbackTimer = null;
        }
        const payload = message.payload as GameInitPayload;
        this.initialized = true;
        this.standaloneMode = false;
        this.sessionToken = payload.sessionToken || '';
        this.sessionFinished = false;
        this.callbacks.onInit?.(
          {
            ...payload,
            gameState: sanitizePersistedState(payload.gameState),
          },
          false,
        );
        break;
      }
      case 'HUB_PAUSE':
        this.callbacks.onPause?.();
        break;
      case 'HUB_RESUME':
        this.callbacks.onResume?.();
        break;
      case 'AUDIO_TOGGLE': {
        const payload = message.payload as { soundEnabled?: boolean };
        if (typeof payload?.soundEnabled === 'boolean') {
          this.callbacks.onAudioToggle?.(payload.soundEnabled);
        }
        break;
      }
      case 'STAKE_LOCKED': {
        const payload = message.payload as StakeLockedPayload;
        this.activeMatchId = payload.matchId;
        this.activeStakeCoins = payload.stakeCoins;
        this.callbacks.onStakeLocked?.(payload);
        break;
      }
      case 'STAKE_REJECTED': {
        const payload = message.payload as StakeRejectedPayload;
        this.callbacks.onStakeRejected?.(payload);
        break;
      }
      case 'MATCH_SETTLED': {
        const payload = message.payload as MatchSettledPayload;
        this.activeMatchId = null;
        this.activeStakeCoins = 0;
        this.callbacks.onMatchSettled?.(payload);
        break;
      }
      case 'PURCHASE_GRANTED':
        this.callbacks.onPurchaseGranted?.(message.payload as PurchaseGrantedPayload);
        break;
      case 'PURCHASE_FAILED':
        this.callbacks.onPurchaseFailed?.(message.payload as PurchaseFailedPayload);
        break;
      case 'ACHIEVEMENT_UNLOCKED':
        this.callbacks.onAchievementUnlocked?.(message.payload as AchievementUnlockedPayload);
        break;
      case 'GAME_STATE_SAVED':
        this.callbacks.onStateSaved?.();
        break;
      case 'GAME_STATE_ERROR': {
        const payload = message.payload as { reason?: string; message?: string };
        this.callbacks.onStateError?.(payload?.reason || payload?.message || 'Ошибка сохранения');
        break;
      }
      default:
        break;
    }
  }

  private send<T>(type: string, payload: T): string {
    const requestId = makeRequestId();
    if (!this.isInsideHub || this.standaloneMode) {
      return requestId;
    }
    const envelope: HubEnvelope<T> = {
      protocol: HUB_PROTOCOL,
      type,
      requestId,
      payload,
    };
    try {
      window.parent.postMessage(envelope, this.targetOrigin);
    } catch {
      // Prevent runtime crashes if parent refuses message
    }
    return requestId;
  }

  public startHeartbeat(): void {
    this.stopHeartbeat();
    this.heartbeatTimer = window.setInterval(() => {
      if (!this.sessionToken || this.sessionFinished) return;
      this.send('GAME_HEARTBEAT', { sessionToken: this.sessionToken });
    }, HEARTBEAT_INTERVAL_MS);
  }

  public stopHeartbeat(): void {
    if (this.heartbeatTimer !== null) {
      window.clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  public lockStake(stakeCoins: number, mode: MatchMode, roomCode?: string): void {
    const safeStake = Math.max(0, Math.floor(stakeCoins));
    this.sessionFinished = false;

    if (this.standaloneMode) {
      if (safeStake > this.standaloneBalance) {
        this.callbacks.onStakeRejected?.({ reason: 'Недостаточно монет для выбранной ставки.' });
        return;
      }
      const matchId = `local-${makeRequestId()}`;
      this.activeMatchId = matchId;
      this.activeStakeCoins = safeStake;
      this.writeStandaloneBalance(this.standaloneBalance - safeStake);
      this.sessionToken = `standalone-${makeRequestId()}`;
      this.callbacks.onStakeLocked?.({
        matchId,
        stakeCoins: safeStake,
        potCoins: safeStake * 2,
        newBalance: this.standaloneBalance,
      });
      return;
    }

    this.send('MATCH_LOCK_STAKE', {
      stakeCoins: safeStake,
      mode,
      ...(roomCode ? { roomCode } : {}),
    });
  }

  public saveGameState(state: PersistedGameState): void {
    const sanitized = sanitizePersistedState(state);
    this.pendingSaveState = sanitized;

    const flush = () => {
      const next = this.pendingSaveState;
      if (!next) return;
      this.pendingSaveState = null;
      this.lastSaveAt = Date.now();

      if (this.standaloneMode) {
        this.writeStandaloneState(next);
        this.callbacks.onStateSaved?.();
        return;
      }

      const payload = { state: next };
      try {
        const sizeBytes = new Blob([JSON.stringify(payload)]).size;
        if (sizeBytes > MAX_SAVED_STATE_BYTES) {
          this.callbacks.onStateError?.('Превышен лимит размера сохранения (16 КБ).');
          return;
        }
      } catch {
        return;
      }
      this.send('SAVE_GAME_STATE', payload);
    };

    const elapsed = Date.now() - this.lastSaveAt;
    if (elapsed >= SAVE_THROTTLE_MS) {
      if (this.pendingSaveTimer !== null) {
        window.clearTimeout(this.pendingSaveTimer);
        this.pendingSaveTimer = null;
      }
      flush();
    } else if (this.pendingSaveTimer === null) {
      this.pendingSaveTimer = window.setTimeout(() => {
        this.pendingSaveTimer = null;
        flush();
      }, SAVE_THROTTLE_MS - elapsed);
    }
  }

  public finishMatch(input: FinishMatchInput): void {
    this.stopHeartbeat();
    if (this.sessionFinished) return;
    this.sessionFinished = true;

    const durationSec = Math.max(1, Math.round(input.durationSec));
    const maxSafeScore = durationSec * 120;
    const score =
      input.result === 'abort'
        ? 0
        : Math.max(0, Math.min(Math.round(input.score), maxSafeScore));

    if (this.standaloneMode) {
      let payout = 0;
      if (input.result !== 'abort' && this.activeStakeCoins > 0) {
        if (input.outcome === 'win') payout = this.activeStakeCoins * 2;
        else if (input.outcome === 'draw') payout = this.activeStakeCoins;
      } else if (input.result === 'abort' && this.activeStakeCoins > 0) {
        // In bot training abort returns stake
        payout = input.mode === 'bot' ? this.activeStakeCoins : 0;
      }
      if (payout > 0) {
        this.writeStandaloneBalance(this.standaloneBalance + payout);
      }
      const matchId = this.activeMatchId || `local-${makeRequestId()}`;
      this.activeMatchId = null;
      this.activeStakeCoins = 0;
      this.callbacks.onMatchSettled?.({
        matchId,
        outcome: input.outcome,
        payoutCoins: payout,
        newBalance: this.standaloneBalance,
      });
      return;
    }

    this.send('GAME_FINISH', {
      sessionToken: this.sessionToken,
      score,
      result: input.result,
      durationSec,
      telemetry: {
        mode: input.mode,
        stakeCoins: input.stakeCoins,
        outcome: input.outcome,
        ...(input.roomCode ? { roomCode: input.roomCode } : {}),
        cheatFlag: false,
      },
    });
  }

  public requestPurchase(itemId: string, context: string): void {
    if (this.standaloneMode) {
      this.callbacks.onPurchaseFailed?.({
        itemId,
        reason: 'Покупки доступны внутри игрового хаба NEXUS PLAY.',
      });
      return;
    }
    this.send('REQUEST_PURCHASE', { itemId, context });
  }

  public unlockAchievement(achievementId: string): void {
    if (this.standaloneMode) return;
    this.send('UNLOCK_ACHIEVEMENT', { achievementId });
  }

  public reportError(code: string, message: string): void {
    this.send('GAME_ERROR', { code, message });
  }
}

export const hubBridge = new HubBridgeService();
