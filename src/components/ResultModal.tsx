import { Coins, RotateCcw, Trophy } from 'lucide-react';
import type { MatchOutcome } from '../types/game';

interface ResultModalProps {
  open: boolean;
  outcome: MatchOutcome;
  stakeCoins: number;
  payoutCoins: number | null;
  score: number;
  durationSec: number;
  boutNumber: number;
  discardCount: number;
  onPlayAgain: () => void;
  onReturnLobby: () => void;
}

function formatDuration(sec: number): string {
  const safe = Math.max(0, Math.round(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function ResultModal({
  open,
  outcome,
  stakeCoins,
  payoutCoins,
  score,
  durationSec,
  boutNumber,
  discardCount,
  onPlayAgain,
  onReturnLobby,
}: ResultModalProps) {
  if (!open) return null;

  const heading =
    outcome === 'win' ? 'Победа' : outcome === 'draw' ? 'Ничья' : 'Поражение';

  const subtitle =
    outcome === 'win'
      ? 'Вы сбросили все карты раньше соперника.'
      : outcome === 'draw'
        ? 'Оба игрока остались без карт одновременно.'
        : 'У соперника закончились карты первым.';

  const accentClass =
    outcome === 'win'
      ? 'text-[#F5B942]'
      : outcome === 'draw'
        ? 'text-[#00D2FF]'
        : 'text-slate-200';

  const coinDeltaText =
    stakeCoins <= 0
      ? 'Без ставки'
      : payoutCoins !== null
        ? payoutCoins > stakeCoins
          ? `+${payoutCoins - stakeCoins} монет`
          : payoutCoins === stakeCoins
            ? 'Возврат ставки'
            : `−${stakeCoins} монет`
        : 'Расчёт в хабе…';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={heading}
    >
      <div className="w-full max-w-sm bg-[#111620] border border-white/12 rounded-2xl p-6 text-center animate-sheet-up">
        <div className="w-14 h-14 mx-auto mb-3 rounded-2xl bg-white/[0.05] border border-white/10 flex items-center justify-center">
          <Trophy
            className={`w-7 h-7 ${
              outcome === 'win'
                ? 'text-[#F5B942]'
                : outcome === 'draw'
                  ? 'text-[#00D2FF]'
                  : 'text-slate-400'
            }`}
          />
        </div>

        <h2 className={`font-display text-2xl font-bold tracking-tight ${accentClass}`}>
          {heading}
        </h2>
        <p className="text-sm text-slate-300 mt-1.5 mb-5">{subtitle}</p>

        {/* Compact result breakdown */}
        <div className="grid grid-cols-2 gap-y-3 gap-x-4 py-4 px-4 rounded-xl bg-[#0B0E14] border border-white/8 text-left mb-5">
          <div>
            <p className="text-[11px] text-slate-400">Выплата</p>
            <p className="text-sm font-bold text-[#F5B942] flex items-center gap-1 mt-0.5 tabular-nums">
              <Coins className="w-3.5 h-3.5" />
              {coinDeltaText}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-slate-400">Очки хаба</p>
            <p className="text-sm font-bold text-white font-mono-num mt-0.5">{score}</p>
          </div>
          <div>
            <p className="text-[11px] text-slate-400">Время</p>
            <p className="text-sm font-semibold text-slate-200 font-mono-num mt-0.5">
              {formatDuration(durationSec)}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-slate-400">Отбоев · Карт в бито</p>
            <p className="text-sm font-semibold text-slate-200 font-mono-num mt-0.5">
              {boutNumber} · {discardCount}
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onPlayAgain}
            className="w-full min-h-[50px] px-4 rounded-xl bg-[#00D2FF] hover:bg-[#33DBFF] text-[#0B0E14] font-bold text-sm flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            Сыграть ещё
          </button>
          <button
            type="button"
            onClick={onReturnLobby}
            className="w-full min-h-[44px] px-4 rounded-xl bg-white/5 hover:bg-white/10 text-slate-200 font-semibold text-sm transition-colors whitespace-nowrap cursor-pointer"
          >
            В лобби
          </button>
        </div>
      </div>
    </div>
  );
}
