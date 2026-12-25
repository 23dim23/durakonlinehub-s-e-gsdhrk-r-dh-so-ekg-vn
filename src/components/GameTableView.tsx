import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpDown,
  Check,
  Coins,
  Hand,
  Settings,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  canCardBeat,
  canDeclareBito,
  canDeclareTake,
  canFinishThrowIn,
  getPlayableCardIds,
  getUncoveredPairs,
  sortHand,
} from '../game/gameEngine';
import {
  SUIT_LABELS_RU,
  SUIT_SYMBOLS,
  type Card,
  type DeckThemeId,
  type GameSnapshot,
  type HandSortMode,
  type MoveAction,
  type TableThemeId,
} from '../types/game';
import { CardBack, PlayingCard } from './PlayingCard';

interface GameTableViewProps {
  snapshot: GameSnapshot;
  deckTheme: DeckThemeId;
  tableTheme: TableThemeId;
  handSort: HandSortMode;
  soundEnabled: boolean;
  onMove: (action: MoveAction) => void;
  onToggleSort: () => void;
  onToggleSound: () => void;
  onOpenSettings: () => void;
  onRequestLeave: () => void;
}

const FELT_CLASS: Record<TableThemeId, string> = {
  emerald: 'felt-surface-emerald',
  graphite: 'felt-surface-graphite',
  burgundy: 'felt-surface-burgundy',
};

export function GameTableView({
  snapshot,
  deckTheme,
  tableTheme,
  handSort,
  soundEnabled,
  onMove,
  onToggleSort,
  onToggleSound,
  onOpenSettings,
  onRequestLeave,
}: GameTableViewProps) {
  const [focusedAttackId, setFocusedAttackId] = useState<string | null>(null);

  const sortedHand = useMemo(
    () => sortHand(snapshot.playerHand, snapshot.trumpSuit, handSort),
    [snapshot.playerHand, snapshot.trumpSuit, handSort],
  );

  const playableIds = useMemo(
    () => getPlayableCardIds(snapshot, 'player', sortedHand),
    [snapshot, sortedHand],
  );

  const uncoveredPairs = useMemo(
    () => getUncoveredPairs(snapshot.table),
    [snapshot.table],
  );

  const canBito = canDeclareBito(snapshot, 'player');
  const canTake = canDeclareTake(snapshot, 'player');
  const canFinishThrow = canFinishThrowIn(snapshot, 'player');
  const isPlayerDefending = snapshot.phase === 'defend' && snapshot.attacker === 'opponent';
  const isPlayerTurn =
    (snapshot.phase === 'attack' && snapshot.attacker === 'player') ||
    (snapshot.phase === 'throw_in_after_take' && snapshot.attacker === 'player') ||
    isPlayerDefending;

  // Ensure focused target stays valid among currently uncovered cards
  const activeTargetId = useMemo(() => {
    if (!isPlayerDefending || uncoveredPairs.length === 0) return null;
    if (focusedAttackId && uncoveredPairs.some((p) => p.attack.id === focusedAttackId)) {
      return focusedAttackId;
    }
    return uncoveredPairs[0].attack.id;
  }, [isPlayerDefending, uncoveredPairs, focusedAttackId]);

  const handleCardTap = (card: Card) => {
    if (!playableIds.has(card.id)) return;

    if (snapshot.phase === 'attack' && snapshot.attacker === 'player') {
      onMove({
        type: snapshot.table.length === 0 ? 'attack' : 'throw_in',
        cardId: card.id,
      });
      return;
    }

    if (snapshot.phase === 'throw_in_after_take' && snapshot.attacker === 'player') {
      onMove({ type: 'throw_in', cardId: card.id });
      return;
    }

    if (snapshot.phase === 'defend' && snapshot.attacker === 'player') {
      onMove({ type: 'throw_in', cardId: card.id });
      return;
    }

    if (isPlayerDefending) {
      // Try focused uncovered card first if this card beats it, else first beatable uncovered card
      const focusedPair = uncoveredPairs.find((p) => p.attack.id === activeTargetId);
      if (focusedPair && canCardBeat(focusedPair.attack, card, snapshot.trumpSuit)) {
        onMove({
          type: 'defend',
          cardId: card.id,
          targetAttackId: focusedPair.attack.id,
        });
        setFocusedAttackId(null);
        return;
      }

      const fallbackPair = uncoveredPairs.find((p) =>
        canCardBeat(p.attack, card, snapshot.trumpSuit),
      );
      if (fallbackPair) {
        onMove({
          type: 'defend',
          cardId: card.id,
          targetAttackId: fallbackPair.attack.id,
        });
        setFocusedAttackId(null);
      }
    }
  };

  const turnInstruction = useMemo(() => {
    if (snapshot.phase === 'finished') return snapshot.lastActionText;
    if (snapshot.phase === 'throw_in_after_take') {
      return snapshot.attacker === 'player'
        ? 'Соперник берёт — подкиньте или нажмите «Отдать»'
        : 'Вы берёте карты — ждём соперника';
    }
    if (isPlayerDefending) {
      return uncoveredPairs.length > 1
        ? 'Выберите карту на столе и карту для отбоя'
        : 'Защищайтесь или нажмите «Взять»';
    }
    if (snapshot.phase === 'defend' && snapshot.attacker === 'player') {
      return 'Соперник отбивается… можете подкинуть';
    }
    if (snapshot.phase === 'attack' && snapshot.attacker === 'player') {
      return snapshot.table.length === 0
        ? 'Ваш ход — выберите карту для атаки'
        : canBito
          ? 'Отбито — подкиньте ещё или нажмите «Бито»'
          : 'Ваш ход';
    }
    return 'Ход соперника…';
  }, [snapshot, isPlayerDefending, uncoveredPairs.length, canBito]);

  const isRedTrump = snapshot.trumpSuit === 'hearts' || snapshot.trumpSuit === 'diamonds';
  const opponentVisibleCards = Math.min(snapshot.opponentCardCount, 12);
  const opponentOverlap =
    opponentVisibleCards <= 6 ? -24 : opponentVisibleCards <= 9 ? -32 : -36;
  const handOverlap =
    sortedHand.length <= 5 ? -10 : sortedHand.length <= 7 ? -22 : sortedHand.length <= 9 ? -30 : -34;

  return (
    <div
      className={`h-[100dvh] w-full flex flex-col overflow-hidden touch-table ${FELT_CLASS[tableTheme]}`}
    >
      {/* Compact top bar (≤ 10% viewport height) */}
      <header className="shrink-0 flex items-center justify-between gap-2 px-3 pt-safe h-[50px] bg-black/25 border-b border-white/[0.08]">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onRequestLeave}
            aria-label="Покинуть стол"
            className="w-10 h-10 shrink-0 flex items-center justify-center rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-slate-100 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>

          <div className="min-w-0">
            <div className="text-xs font-bold text-white truncate">
              {snapshot.opponentName}
            </div>
            <div className="text-[11px] text-slate-300/80 tabular-nums flex items-center gap-1.5">
              <span>{snapshot.opponentCardCount} карт</span>
              {snapshot.stakeCoins > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#F5B942] inline-flex items-center gap-0.5 font-mono-num">
                    <Coins className="w-3 h-3" />
                    {snapshot.potCoins}
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {snapshot.roomCode && (
            <span className="text-[11px] font-mono-num text-[#00D2FF] mr-1">
              {snapshot.roomCode}
            </span>
          )}
          <button
            type="button"
            onClick={onToggleSound}
            aria-label={soundEnabled ? 'Выключить звук' : 'Включить звук'}
            className="w-9 h-9 flex items-center justify-center rounded-lg bg-white/[0.05] hover:bg-white/[0.11] text-slate-200 cursor-pointer"
          >
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4 text-slate-400" />}
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Настройки стола"
            className="w-9 h-9 flex items-center justify-center rounded-lg bg-white/[0.05] hover:bg-white/[0.11] text-slate-200 cursor-pointer"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Opponent fanned hand */}
      <section className="shrink-0 h-[72px] sm:h-[86px] flex items-center justify-center px-4 pt-2">
        {snapshot.opponentCardCount > 0 ? (
          <div className="flex items-center justify-center">
            {Array.from({ length: opponentVisibleCards }).map((_, idx) => {
              const mid = (opponentVisibleCards - 1) / 2;
              const angle = (idx - mid) * 2.6;
              const lift = Math.abs(idx - mid) * 1.4;
              return (
                <div
                  key={idx}
                  style={{
                    marginLeft: idx === 0 ? 0 : opponentOverlap,
                    transform: `translateY(${lift}px) rotate(${angle}deg)`,
                  }}
                >
                  <CardBack theme={deckTheme} size="xs" />
                </div>
              );
            })}
          </div>
        ) : (
          <span className="text-xs font-semibold text-white/60">У соперника нет карт</span>
        )}
      </section>

      {/* Center felt arena: Deck/Trump + Battle Pairs + Discard */}
      <main className="flex-1 min-h-0 flex flex-col justify-center px-3 sm:px-6 lg:px-10">
        <div className="w-full max-w-4xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 sm:gap-6">
          {/* Deck & Trump strip (compact row above battle zone on phone, vertical column on desktop) */}
          <div className="w-full sm:w-auto flex sm:flex-col items-center justify-between sm:justify-center gap-3 px-1">
            {/* Draw deck + peeking trump */}
            <div className="flex items-center gap-3">
              <div className="relative w-[82px] h-[68px] flex items-center">
                {snapshot.deckCount > 0 && snapshot.trumpCard ? (
                  <>
                    <div className="absolute left-[22px] rotate-90 origin-center scale-[0.88]">
                      <PlayingCard
                        card={snapshot.trumpCard}
                        theme={deckTheme}
                        isTrump
                        size="xs"
                      />
                    </div>
                    {snapshot.deckCount > 1 && (
                      <div className="relative z-10 flex items-center justify-center">
                        <CardBack theme={deckTheme} size="xs" />
                        <span className="absolute inset-0 flex items-center justify-center font-mono-num text-xs font-bold text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)]">
                          {snapshot.deckCount}
                        </span>
                      </div>
                    )}
                  </>
                ) : (
                  <div
                    className={`w-[50px] h-[64px] rounded-lg border border-dashed border-white/25 bg-black/15 flex flex-col items-center justify-center ${
                      isRedTrump ? 'text-[#FF6B7F]' : 'text-white/90'
                    }`}
                    title={`Козырь: ${SUIT_LABELS_RU[snapshot.trumpSuit]}`}
                  >
                    <span className="text-2xl leading-none">{SUIT_SYMBOLS[snapshot.trumpSuit]}</span>
                    <span className="text-[9px] text-white/65 mt-1">Пусто</span>
                  </div>
                )}
              </div>

              <div className="text-left sm:hidden">
                <div className="text-[11px] text-white/65">Козырь</div>
                <div
                  className={`text-sm font-bold flex items-center gap-1 ${
                    isRedTrump ? 'text-[#FF6B7F]' : 'text-white'
                  }`}
                >
                  <span>{SUIT_SYMBOLS[snapshot.trumpSuit]}</span>
                  <span className="text-white text-xs">{SUIT_LABELS_RU[snapshot.trumpSuit]}</span>
                </div>
              </div>
            </div>

            {/* Discard / Bito counter */}
            <div className="flex items-center gap-2 text-right sm:text-center">
              <div className="text-[11px] text-white/65 sm:hidden">Бито</div>
              <div className="min-w-[46px] h-[44px] px-2 rounded-lg bg-black/25 border border-white/10 flex flex-col items-center justify-center">
                <span className="font-mono-num text-sm font-bold text-white leading-none">
                  {snapshot.discardCount}
                </span>
                <span className="hidden sm:block text-[9px] text-white/60 mt-0.5">Бито</span>
              </div>
            </div>
          </div>

          {/* Battle pairs grid */}
          <div className="flex-1 w-full min-h-[178px] sm:min-h-[210px] rounded-2xl bg-black/12 border border-white/[0.06] flex items-center justify-center p-2.5 sm:p-4">
            {snapshot.table.length === 0 ? (
              <div className="text-center px-4">
                <p className="text-xs sm:text-sm text-white/55 font-medium">
                  {snapshot.attacker === 'player'
                    ? 'Сыграйте любую карту из руки'
                    : 'Ожидаем первую карту соперника'}
                </p>
                <p className="text-[11px] text-white/40 mt-1">
                  Отбой {snapshot.boutNumber} · лимит {snapshot.firstBitoDone ? 6 : 5} карт
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-x-3 gap-y-4 sm:gap-x-5 sm:gap-y-5 items-center justify-items-center">
                {snapshot.table.map((pair) => {
                  const isUncovered = pair.defense === null;
                  const isFocused = isPlayerDefending && activeTargetId === pair.attack.id;
                  return (
                    <div
                      key={pair.attack.id}
                      className="relative w-[72px] h-[94px] sm:w-[86px] sm:h-[114px] flex items-start justify-start animate-card-enter"
                    >
                      <PlayingCard
                        card={pair.attack}
                        theme={deckTheme}
                        isTrump={pair.attack.suit === snapshot.trumpSuit}
                        size="sm"
                        highlighted={isFocused}
                        onClick={
                          isPlayerDefending && isUncovered
                            ? () => setFocusedAttackId(pair.attack.id)
                            : undefined
                        }
                        className="rotate-[-3deg]"
                      />
                      {pair.defense && (
                        <div className="absolute left-[14px] top-[14px] sm:left-[18px] sm:top-[16px] z-10 animate-card-enter">
                          <PlayingCard
                            card={pair.defense}
                            theme={deckTheme}
                            isTrump={pair.defense.suit === snapshot.trumpSuit}
                            size="sm"
                            className="rotate-[5deg]"
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Desktop trump summary indicator */}
          <div className="hidden sm:flex flex-col items-center justify-center w-[64px] shrink-0 text-center">
            <span className="text-[11px] text-white/60 mb-1">Козырь</span>
            <span
              className={`text-3xl leading-none ${
                isRedTrump ? 'text-[#FF6B7F]' : 'text-white'
              }`}
            >
              {SUIT_SYMBOLS[snapshot.trumpSuit]}
            </span>
            <span className="text-[11px] text-white/75 mt-1">
              {SUIT_LABELS_RU[snapshot.trumpSuit]}
            </span>
          </div>
        </div>
      </main>

      {/* Bottom player zone: Turn cue + Hand + Thumb-zone actions */}
      <section className="shrink-0 flex flex-col bg-gradient-to-t from-black/45 via-black/20 to-transparent pt-2 pb-safe">
        {/* Crisp single-line turn cue */}
        <div className="px-4 mb-2 flex items-center justify-center">
          <p
            className={`text-xs font-semibold text-center truncate max-w-full ${
              isPlayerTurn ? 'text-[#00D2FF]' : 'text-white/70'
            }`}
          >
            {turnInstruction}
          </p>
        </div>

        {/* Player interactive hand */}
        <div className="w-full overflow-x-auto hand-scroll px-4 pb-2 pt-3 min-h-[118px] sm:min-h-[132px] flex items-end justify-center">
          <div className="flex items-end min-w-min">
            {sortedHand.map((card, idx) => {
              const isPlayable = playableIds.has(card.id);
              const shouldDim = isPlayerTurn && !isPlayable && snapshot.phase !== 'finished';
              return (
                <div
                  key={card.id}
                  style={{
                    marginLeft: idx === 0 ? 0 : handOverlap,
                    zIndex: isPlayable ? idx + 10 : idx,
                  }}
                  className="transition-transform duration-150"
                >
                  <PlayingCard
                    card={card}
                    theme={deckTheme}
                    isTrump={card.suit === snapshot.trumpSuit}
                    size="md"
                    playable={isPlayable}
                    dimmed={shouldDim}
                    onClick={isPlayable ? () => handleCardTap(card) : undefined}
                    className={isPlayable ? '-translate-y-2' : ''}
                  />
                </div>
              );
            })}
          </div>
        </div>

        {/* Ergonomic action bar in natural thumb zone */}
        <div className="px-3 sm:px-6 max-w-2xl w-full mx-auto flex items-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={onToggleSort}
            aria-label="Сменить сортировку карт"
            className="min-h-[50px] px-3.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] text-slate-100 text-xs font-semibold flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer"
          >
            <ArrowUpDown className="w-4 h-4 text-[#00D2FF]" />
            <span className="hidden sm:inline">
              {handSort === 'suit' ? 'По масти' : 'По старшинству'}
            </span>
          </button>

          {canBito && (
            <button
              type="button"
              onClick={() => onMove({ type: 'bito' })}
              className="flex-1 min-h-[50px] px-5 rounded-xl bg-[#00D2FF] hover:bg-[#33DBFF] text-[#0B0E14] font-bold text-sm sm:text-base flex items-center justify-center gap-2 transition-transform active:scale-[0.98] cursor-pointer"
            >
              <Check className="w-5 h-5" />
              Бито
            </button>
          )}

          {canTake && (
            <button
              type="button"
              onClick={() => onMove({ type: 'take' })}
              className="flex-1 min-h-[50px] px-5 rounded-xl bg-[#F5B942] hover:bg-[#F7C766] text-[#0B0E14] font-bold text-sm sm:text-base flex items-center justify-center gap-2 transition-transform active:scale-[0.98] cursor-pointer"
            >
              <Hand className="w-5 h-5" />
              Взять
            </button>
          )}

          {canFinishThrow && (
            <button
              type="button"
              onClick={() => onMove({ type: 'finish_throw_in' })}
              className="flex-1 min-h-[50px] px-5 rounded-xl bg-[#00D2FF] hover:bg-[#33DBFF] text-[#0B0E14] font-bold text-sm sm:text-base flex items-center justify-center gap-2 transition-transform active:scale-[0.98] cursor-pointer"
            >
              <Check className="w-5 h-5" />
              Отдать карты
            </button>
          )}

          {!canBito && !canTake && !canFinishThrow && (
            <div className="flex-1 min-h-[50px] px-4 rounded-xl bg-black/25 border border-white/[0.08] flex items-center justify-center text-xs font-semibold text-white/65 truncate">
              {snapshot.lastActionText}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
