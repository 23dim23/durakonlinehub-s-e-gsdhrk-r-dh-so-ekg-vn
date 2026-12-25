import { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2, Pause } from 'lucide-react';
import { GameTableView } from './components/GameTableView';
import { JoinRoomModal } from './components/JoinRoomModal';
import { LobbyView } from './components/LobbyView';
import { ResultModal } from './components/ResultModal';
import { SettingsSheet } from './components/SettingsSheet';
import { computeMatchScore } from './game/gameEngine';
import {
  BotTransport,
  WebSocketPvPTransport,
  isPvpServerConfigured,
  type GameTransport,
} from './game/transport';
import { hubBridge } from './services/hubBridge';
import { sound } from './services/sound';
import {
  DEFAULT_GAME_STATE,
  type DeckThemeId,
  type GameSnapshot,
  type HandSortMode,
  type MatchMode,
  type MoveAction,
  type PersistedGameState,
  type TableThemeId,
} from './types/game';

type ScreenMode = 'loading' | 'lobby' | 'waiting_room' | 'playing';

interface MatchSummary {
  outcome: 'win' | 'loss' | 'draw';
  stakeCoins: number;
  payoutCoins: number | null;
  score: number;
  durationSec: number;
  boutNumber: number;
  discardCount: number;
}

export default function App() {
  const [screen, setScreen] = useState<ScreenMode>('loading');
  const [username, setUsername] = useState('Игрок');
  const [balance, setBalance] = useState(1500);
  const [gameState, setGameState] = useState<PersistedGameState>(DEFAULT_GAME_STATE);
  const [selectedStake, setSelectedStake] = useState<number>(DEFAULT_GAME_STATE.lastStake);
  const [snapshot, setSnapshot] = useState<GameSnapshot | null>(null);
  const [summary, setSummary] = useState<MatchSummary | null>(null);
  const [isPaused, setIsPaused] = useState(false);
  const [isLockingStake, setIsLockingStake] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [leaveConfirmOpen, setLeaveConfirmOpen] = useState(false);
  const [pvpModal, setPvpModal] = useState<{ open: boolean; mode: 'create' | 'join' | 'quick' }>({
    open: false,
    mode: 'create',
  });
  const [waitingMessage, setWaitingMessage] = useState('Подключение к PvP-серверу…');
  const [toast, setToast] = useState<string | null>(null);

  const transportRef = useRef<GameTransport | null>(null);
  const matchStartedAtRef = useRef<number>(0);
  const pendingLaunchRef = useRef<{
    mode: MatchMode;
    pvpAction?: 'create_room' | 'join_room' | 'quick_match';
    roomCode?: string;
    stakeCoins: number;
  } | null>(null);
  const finishedReportedRef = useRef(false);
  const toastTimerRef = useRef<number | null>(null);
  const lastModeRef = useRef<MatchMode>('bot');
  const lastStakeRef = useRef<number>(DEFAULT_GAME_STATE.lastStake);
  const usernameRef = useRef<string>('Игрок');

  const pvpReady = isPvpServerConfigured();

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 3000);
  }, []);

  const persistState = useCallback((next: PersistedGameState) => {
    setGameState(next);
    sound.setEnabled(next.settings.soundEnabled);
    hubBridge.saveGameState(next);
  }, []);

  const handleSnapshot = useCallback(
    (
      next: GameSnapshot,
      event?: 'attack' | 'defend' | 'throw_in' | 'bito' | 'take' | 'finish_throw_in' | 'init',
    ) => {
      setSnapshot(next);

      if (event === 'init') sound.deal();
      else if (event === 'attack' || event === 'throw_in') sound.cardPlay();
      else if (event === 'defend') sound.cardDefend();
      else if (event === 'bito') sound.bitoSweep();
      else if (event === 'take' || event === 'finish_throw_in') sound.takeCards();

      if (next.phase === 'finished' && next.outcome && !finishedReportedRef.current) {
        finishedReportedRef.current = true;
        const durationSec = Math.max(1, (Date.now() - matchStartedAtRef.current) / 1000);
        const score = computeMatchScore(
          next.outcome,
          next.boutNumber,
          next.discardCount,
          durationSec,
        );

        if (next.outcome === 'win') sound.win();
        else if (next.outcome === 'draw') sound.draw();
        else sound.loss();

        setSummary({
          outcome: next.outcome,
          stakeCoins: next.stakeCoins,
          payoutCoins: null,
          score,
          durationSec,
          boutNumber: next.boutNumber,
          discardCount: next.discardCount,
        });

        hubBridge.finishMatch({
          score,
          result: next.outcome === 'loss' ? 'loss' : 'win',
          durationSec,
          mode: next.mode,
          stakeCoins: next.stakeCoins,
          outcome: next.outcome,
          roomCode: next.roomCode,
        });
      }
    },
    [],
  );

  const launchTransport = useCallback(
    (matchId: string, stakeCoins: number, mode: MatchMode, pvpAction?: 'create_room' | 'join_room' | 'quick_match', roomCode?: string) => {
      transportRef.current?.dispose();
      finishedReportedRef.current = false;
      setSummary(null);
      matchStartedAtRef.current = Date.now();
      lastModeRef.current = mode;
      lastStakeRef.current = stakeCoins;

      if (mode === 'bot') {
        const bot = new BotTransport({
          onSnapshot: handleSnapshot,
          onError: (msg) => showToast(msg),
        });
        transportRef.current = bot;
        setScreen('playing');
        hubBridge.startHeartbeat();
        bot.startMatch({
          matchId,
          stakeCoins,
          opponentName: 'Бот Виктор',
          playerName: usernameRef.current,
        });
        return;
      }

      const pvp = new WebSocketPvPTransport({
        onSnapshot: (snap, ev) => {
          setScreen('playing');
          handleSnapshot(snap, ev);
        },
        onStatusChange: (status, message) => {
          if (status === 'connecting' || status === 'waiting_room') {
            setWaitingMessage(message || 'Ожидаем соперника…');
            setScreen('waiting_room');
          } else if (status === 'disconnected') {
            showToast(message || 'Соединение потеряно');
            setScreen('lobby');
          }
        },
        onError: (msg) => showToast(msg),
      });
      transportRef.current = pvp;
      setWaitingMessage('Подключение к PvP-серверу…');
      setScreen('waiting_room');
      hubBridge.startHeartbeat();
      pvp.startRoom(pvpAction || 'create_room', {
        matchId,
        stakeCoins,
        roomCode,
        playerName: usernameRef.current,
      });
    },
    [handleSnapshot, showToast],
  );

  // Connect HUB_BRIDGE_V1 once on mount
  useEffect(() => {
    const disconnect = hubBridge.connect({
      onInit: (payload) => {
        const nextName = payload.user?.username || 'Игрок';
        usernameRef.current = nextName;
        setUsername(nextName);
        if (typeof payload.user?.coins === 'number') {
          setBalance(payload.user.coins);
        }

        const mergedState: PersistedGameState = {
          selectedDeckTheme:
            payload.gameState?.selectedDeckTheme || DEFAULT_GAME_STATE.selectedDeckTheme,
          selectedTableTheme:
            payload.gameState?.selectedTableTheme || DEFAULT_GAME_STATE.selectedTableTheme,
          lastStake:
            typeof payload.gameState?.lastStake === 'number'
              ? payload.gameState.lastStake
              : DEFAULT_GAME_STATE.lastStake,
          settings: {
            soundEnabled:
              typeof payload.soundEnabled === 'boolean'
                ? payload.soundEnabled
                : payload.gameState?.settings?.soundEnabled ?? true,
            handSort: payload.gameState?.settings?.handSort || 'suit',
            autoPass: payload.gameState?.settings?.autoPass ?? false,
          },
        };

        setGameState(mergedState);
        setSelectedStake(mergedState.lastStake);
        sound.setEnabled(mergedState.settings.soundEnabled);
        setScreen('lobby');
      },
      onPause: () => {
        setIsPaused(true);
        transportRef.current?.setPaused(true);
      },
      onResume: () => {
        setIsPaused(false);
        transportRef.current?.setPaused(false);
      },
      onAudioToggle: (enabled) => {
        sound.setEnabled(enabled);
        setGameState((prev) => ({
          ...prev,
          settings: { ...prev.settings, soundEnabled: enabled },
        }));
      },
      onStakeLocked: (payload) => {
        setIsLockingStake(false);
        setBalance(payload.newBalance);
        const launch = pendingLaunchRef.current;
        pendingLaunchRef.current = null;
        if (launch) {
          launchTransport(
            payload.matchId,
            payload.stakeCoins,
            launch.mode,
            launch.pvpAction,
            launch.roomCode,
          );
        }
      },
      onStakeRejected: (payload) => {
        setIsLockingStake(false);
        pendingLaunchRef.current = null;
        sound.error();
        showToast(payload.reason || 'Ставка отклонена хабом');
      },
      onMatchSettled: (payload) => {
        setBalance(payload.newBalance);
        setSummary((prev) =>
          prev
            ? {
                ...prev,
                payoutCoins: payload.payoutCoins,
              }
            : prev,
        );
      },
      onAchievementUnlocked: (payload) => {
        if (!payload.alreadyUnlocked) {
          showToast(
            payload.title ? `Достижение: ${payload.title}` : 'Новое достижение открыто',
          );
        }
      },
      onPurchaseFailed: (payload) => {
        showToast(payload.reason || 'Покупка не выполнена');
      },
      onPurchaseGranted: () => {
        showToast('Покупка активирована');
      },
      onStateError: () => {
        // Keep errors unobtrusive
      },
    });

    return () => {
      disconnect();
      transportRef.current?.dispose();
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, [launchTransport, showToast]);

  const beginMatchWithStake = useCallback(
    (mode: MatchMode, stakeCoins: number, pvpAction?: 'create_room' | 'join_room' | 'quick_match', roomCode?: string) => {
      if (isLockingStake) return;
      if (stakeCoins > balance) {
        sound.error();
        showToast('Недостаточно монет для выбранной ставки');
        return;
      }
      setIsLockingStake(true);
      pendingLaunchRef.current = { mode, stakeCoins, pvpAction, roomCode };
      hubBridge.lockStake(stakeCoins, mode, roomCode);
    },
    [balance, isLockingStake, showToast],
  );

  const handleSelectStake = (stake: number) => {
    setSelectedStake(stake);
    persistState({ ...gameState, lastStake: stake });
  };

  const handleChangeDeck = (deck: DeckThemeId) => {
    persistState({ ...gameState, selectedDeckTheme: deck });
  };

  const handleChangeTable = (table: TableThemeId) => {
    persistState({ ...gameState, selectedTableTheme: table });
  };

  const handleChangeSort = (handSort: HandSortMode) => {
    persistState({ ...gameState, settings: { ...gameState.settings, handSort } });
  };

  const handleToggleSort = () => {
    const nextSort: HandSortMode = gameState.settings.handSort === 'suit' ? 'rank' : 'suit';
    handleChangeSort(nextSort);
  };

  const handleToggleSound = () => {
    const nextEnabled = !gameState.settings.soundEnabled;
    persistState({
      ...gameState,
      settings: { ...gameState.settings, soundEnabled: nextEnabled },
    });
  };

  const handleMove = (action: MoveAction) => {
    if (!transportRef.current) return;
    const res = transportRef.current.sendMove(action);
    if (!res.accepted && res.reason) {
      sound.error();
      showToast(res.reason);
    }
  };

  const handleConfirmLeave = () => {
    setLeaveConfirmOpen(false);
    const activeSnapshot = snapshot;
    const wasUnfinished = activeSnapshot && activeSnapshot.phase !== 'finished';

    transportRef.current?.leaveMatch();
    transportRef.current = null;

    if (wasUnfinished && !finishedReportedRef.current) {
      finishedReportedRef.current = true;
      const durationSec = Math.max(1, (Date.now() - matchStartedAtRef.current) / 1000);
      hubBridge.finishMatch({
        score: 0,
        result: 'abort',
        durationSec,
        mode: activeSnapshot.mode,
        stakeCoins: activeSnapshot.stakeCoins,
        outcome: 'loss',
        roomCode: activeSnapshot.roomCode,
      });
    } else {
      hubBridge.stopHeartbeat();
    }

    setSnapshot(null);
    setSummary(null);
    setScreen('lobby');
  };

  const handleOpenPvp = (mode: 'create' | 'join' | 'quick') => {
    if (!pvpReady || mode === 'join') {
      setPvpModal({ open: true, mode });
      return;
    }
    beginMatchWithStake('pvp', selectedStake, mode === 'create' ? 'create_room' : 'quick_match');
  };

  const handlePlayAgain = () => {
    setSummary(null);
    beginMatchWithStake(lastModeRef.current, lastStakeRef.current);
  };

  const handleReturnLobby = () => {
    transportRef.current?.leaveMatch();
    transportRef.current = null;
    hubBridge.stopHeartbeat();
    setSnapshot(null);
    setSummary(null);
    setScreen('lobby');
  };

  return (
    <div className="relative h-[100dvh] w-full overflow-hidden bg-[#0B0E14] text-[#F1F5F9]">
      {screen === 'loading' && (
        <div className="h-full w-full flex flex-col items-center justify-center lobby-backdrop gap-3">
          <Loader2 className="w-7 h-7 text-[#00D2FF] animate-spin" />
          <p className="text-sm font-medium text-slate-300">Загрузка стола…</p>
        </div>
      )}

      {screen === 'lobby' && (
        <LobbyView
          username={username}
          balance={balance}
          selectedStake={selectedStake}
          deckTheme={gameState.selectedDeckTheme}
          tableTheme={gameState.selectedTableTheme}
          soundEnabled={gameState.settings.soundEnabled}
          pvpReady={pvpReady}
          isLockingStake={isLockingStake}
          onSelectStake={handleSelectStake}
          onStartBot={() => beginMatchWithStake('bot', selectedStake)}
          onOpenPvp={handleOpenPvp}
          onToggleSound={handleToggleSound}
          onOpenSettings={() => setSettingsOpen(true)}
        />
      )}

      {screen === 'waiting_room' && (
        <div className="h-full w-full flex flex-col items-center justify-center px-6 text-center lobby-backdrop gap-4">
          <Loader2 className="w-8 h-8 text-[#00D2FF] animate-spin" />
          <h2 className="font-display text-lg font-bold text-white">{waitingMessage}</h2>
          <p className="text-sm text-slate-400 max-w-xs">
            Как только второй игрок подключится, сервер раздаст карты.
          </p>
          <button
            type="button"
            onClick={handleConfirmLeave}
            className="mt-2 min-h-[46px] px-6 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-sm font-semibold text-white cursor-pointer"
          >
            Отменить поиск
          </button>
        </div>
      )}

      {screen === 'playing' && snapshot && (
        <GameTableView
          snapshot={snapshot}
          deckTheme={gameState.selectedDeckTheme}
          tableTheme={gameState.selectedTableTheme}
          handSort={gameState.settings.handSort}
          soundEnabled={gameState.settings.soundEnabled}
          onMove={handleMove}
          onToggleSort={handleToggleSort}
          onToggleSound={handleToggleSound}
          onOpenSettings={() => setSettingsOpen(true)}
          onRequestLeave={() => {
            if (snapshot.phase === 'finished') handleReturnLobby();
            else setLeaveConfirmOpen(true);
          }}
        />
      )}

      {/* Result summary overlay */}
      {summary && (
        <ResultModal
          open={Boolean(summary)}
          outcome={summary.outcome}
          stakeCoins={summary.stakeCoins}
          payoutCoins={summary.payoutCoins}
          score={summary.score}
          durationSec={summary.durationSec}
          boutNumber={summary.boutNumber}
          discardCount={summary.discardCount}
          onPlayAgain={handlePlayAgain}
          onReturnLobby={handleReturnLobby}
        />
      )}

      {/* Settings & Rules sheet */}
      <SettingsSheet
        open={settingsOpen}
        gameState={gameState}
        onClose={() => setSettingsOpen(false)}
        onChangeDeck={handleChangeDeck}
        onChangeTable={handleChangeTable}
        onChangeSort={handleChangeSort}
        onToggleSound={handleToggleSound}
      />

      {/* Online PvP room modal */}
      <JoinRoomModal
        open={pvpModal.open}
        pvpReady={pvpReady}
        mode={pvpModal.mode}
        stakeCoins={selectedStake}
        onClose={() => setPvpModal((prev) => ({ ...prev, open: false }))}
        onSubmitCode={(code) => {
          setPvpModal((prev) => ({ ...prev, open: false }));
          beginMatchWithStake('pvp', selectedStake, 'join_room', code);
        }}
        onStartBotFallback={() => {
          setPvpModal((prev) => ({ ...prev, open: false }));
          beginMatchWithStake('bot', selectedStake);
        }}
      />

      {/* In-app Leave confirmation dialog (no window.confirm) */}
      {leaveConfirmOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs"
          onClick={() => setLeaveConfirmOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Выйти из партии"
        >
          <div
            className="w-full max-w-xs bg-[#111620] border border-white/12 rounded-2xl p-5 text-center animate-sheet-up"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="font-display text-base font-bold text-white">Покинуть партию?</h2>
            <p className="text-xs leading-relaxed text-slate-300 mt-2 mb-5">
              Текущий матч будет завершён как отменённый, очки за него не начислятся.
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setLeaveConfirmOpen(false)}
                className="min-h-[46px] rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-sm font-semibold text-white cursor-pointer"
              >
                Остаться
              </button>
              <button
                type="button"
                onClick={handleConfirmLeave}
                className="min-h-[46px] rounded-xl bg-[#C8282B] hover:bg-[#DC3538] text-sm font-bold text-white cursor-pointer"
              >
                Выйти
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Hub pause overlay */}
      {isPaused && (
        <div
          className="fixed inset-0 z-[60] flex flex-col items-center justify-center bg-[#0B0E14]/88 backdrop-blur-sm gap-3"
          role="status"
          aria-live="polite"
        >
          <Pause className="w-9 h-9 text-[#00D2FF]" />
          <p className="font-display text-lg font-bold text-white">Пауза</p>
          <p className="text-xs text-slate-400">Игра возобновится после закрытия окна хаба</p>
        </div>
      )}

      {/* Lightweight toast notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-16 left-1/2 -translate-x-1/2 z-[70] max-w-[90vw] px-4 py-2.5 rounded-xl bg-[#161D2B] border border-[#00D2FF]/35 text-xs font-semibold text-white shadow-[0_10px_28px_rgba(0,0,0,0.55)] text-center animate-card-enter"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
