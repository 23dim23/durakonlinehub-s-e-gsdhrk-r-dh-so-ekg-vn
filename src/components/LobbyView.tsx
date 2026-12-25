import { Bot, Coins, Plus, Search, Settings, Users, Volume2, VolumeX } from 'lucide-react';
import { PlayingCard } from './PlayingCard';
import {
  STAKE_OPTIONS,
  type DeckThemeId,
  type TableThemeId,
} from '../types/game';

interface LobbyViewProps {
  username: string;
  balance: number;
  selectedStake: number;
  deckTheme: DeckThemeId;
  tableTheme: TableThemeId;
  soundEnabled: boolean;
  pvpReady: boolean;
  isLockingStake: boolean;
  onSelectStake: (stake: number) => void;
  onStartBot: () => void;
  onOpenPvp: (mode: 'create' | 'join' | 'quick') => void;
  onToggleSound: () => void;
  onOpenSettings: () => void;
}

const PREVIEW_CARDS = [
  { id: 'prev_1', suit: 'spades' as const, rank: 14 as const },
  { id: 'prev_2', suit: 'hearts' as const, rank: 12 as const },
  { id: 'prev_3', suit: 'diamonds' as const, rank: 13 as const },
];

const TABLE_LABEL: Record<TableThemeId, string> = {
  emerald: 'Изумруд',
  graphite: 'Графит',
  burgundy: 'Бордо',
};

const DECK_LABEL: Record<DeckThemeId, string> = {
  classic: 'Классика',
  obsidian: 'Неон',
  gold: 'Золото',
};

export function LobbyView({
  username,
  balance,
  selectedStake,
  deckTheme,
  tableTheme,
  soundEnabled,
  pvpReady,
  isLockingStake,
  onSelectStake,
  onStartBot,
  onOpenPvp,
  onToggleSound,
  onOpenSettings,
}: LobbyViewProps) {
  const insufficientBalance = selectedStake > balance;

  return (
    <div className="h-[100dvh] w-full flex flex-col lobby-backdrop overflow-hidden">
      {/* Compact single-row header */}
      <header className="shrink-0 flex items-center justify-between gap-3 px-4 pt-safe h-[56px] border-b border-white/[0.06]">
        <span className="font-display text-sm sm:text-base font-bold tracking-tight text-white whitespace-nowrap shrink-0">
          Дурак Онлайн
        </span>

        <div className="flex items-center gap-2 shrink-0">
          <div
            className="flex items-center gap-1.5 px-2.5 h-9 rounded-lg bg-white/[0.05] text-[#F5B942] text-sm font-bold tabular-nums"
            title="Баланс в хабе"
          >
            <Coins className="w-4 h-4 shrink-0" />
            <span className="font-mono-num">{balance}</span>
          </div>

          <button
            type="button"
            onClick={onToggleSound}
            aria-label={soundEnabled ? 'Выключить звук' : 'Включить звук'}
            className="w-10 h-10 flex items-center justify-center rounded-xl bg-white/[0.04] hover:bg-white/[0.09] text-slate-200 transition-colors cursor-pointer"
          >
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4 text-slate-400" />}
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Настройки и правила"
            className="w-10 h-10 flex items-center justify-center rounded-xl bg-white/[0.04] hover:bg-white/[0.09] text-slate-200 transition-colors cursor-pointer"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main vertical/desktop balanced content */}
      <main className="flex-1 min-h-0 flex flex-col items-center justify-center px-4 py-4">
        <div className="w-full max-w-md lg:max-w-3xl lg:grid lg:grid-cols-[1fr_1.15fr] lg:gap-8 lg:items-center">
          {/* Visual showcase column (centered cleanly on mobile, left anchor on desktop) */}
          <div className="flex flex-col items-center text-center mb-5 lg:mb-0">
            <div className="relative h-[104px] sm:h-[118px] w-[196px] flex items-center justify-center mb-4">
              <div className="absolute -translate-x-10 rotate-[-13deg] transition-transform duration-200">
                <PlayingCard card={PREVIEW_CARDS[0]} theme={deckTheme} size="sm" />
              </div>
              <div className="relative z-10 -translate-y-2 transition-transform duration-200">
                <PlayingCard card={PREVIEW_CARDS[1]} theme={deckTheme} size="md" isTrump />
              </div>
              <div className="absolute translate-x-10 rotate-[13deg] transition-transform duration-200">
                <PlayingCard card={PREVIEW_CARDS[2]} theme={deckTheme} size="sm" />
              </div>
            </div>

            <h1 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight text-balance">
              Дурак Онлайн
            </h1>
            <p className="mt-2 text-xs sm:text-sm text-slate-400 flex items-center justify-center gap-2">
              <span>Подкидной</span>
              <span aria-hidden="true">·</span>
              <span>2 игрока</span>
              <span aria-hidden="true">·</span>
              <span>36 карт</span>
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {username} · Стол: {TABLE_LABEL[tableTheme]} · Колода: {DECK_LABEL[deckTheme]}
            </p>
          </div>

          {/* Action card column */}
          <section className="w-full bg-[#111620]/90 border border-white/[0.08] rounded-2xl p-4 sm:p-6">
            {/* Stake selector */}
            <div className="mb-4">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-slate-400">Ставка на партию</span>
                <span className="text-xs font-semibold text-[#F5B942] tabular-nums">
                  Банк: {selectedStake * 2}
                </span>
              </div>

              <div className="grid grid-cols-5 gap-1.5 p-1 bg-[#0B0E14] rounded-xl">
                {STAKE_OPTIONS.map((stake) => {
                  const active = selectedStake === stake;
                  const tooExpensive = stake > balance;
                  return (
                    <button
                      key={stake}
                      type="button"
                      onClick={() => onSelectStake(stake)}
                      className={`min-h-[44px] rounded-lg text-xs sm:text-sm font-bold font-mono-num transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#F5B942] text-[#0B0E14]'
                          : tooExpensive
                            ? 'text-slate-600 hover:text-slate-400'
                            : 'text-slate-200 hover:bg-white/[0.06]'
                      }`}
                    >
                      {stake}
                    </button>
                  );
                })}
              </div>

              {insufficientBalance && (
                <p className="mt-2 text-xs text-[#FF6B7F]">
                  Недостаточно монет на балансе — выберите меньшую ставку или 0.
                </p>
              )}
            </div>

            {/* Primary CTA: Bot training */}
            <button
              type="button"
              onClick={onStartBot}
              disabled={insufficientBalance || isLockingStake}
              className="w-full min-h-[52px] px-4 rounded-xl bg-[#00D2FF] hover:bg-[#33DBFF] disabled:opacity-45 disabled:cursor-not-allowed text-[#0B0E14] font-bold text-sm sm:text-base flex items-center justify-center gap-2 transition-transform duration-150 active:scale-[0.98] whitespace-nowrap cursor-pointer"
            >
              <Bot className="w-5 h-5 shrink-0" />
              {isLockingStake ? 'Резерв ставки…' : 'Тренировка с ботом'}
            </button>

            {/* Online PvP lobby controls */}
            <div className="mt-4 pt-4 border-t border-white/[0.07]">
              <div className="flex items-center justify-between mb-2.5">
                <span className="text-xs font-semibold text-slate-400">Онлайн (PvP)</span>
                <span className="text-[11px] text-slate-500">
                  {pvpReady ? 'Сервер подключён' : 'Сервер подключается'}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => onOpenPvp('create')}
                  disabled={insufficientBalance || isLockingStake}
                  className="min-h-[48px] px-3 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] disabled:opacity-40 border border-white/[0.08] text-white font-semibold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Plus className="w-4 h-4 text-[#00D2FF] shrink-0" />
                  Создать стол
                </button>
                <button
                  type="button"
                  onClick={() => onOpenPvp('join')}
                  disabled={insufficientBalance || isLockingStake}
                  className="min-h-[48px] px-3 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] disabled:opacity-40 border border-white/[0.08] text-white font-semibold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Users className="w-4 h-4 text-[#00D2FF] shrink-0" />
                  Войти по коду
                </button>
              </div>

              <button
                type="button"
                onClick={() => onOpenPvp('quick')}
                disabled={insufficientBalance || isLockingStake}
                className="w-full mt-2.5 min-h-[44px] px-4 rounded-xl bg-transparent hover:bg-white/[0.05] disabled:opacity-40 border border-white/[0.08] text-slate-200 font-semibold text-xs sm:text-sm flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
              >
                <Search className="w-4 h-4 text-slate-400 shrink-0" />
                Быстрый поиск соперника
              </button>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
