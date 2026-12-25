import { Volume2, VolumeX, X } from 'lucide-react';
import type { DeckThemeId, HandSortMode, PersistedGameState, TableThemeId } from '../types/game';

interface SettingsSheetProps {
  open: boolean;
  gameState: PersistedGameState;
  onClose: () => void;
  onChangeDeck: (theme: DeckThemeId) => void;
  onChangeTable: (theme: TableThemeId) => void;
  onChangeSort: (mode: HandSortMode) => void;
  onToggleSound: () => void;
}

const DECK_OPTIONS: Array<{ id: DeckThemeId; label: string; swatch: string }> = [
  { id: 'classic', label: 'Классика', swatch: 'bg-[#FAF8F3] border-[#C8282B]' },
  { id: 'obsidian', label: 'Неон', swatch: 'bg-[#121824] border-[#00D2FF]' },
  { id: 'gold', label: 'Золото', swatch: 'bg-[#F6EBD4] border-[#C9A25B]' },
];

const TABLE_OPTIONS: Array<{ id: TableThemeId; label: string; swatch: string }> = [
  { id: 'emerald', label: 'Изумруд', swatch: 'bg-[#0D3B2E]' },
  { id: 'graphite', label: 'Графит', swatch: 'bg-[#151B24]' },
  { id: 'burgundy', label: 'Бордо', swatch: 'bg-[#2C1018]' },
];

export function SettingsSheet({
  open,
  gameState,
  onClose,
  onChangeDeck,
  onChangeTable,
  onChangeSort,
  onToggleSound,
}: SettingsSheetProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-xs"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Настройки и правила"
    >
      <div
        className="w-full sm:max-w-md max-h-[88dvh] overflow-y-auto bg-[#111620] border-t sm:border border-white/10 rounded-t-3xl sm:rounded-2xl p-5 pb-safe animate-sheet-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 bg-white/15 rounded-full mx-auto mb-4 sm:hidden" />

        <div className="flex items-center justify-between mb-5">
          <h2 className="font-display text-lg font-bold text-white">Настройки стола</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть настройки"
            className="w-10 h-10 flex items-center justify-center rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Table Felt Theme */}
        <div className="mb-5">
          <p className="text-xs font-semibold text-slate-400 mb-2.5">Цвет сукна</p>
          <div className="grid grid-cols-3 gap-2.5">
            {TABLE_OPTIONS.map((opt) => {
              const active = gameState.selectedTableTheme === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeTable(opt.id)}
                  className={`min-h-[48px] px-3 py-2 rounded-xl border flex flex-col items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                    active
                      ? 'border-[#00D2FF] bg-[#00D2FF]/10 text-white'
                      : 'border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/[0.06]'
                  }`}
                >
                  <span className={`w-6 h-3 rounded-sm border border-white/25 ${opt.swatch}`} />
                  <span className="text-xs font-semibold whitespace-nowrap">{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Deck Theme */}
        <div className="mb-5">
          <p className="text-xs font-semibold text-slate-400 mb-2.5">Стиль колоды</p>
          <div className="grid grid-cols-3 gap-2.5">
            {DECK_OPTIONS.map((opt) => {
              const active = gameState.selectedDeckTheme === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeDeck(opt.id)}
                  className={`min-h-[48px] px-3 py-2 rounded-xl border flex flex-col items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                    active
                      ? 'border-[#00D2FF] bg-[#00D2FF]/10 text-white'
                      : 'border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/[0.06]'
                  }`}
                >
                  <span className={`w-5 h-6 rounded-[3px] border-2 ${opt.swatch}`} />
                  <span className="text-xs font-semibold whitespace-nowrap">{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Hand sort & Sound */}
        <div className="grid grid-cols-1 gap-3 mb-5">
          <div className="flex items-center justify-between py-2 border-t border-white/8">
            <span className="text-sm font-medium text-slate-200">Сортировка карт</span>
            <div className="flex items-center gap-1 p-1 bg-white/5 rounded-lg">
              {(['suit', 'rank'] as HandSortMode[]).map((mode) => {
                const active = gameState.settings.handSort === mode;
                return (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => onChangeSort(mode)}
                    className={`min-h-[34px] px-3 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      active ? 'bg-[#00D2FF] text-[#0B0E14]' : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {mode === 'suit' ? 'По масти' : 'По старшинству'}
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            onClick={onToggleSound}
            className="w-full min-h-[48px] px-4 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 flex items-center justify-between text-sm font-medium text-slate-100 transition-colors cursor-pointer"
          >
            <span>Звуковые эффекты</span>
            <span className="flex items-center gap-2 text-xs font-semibold text-[#00D2FF]">
              {gameState.settings.soundEnabled ? (
                <>
                  <Volume2 className="w-4 h-4" />
                  Вкл
                </>
              ) : (
                <>
                  <VolumeX className="w-4 h-4 text-slate-400" />
                  <span className="text-slate-400">Выкл</span>
                </>
              )}
            </span>
          </button>
        </div>

        {/* Short Rules */}
        <div className="pt-4 border-t border-white/8">
          <p className="text-xs font-semibold text-slate-400 mb-2">Правила · Подкидной (36 карт)</p>
          <ul className="space-y-1.5 text-xs leading-relaxed text-slate-300">
            <li>Первый ход делает обладатель младшего козыря.</li>
            <li>Подкидывать можно карты того же достоинства: до 5 в первом отбое и до 6 далее.</li>
            <li>Отбить карту можно старшей той же масти или любым козырем.</li>
            <li>После «Бито» игроки добирают до 6 карт (сначала атакующий) и ход переходит.</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
