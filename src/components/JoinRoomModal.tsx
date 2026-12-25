import { useState } from 'react';
import { Bot, X } from 'lucide-react';

interface JoinRoomModalProps {
  open: boolean;
  pvpReady: boolean;
  mode: 'create' | 'join' | 'quick';
  stakeCoins: number;
  onClose: () => void;
  onSubmitCode: (code: string) => void;
  onStartBotFallback: () => void;
}

export function JoinRoomModal({
  open,
  pvpReady,
  mode,
  stakeCoins,
  onClose,
  onSubmitCode,
  onStartBotFallback,
}: JoinRoomModalProps) {
  const [code, setCode] = useState('');

  if (!open) return null;

  const title =
    mode === 'create'
      ? 'Создать онлайн-стол'
      : mode === 'join'
        ? 'Войти по коду комнаты'
        : 'Быстрый поиск соперника';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-xs"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className="w-full sm:max-w-sm bg-[#111620] border-t sm:border border-white/10 rounded-t-3xl sm:rounded-2xl p-5 pb-safe animate-sheet-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display text-base font-bold text-white">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть"
            className="w-9 h-9 flex items-center justify-center rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {!pvpReady ? (
          <div className="space-y-4">
            <p className="text-sm leading-relaxed text-slate-300">
              PvP-сервер комнат сейчас подключается. Как только он станет активен, здесь можно
              будет создавать столы с кодом и играть на ставку{' '}
              <span className="font-mono-num text-[#F5B942]">{stakeCoins}</span> монет.
            </p>
            <p className="text-xs leading-relaxed text-slate-400">
              Сейчас полностью доступна тренировка против умного бота с тем же столом, ставкой и
              правилами подкидного Дурака.
            </p>
            <div className="flex flex-col gap-2.5 pt-1">
              <button
                type="button"
                onClick={onStartBotFallback}
                className="w-full min-h-[50px] px-4 rounded-xl bg-[#00D2FF] hover:bg-[#33DBFF] text-[#0B0E14] font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Bot className="w-4 h-4" />
                Играть с ботом
              </button>
              <button
                type="button"
                onClick={onClose}
                className="w-full min-h-[44px] px-4 rounded-xl bg-white/5 hover:bg-white/10 text-slate-200 font-semibold text-sm transition-colors cursor-pointer"
              >
                Закрыть
              </button>
            </div>
          </div>
        ) : (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              const normalized = code.trim().toUpperCase();
              if (normalized.length < 4) return;
              onSubmitCode(normalized);
            }}
          >
            <div>
              <label htmlFor="room-code-input" className="block text-xs font-semibold text-slate-400 mb-2">
                Код комнаты
              </label>
              <input
                id="room-code-input"
                type="text"
                inputMode="text"
                maxLength={8}
                autoFocus
                placeholder="Например: K7M4"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                className="w-full min-h-[50px] px-4 rounded-xl bg-[#0B0E14] border border-white/15 focus:border-[#00D2FF] focus:outline-none text-white font-mono-num text-lg tracking-widest uppercase placeholder:text-slate-600 placeholder:tracking-normal placeholder:font-sans placeholder:text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={code.trim().length < 4}
              className="w-full min-h-[50px] px-4 rounded-xl bg-[#00D2FF] hover:bg-[#33DBFF] disabled:opacity-40 disabled:cursor-not-allowed text-[#0B0E14] font-bold text-sm transition-colors cursor-pointer"
            >
              Войти в комнату
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
