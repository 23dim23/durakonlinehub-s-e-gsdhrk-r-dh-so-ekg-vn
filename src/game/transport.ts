import {
  applyMove,
  chooseBotMove,
  createInitialMatchState,
  getSnapshot,
} from './gameEngine';
import type {
  AuthoritativeMatchState,
  GameSnapshot,
  MatchMode,
  MoveAction,
} from '../types/game';

export type TransportConnectionState =
  | 'idle'
  | 'connecting'
  | 'waiting_room'
  | 'in_match'
  | 'disconnected';

export interface TransportCallbacks {
  onSnapshot: (
    snapshot: GameSnapshot,
    event?: 'attack' | 'defend' | 'throw_in' | 'bito' | 'take' | 'finish_throw_in' | 'init',
  ) => void;
  onStatusChange?: (status: TransportConnectionState, message?: string) => void;
  onError?: (message: string) => void;
}

export interface StartMatchOptions {
  matchId: string;
  stakeCoins: number;
  roomCode?: string;
  opponentName?: string;
  playerName?: string;
}

/**
 * Pure transport abstraction separating gameplay UI from local bot vs online WebSocket PvP.
 */
export interface GameTransport {
  readonly mode: MatchMode;
  startMatch(options: StartMatchOptions): void;
  sendMove(action: MoveAction): { accepted: boolean; reason?: string };
  setPaused(paused: boolean): void;
  leaveMatch(): void;
  dispose(): void;
}

/**
 * Local bot transport driven purely by gameEngine.ts.
 * Works immediately without backend or network connectivity.
 */
export class BotTransport implements GameTransport {
  public readonly mode: MatchMode = 'bot';
  private callbacks: TransportCallbacks;
  private state: AuthoritativeMatchState | null = null;
  private botTimer: number | null = null;
  private paused = false;

  constructor(callbacks: TransportCallbacks) {
    this.callbacks = callbacks;
  }

  public startMatch(options: StartMatchOptions): void {
    this.clearTimer();
    this.paused = false;
    this.state = createInitialMatchState({
      matchId: options.matchId,
      stakeCoins: options.stakeCoins,
      opponentName: options.opponentName || 'Бот Виктор',
    });
    this.callbacks.onStatusChange?.('in_match');
    this.callbacks.onSnapshot(getSnapshot(this.state), 'init');
    this.scheduleBotTurnIfNeeded();
  }

  public sendMove(action: MoveAction): { accepted: boolean; reason?: string } {
    if (!this.state) return { accepted: false, reason: 'Партия не запущена' };
    if (this.paused) return { accepted: false, reason: 'Игра на паузе' };

    const result = applyMove(this.state, 'player', action);
    if (!result.accepted) {
      return { accepted: false, reason: result.reason };
    }

    this.state = result.state;
    this.callbacks.onSnapshot(getSnapshot(this.state), result.event);
    this.clearTimer();
    this.scheduleBotTurnIfNeeded();
    return { accepted: true };
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) {
      this.clearTimer();
    } else {
      this.scheduleBotTurnIfNeeded();
    }
  }

  public leaveMatch(): void {
    this.clearTimer();
    this.state = null;
    this.callbacks.onStatusChange?.('idle');
  }

  public dispose(): void {
    this.clearTimer();
    this.state = null;
  }

  private clearTimer(): void {
    if (this.botTimer !== null) {
      window.clearTimeout(this.botTimer);
      this.botTimer = null;
    }
  }

  private scheduleBotTurnIfNeeded(): void {
    if (this.paused || !this.state || this.state.phase === 'finished') return;

    const shouldBotAct =
      (this.state.phase === 'attack' && this.state.attacker === 'opponent') ||
      (this.state.phase === 'throw_in_after_take' && this.state.attacker === 'opponent') ||
      (this.state.phase === 'defend' && this.state.attacker === 'player');

    if (!shouldBotAct) return;

    const delayMs = 680 + Math.floor(Math.random() * 340);
    this.botTimer = window.setTimeout(() => {
      this.botTimer = null;
      if (this.paused || !this.state || this.state.phase === 'finished') return;

      const move = chooseBotMove(this.state);
      if (!move) return;

      const result = applyMove(this.state, 'opponent', move);
      if (!result.accepted) return;

      this.state = result.state;
      this.callbacks.onSnapshot(getSnapshot(this.state), result.event);
      this.scheduleBotTurnIfNeeded();
    }, delayMs);
  }
}

export type PvPRoomAction = 'create_room' | 'join_room' | 'quick_match';

interface ServerWsMessage {
  type: 'room_created' | 'room_state' | 'move_rejected' | 'match_error' | 'opponent_left';
  roomCode?: string;
  snapshot?: GameSnapshot;
  event?: 'attack' | 'defend' | 'throw_in' | 'bito' | 'take' | 'finish_throw_in' | 'init';
  reason?: string;
}

export const DEFAULT_WS_URL =
  'wss://gamehubtg-orinao-icjnvsl-e-pkwnd.karpenkoov32.workers.dev/ws/durak';

export function getConfiguredWsUrl(): string {
  const url = import.meta.env.VITE_WS_URL;
  const trimmed = typeof url === 'string' ? url.trim() : '';
  return trimmed || DEFAULT_WS_URL;
}

export function isPvpServerConfigured(): boolean {
  const url = getConfiguredWsUrl();
  return url.startsWith('ws://') || url.startsWith('wss://');
}

/**
 * Authoritative WebSocket PvP transport for online rooms.
 * IMPORTANT:
 * - Client NEVER shuffles the deck or stores opponent's cards.
 * - Client sends ONLY player move actions to the server.
 * - Server broadcasts masked GameSnapshot containing only opponentCardCount.
 */
export class WebSocketPvPTransport implements GameTransport {
  public readonly mode: MatchMode = 'pvp';
  private callbacks: TransportCallbacks;
  private socket: WebSocket | null = null;
  private wsUrl: string;
  private roomCode: string | null = null;
  private paused = false;
  private reconnectAttempts = 0;
  private reconnectTimer: number | null = null;
  private intentionalClose = false;
  private lastJoinPayload: Record<string, unknown> | null = null;

  constructor(callbacks: TransportCallbacks, wsUrl: string = getConfiguredWsUrl()) {
    this.callbacks = callbacks;
    this.wsUrl = wsUrl;
  }

  public startRoom(action: PvPRoomAction, options: StartMatchOptions): void {
    if (!this.wsUrl) {
      this.callbacks.onError?.('PvP-сервер подключается. Пока доступен режим с ботом.');
      this.callbacks.onStatusChange?.('idle');
      return;
    }

    this.intentionalClose = false;
    this.lastJoinPayload = {
      type: action,
      matchId: options.matchId,
      stakeCoins: options.stakeCoins,
      roomCode: options.roomCode,
      playerName: options.playerName,
    };

    this.openSocket();
  }

  public startMatch(options: StartMatchOptions): void {
    this.startRoom(options.roomCode ? 'join_room' : 'create_room', options);
  }

  private openSocket(): void {
    this.clearReconnect();
    this.callbacks.onStatusChange?.('connecting', 'Подключение к PvP-серверу…');

    try {
      this.socket = new WebSocket(this.wsUrl);
    } catch {
      this.callbacks.onError?.('Не удалось открыть соединение с PvP-сервером.');
      this.callbacks.onStatusChange?.('disconnected');
      return;
    }

    this.socket.onopen = () => {
      this.reconnectAttempts = 0;
      if (this.lastJoinPayload) {
        this.sendRaw(this.lastJoinPayload);
      }
      this.callbacks.onStatusChange?.('waiting_room', 'Ожидаем соперника…');
    };

    this.socket.onmessage = (event) => {
      try {
        const msg = JSON.parse(String(event.data)) as ServerWsMessage;
        this.handleServerMessage(msg);
      } catch {
        // Ignore malformed messages
      }
    };

    this.socket.onerror = () => {
      this.callbacks.onError?.('Ошибка связи с сервером комнат.');
    };

    this.socket.onclose = () => {
      if (this.intentionalClose) return;
      if (this.reconnectAttempts < 3) {
        this.reconnectAttempts += 1;
        this.callbacks.onStatusChange?.('connecting', 'Восстановление соединения…');
        this.reconnectTimer = window.setTimeout(() => this.openSocket(), 1500 * this.reconnectAttempts);
      } else {
        this.callbacks.onStatusChange?.('disconnected', 'Соединение потеряно');
      }
    };
  }

  private handleServerMessage(msg: ServerWsMessage): void {
    switch (msg.type) {
      case 'room_created':
        if (msg.roomCode) {
          this.roomCode = msg.roomCode;
          this.callbacks.onStatusChange?.('waiting_room', `Комната ${msg.roomCode}`);
        }
        break;
      case 'room_state':
        if (msg.snapshot) {
          this.roomCode = msg.snapshot.roomCode || this.roomCode;
          this.callbacks.onStatusChange?.('in_match');
          this.callbacks.onSnapshot(msg.snapshot, msg.event);
        }
        break;
      case 'move_rejected':
      case 'match_error':
        this.callbacks.onError?.(msg.reason || 'Ход отклонён сервером');
        break;
      case 'opponent_left':
        this.callbacks.onError?.('Соперник покинул стол.');
        break;
      default:
        break;
    }
  }

  private sendRaw(payload: Record<string, unknown>): boolean {
    if (!this.socket || this.socket.readyState !== WebSocket.OPEN) return false;
    try {
      this.socket.send(JSON.stringify(payload));
      return true;
    } catch {
      return false;
    }
  }

  public sendMove(action: MoveAction): { accepted: boolean; reason?: string } {
    if (this.paused) return { accepted: false, reason: 'Игра на паузе' };
    const sent = this.sendRaw({
      type: 'player_move',
      roomCode: this.roomCode,
      action,
    });
    return sent
      ? { accepted: true }
      : { accepted: false, reason: 'Нет соединения с сервером' };
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
  }

  public leaveMatch(): void {
    this.intentionalClose = true;
    this.clearReconnect();
    this.sendRaw({ type: 'leave_room', roomCode: this.roomCode });
    if (this.socket) {
      this.socket.close();
      this.socket = null;
    }
    this.roomCode = null;
    this.callbacks.onStatusChange?.('idle');
  }

  public dispose(): void {
    this.leaveMatch();
  }

  private clearReconnect(): void {
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }
}
