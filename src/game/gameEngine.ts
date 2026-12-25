import {
  RANK_LABELS,
  SUIT_SYMBOLS,
  type AuthoritativeMatchState,
  type Card,
  type GameSnapshot,
  type HandSortMode,
  type MatchOutcome,
  type MoveAction,
  type PlayerSeat,
  type Rank,
  type Suit,
  type TablePair,
} from '../types/game';

export const SUITS: readonly Suit[] = ['spades', 'hearts', 'diamonds', 'clubs'];
export const RANKS: readonly Rank[] = [6, 7, 8, 9, 10, 11, 12, 13, 14];
export const TARGET_HAND_SIZE = 6;

const SUIT_ORDER: Record<Suit, number> = {
  spades: 0,
  clubs: 1,
  diamonds: 2,
  hearts: 3,
};

export function cardLabel(card: Card): string {
  return `${RANK_LABELS[card.rank]}${SUIT_SYMBOLS[card.suit]}`;
}

export function createDeck36(): Card[] {
  const deck: Card[] = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      deck.push({ id: `${suit}_${rank}`, suit, rank });
    }
  }
  return deck;
}

export function shuffleCards<T>(items: readonly T[]): T[] {
  const next = [...items];
  for (let i = next.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = next[i];
    next[i] = next[j];
    next[j] = tmp;
  }
  return next;
}

export function otherSeat(seat: PlayerSeat): PlayerSeat {
  return seat === 'player' ? 'opponent' : 'player';
}

export function sortHand(hand: readonly Card[], trumpSuit: Suit, mode: HandSortMode): Card[] {
  return [...hand].sort((a, b) => {
    const aTrump = a.suit === trumpSuit ? 1 : 0;
    const bTrump = b.suit === trumpSuit ? 1 : 0;
    if (mode === 'suit') {
      // Non-trump suits grouped cleanly on the left, trumps on the right
      if (aTrump !== bTrump) return aTrump - bTrump;
      if (a.suit !== b.suit) return SUIT_ORDER[a.suit] - SUIT_ORDER[b.suit];
      return a.rank - b.rank;
    }
    // Rank sort: lowest non-trumps first, highest trumps on the right
    if (aTrump !== bTrump) return aTrump - bTrump;
    if (a.rank !== b.rank) return a.rank - b.rank;
    return SUIT_ORDER[a.suit] - SUIT_ORDER[b.suit];
  });
}

export function canCardBeat(attackCard: Card, defenseCard: Card, trumpSuit: Suit): boolean {
  if (defenseCard.suit === attackCard.suit) {
    return defenseCard.rank > attackCard.rank;
  }
  return defenseCard.suit === trumpSuit && attackCard.suit !== trumpSuit;
}

export function getBoutMaxAttacks(firstBitoDone: boolean, defenderMaxCards: number): number {
  const baseLimit = firstBitoDone ? 6 : 5;
  return Math.max(0, Math.min(baseLimit, defenderMaxCards));
}

export function getTableRanks(table: readonly TablePair[]): Set<Rank> {
  const ranks = new Set<Rank>();
  for (const pair of table) {
    ranks.add(pair.attack.rank);
    if (pair.defense) ranks.add(pair.defense.rank);
  }
  return ranks;
}

export function getUncoveredPairs(table: readonly TablePair[]): TablePair[] {
  return table.filter((pair) => pair.defense === null);
}

export function getHand(state: AuthoritativeMatchState, seat: PlayerSeat): Card[] {
  return seat === 'player' ? state.playerHand : state.opponentHand;
}

export function getSnapshot(state: AuthoritativeMatchState): GameSnapshot {
  return {
    matchId: state.matchId,
    mode: state.mode,
    roomCode: state.roomCode,
    stakeCoins: state.stakeCoins,
    potCoins: state.potCoins,
    trumpSuit: state.trumpSuit,
    trumpCard: state.trumpCard,
    deckCount: state.deck.length,
    discardCount: state.discard.length,
    boutNumber: state.boutNumber,
    firstBitoDone: state.firstBitoDone,
    attacker: state.attacker,
    phase: state.phase,
    table: state.table,
    playerHand: state.playerHand,
    opponentCardCount: state.opponentHand.length,
    opponentName: state.opponentName,
    defenderMaxCards: state.defenderMaxCards,
    outcome: state.outcome,
    loser: state.loser,
    lastActionText: state.lastActionText,
    turnStartedAt: state.turnStartedAt,
    isBusy: state.isBusy,
  };
}

/**
 * Determine which cards in the given player's hand are legally playable right now.
 * Works identically on both authoritative state and masked GameSnapshot!
 */
export function getPlayableCardIds(
  snapshot: Pick<
    GameSnapshot,
    | 'phase'
    | 'attacker'
    | 'table'
    | 'playerHand'
    | 'trumpSuit'
    | 'firstBitoDone'
    | 'defenderMaxCards'
  >,
  seat: PlayerSeat = 'player',
  hand: readonly Card[] = snapshot.playerHand,
): Set<string> {
  const playable = new Set<string>();
  const isAttacker = snapshot.attacker === seat;

  if (snapshot.phase === 'finished' || snapshot.phase === 'resolving') {
    return playable;
  }

  const maxAttacks = getBoutMaxAttacks(snapshot.firstBitoDone, snapshot.defenderMaxCards);

  if (snapshot.phase === 'attack') {
    if (!isAttacker) return playable;
    if (snapshot.table.length >= maxAttacks) return playable;

    if (snapshot.table.length === 0) {
      for (const card of hand) playable.add(card.id);
      return playable;
    }

    const allowedRanks = getTableRanks(snapshot.table);
    for (const card of hand) {
      if (allowedRanks.has(card.rank)) playable.add(card.id);
    }
    return playable;
  }

  if (snapshot.phase === 'defend') {
    if (!isAttacker) {
      // Defender: can beat any uncovered card
      const uncovered = getUncoveredPairs(snapshot.table);
      for (const card of hand) {
        if (uncovered.some((pair) => canCardBeat(pair.attack, card, snapshot.trumpSuit))) {
          playable.add(card.id);
        }
      }
      return playable;
    }
    // Attacker can also throw in matching rank while defender is thinking
    if (snapshot.table.length >= maxAttacks) return playable;
    const allowedRanks = getTableRanks(snapshot.table);
    for (const card of hand) {
      if (allowedRanks.has(card.rank)) playable.add(card.id);
    }
    return playable;
  }

  if (snapshot.phase === 'throw_in_after_take') {
    if (!isAttacker) return playable;
    if (snapshot.table.length >= maxAttacks) return playable;
    const allowedRanks = getTableRanks(snapshot.table);
    for (const card of hand) {
      if (allowedRanks.has(card.rank)) playable.add(card.id);
    }
    return playable;
  }

  return playable;
}

export function canDeclareBito(
  snapshot: Pick<GameSnapshot, 'phase' | 'attacker' | 'table'>,
  seat: PlayerSeat = 'player',
): boolean {
  if (snapshot.attacker !== seat) return false;
  if (snapshot.phase !== 'attack') return false;
  if (snapshot.table.length === 0) return false;
  return snapshot.table.every((pair) => pair.defense !== null);
}

export function canDeclareTake(
  snapshot: Pick<GameSnapshot, 'phase' | 'attacker' | 'table'>,
  seat: PlayerSeat = 'player',
): boolean {
  if (snapshot.attacker === seat) return false;
  if (snapshot.phase !== 'defend') return false;
  return getUncoveredPairs(snapshot.table).length > 0;
}

export function canFinishThrowIn(
  snapshot: Pick<GameSnapshot, 'phase' | 'attacker'>,
  seat: PlayerSeat = 'player',
): boolean {
  return snapshot.phase === 'throw_in_after_take' && snapshot.attacker === seat;
}

function chooseFirstAttacker(
  playerHand: readonly Card[],
  opponentHand: readonly Card[],
  trumpSuit: Suit,
): PlayerSeat {
  let lowestPlayerTrump = Infinity;
  let lowestOpponentTrump = Infinity;

  for (const c of playerHand) {
    if (c.suit === trumpSuit && c.rank < lowestPlayerTrump) lowestPlayerTrump = c.rank;
  }
  for (const c of opponentHand) {
    if (c.suit === trumpSuit && c.rank < lowestOpponentTrump) lowestOpponentTrump = c.rank;
  }

  if (lowestPlayerTrump < lowestOpponentTrump) return 'player';
  if (lowestOpponentTrump < lowestPlayerTrump) return 'opponent';
  return 'player';
}

export function createInitialMatchState(options: {
  matchId: string;
  stakeCoins: number;
  opponentName?: string;
}): AuthoritativeMatchState {
  const deck = shuffleCards(createDeck36());
  const playerHand = deck.splice(0, TARGET_HAND_SIZE);
  const opponentHand = deck.splice(0, TARGET_HAND_SIZE);

  // Classic Durak: bottom card is revealed as the trump
  const trumpCard = deck.length > 0 ? deck[deck.length - 1] : null;
  const trumpSuit: Suit = trumpCard ? trumpCard.suit : 'spades';
  const attacker = chooseFirstAttacker(playerHand, opponentHand, trumpSuit);

  const firstAction =
    attacker === 'player'
      ? 'У вас младший козырь — ваш ход'
      : 'Первый ход за соперником';

  return {
    matchId: options.matchId,
    mode: 'bot',
    stakeCoins: options.stakeCoins,
    potCoins: options.stakeCoins * 2,
    trumpSuit,
    trumpCard,
    deck,
    discard: [],
    deckCount: deck.length,
    discardCount: 0,
    boutNumber: 1,
    firstBitoDone: false,
    attacker,
    phase: 'attack',
    table: [],
    playerHand: sortHand(playerHand, trumpSuit, 'suit'),
    opponentHand: sortHand(opponentHand, trumpSuit, 'suit'),
    opponentName: options.opponentName || 'Бот Виктор',
    defenderMaxCards: TARGET_HAND_SIZE,
    outcome: null,
    loser: null,
    lastActionText: firstAction,
    turnStartedAt: Date.now(),
    isBusy: false,
  };
}

function drawUpToSix(
  deck: Card[],
  attackerHand: Card[],
  defenderHand: Card[],
): { deck: Card[]; attackerHand: Card[]; defenderHand: Card[] } {
  const nextDeck = [...deck];
  const nextAttacker = [...attackerHand];
  const nextDefender = [...defenderHand];

  while (nextAttacker.length < TARGET_HAND_SIZE && nextDeck.length > 0) {
    const card = nextDeck.shift();
    if (card) nextAttacker.push(card);
  }
  while (nextDefender.length < TARGET_HAND_SIZE && nextDeck.length > 0) {
    const card = nextDeck.shift();
    if (card) nextDefender.push(card);
  }

  return { deck: nextDeck, attackerHand: nextAttacker, defenderHand: nextDefender };
}

function checkGameOutcome(
  deckLen: number,
  playerLen: number,
  opponentLen: number,
): { outcome: MatchOutcome | null; loser: PlayerSeat | null } {
  if (deckLen > 0) return { outcome: null, loser: null };
  if (playerLen === 0 && opponentLen === 0) return { outcome: 'draw', loser: null };
  if (playerLen === 0) return { outcome: 'win', loser: 'opponent' };
  if (opponentLen === 0) return { outcome: 'loss', loser: 'player' };
  return { outcome: null, loser: null };
}

export interface MoveResult {
  state: AuthoritativeMatchState;
  accepted: boolean;
  reason?: string;
  event?: 'attack' | 'defend' | 'throw_in' | 'bito' | 'take' | 'finish_throw_in';
}

export function applyMove(
  current: AuthoritativeMatchState,
  seat: PlayerSeat,
  action: MoveAction,
): MoveResult {
  if (current.phase === 'finished') {
    return { state: current, accepted: false, reason: 'Партия уже завершена' };
  }

  const isAttacker = current.attacker === seat;
  const hand = seat === 'player' ? current.playerHand : current.opponentHand;
  const maxAttacks = getBoutMaxAttacks(current.firstBitoDone, current.defenderMaxCards);

  if (action.type === 'attack' || action.type === 'throw_in') {
    if (!isAttacker) {
      return { state: current, accepted: false, reason: 'Сейчас не ваш ход в атаке' };
    }
    if (
      current.phase !== 'attack' &&
      current.phase !== 'defend' &&
      current.phase !== 'throw_in_after_take'
    ) {
      return { state: current, accepted: false, reason: 'Нельзя подкинуть карту сейчас' };
    }
    if (current.table.length >= maxAttacks) {
      return { state: current, accepted: false, reason: 'Достигнут лимит карт на столе' };
    }

    const cardIndex = hand.findIndex((c) => c.id === action.cardId);
    if (cardIndex === -1) {
      return { state: current, accepted: false, reason: 'Карта не найдена в руке' };
    }
    const card = hand[cardIndex];

    if (current.table.length > 0) {
      const ranks = getTableRanks(current.table);
      if (!ranks.has(card.rank)) {
        return { state: current, accepted: false, reason: 'Нет карты такого достоинства на столе' };
      }
    }

    const nextHand = [...hand];
    nextHand.splice(cardIndex, 1);

    const nextTable: TablePair[] = [...current.table, { attack: card, defense: null }];
    const nextPlayerHand = seat === 'player' ? nextHand : current.playerHand;
    const nextOpponentHand = seat === 'opponent' ? nextHand : current.opponentHand;

    const nextPhase =
      current.phase === 'throw_in_after_take' ? 'throw_in_after_take' : 'defend';

    const label =
      current.table.length === 0
        ? seat === 'player'
          ? `Вы пошли с ${cardLabel(card)}`
          : `Соперник пошёл с ${cardLabel(card)}`
        : seat === 'player'
          ? `Вы подкинули ${cardLabel(card)}`
          : `Соперник подкинул ${cardLabel(card)}`;

    return {
      accepted: true,
      event: current.table.length === 0 ? 'attack' : 'throw_in',
      state: {
        ...current,
        table: nextTable,
        playerHand: nextPlayerHand,
        opponentHand: nextOpponentHand,
        phase: nextPhase,
        lastActionText: label,
        turnStartedAt: Date.now(),
      },
    };
  }

  if (action.type === 'defend') {
    if (isAttacker) {
      return { state: current, accepted: false, reason: 'Атакующий не может отбиваться' };
    }
    if (current.phase !== 'defend') {
      return { state: current, accepted: false, reason: 'Сейчас не фаза защиты' };
    }

    const cardIndex = hand.findIndex((c) => c.id === action.cardId);
    if (cardIndex === -1) {
      return { state: current, accepted: false, reason: 'Карта не найдена в руке' };
    }
    const defenseCard = hand[cardIndex];

    const pairIndex = current.table.findIndex(
      (p) => p.attack.id === action.targetAttackId && p.defense === null,
    );
    if (pairIndex === -1) {
      return { state: current, accepted: false, reason: 'Эта карта уже отбита' };
    }

    const targetPair = current.table[pairIndex];
    if (!canCardBeat(targetPair.attack, defenseCard, current.trumpSuit)) {
      return { state: current, accepted: false, reason: 'Эта карта не бьёт выбранную' };
    }

    const nextHand = [...hand];
    nextHand.splice(cardIndex, 1);

    const nextTable = current.table.map((pair, idx) =>
      idx === pairIndex ? { attack: pair.attack, defense: defenseCard } : pair,
    );

    const nextPlayerHand = seat === 'player' ? nextHand : current.playerHand;
    const nextOpponentHand = seat === 'opponent' ? nextHand : current.opponentHand;

    const allCovered = nextTable.every((pair) => pair.defense !== null);
    const label =
      seat === 'player'
        ? `Вы отбились ${cardLabel(defenseCard)}`
        : `Соперник отбился ${cardLabel(defenseCard)}`;

    return {
      accepted: true,
      event: 'defend',
      state: {
        ...current,
        table: nextTable,
        playerHand: nextPlayerHand,
        opponentHand: nextOpponentHand,
        phase: allCovered ? 'attack' : 'defend',
        lastActionText: label,
        turnStartedAt: Date.now(),
      },
    };
  }

  if (action.type === 'take') {
    if (isAttacker || current.phase !== 'defend') {
      return { state: current, accepted: false, reason: 'Сейчас нельзя взять карты' };
    }
    if (getUncoveredPairs(current.table).length === 0) {
      return { state: current, accepted: false, reason: 'Нет неотбитых карт' };
    }

    const attackerSeat = current.attacker;
    const attackerHand = getHand(current, attackerSeat);
    const canThrowMore =
      attackerHand.length > 0 &&
      current.table.length < maxAttacks &&
      attackerHand.some((c) => getTableRanks(current.table).has(c.rank));

    if (canThrowMore) {
      return {
        accepted: true,
        event: 'take',
        state: {
          ...current,
          phase: 'throw_in_after_take',
          lastActionText:
            seat === 'player'
              ? 'Вы берёте карты — соперник может подкинуть'
              : 'Соперник берёт — можете подкинуть ещё',
          turnStartedAt: Date.now(),
        },
      };
    }

    return {
      accepted: true,
      event: 'take',
      state: resolveTake(current, seat === 'player' ? 'Вы взяли карты' : 'Соперник взял карты'),
    };
  }

  if (action.type === 'finish_throw_in') {
    if (!isAttacker || current.phase !== 'throw_in_after_take') {
      return { state: current, accepted: false, reason: 'Сейчас нельзя завершить подкидывание' };
    }
    const defenderSeat = otherSeat(current.attacker);
    return {
      accepted: true,
      event: 'finish_throw_in',
      state: resolveTake(
        current,
        defenderSeat === 'player' ? 'Вы взяли карты со стола' : 'Соперник забрал карты',
      ),
    };
  }

  if (action.type === 'bito') {
    if (!isAttacker || !canDeclareBito(current, seat)) {
      return { state: current, accepted: false, reason: 'Нельзя объявить «Бито»' };
    }
    return {
      accepted: true,
      event: 'bito',
      state: resolveBito(current),
    };
  }

  return { state: current, accepted: false, reason: 'Неизвестное действие' };
}

function resolveBito(current: AuthoritativeMatchState): AuthoritativeMatchState {
  const movedCards: Card[] = [];
  for (const pair of current.table) {
    movedCards.push(pair.attack);
    if (pair.defense) movedCards.push(pair.defense);
  }

  const nextDiscard = [...current.discard, ...movedCards];
  const attackerSeat = current.attacker;
  const defenderSeat = otherSeat(attackerSeat);

  const drawn = drawUpToSix(
    current.deck,
    getHand(current, attackerSeat),
    getHand(current, defenderSeat),
  );

  const nextPlayerHand = attackerSeat === 'player' ? drawn.attackerHand : drawn.defenderHand;
  const nextOpponentHand = attackerSeat === 'opponent' ? drawn.attackerHand : drawn.defenderHand;
  const end = checkGameOutcome(drawn.deck.length, nextPlayerHand.length, nextOpponentHand.length);
  const nextAttacker = defenderSeat; // Successful defense flips turn!
  const nextDefenderMax = nextAttacker === 'player' ? nextOpponentHand.length : nextPlayerHand.length;

  return {
    ...current,
    deck: drawn.deck,
    discard: nextDiscard,
    deckCount: drawn.deck.length,
    discardCount: nextDiscard.length,
    trumpCard: drawn.deck.length > 0 ? current.trumpCard : null,
    table: [],
    playerHand: nextPlayerHand,
    opponentHand: nextOpponentHand,
    boutNumber: end.outcome ? current.boutNumber : current.boutNumber + 1,
    firstBitoDone: true,
    attacker: nextAttacker,
    defenderMaxCards: nextDefenderMax,
    phase: end.outcome ? 'finished' : 'attack',
    outcome: end.outcome,
    loser: end.loser,
    lastActionText: end.outcome
      ? end.outcome === 'win'
        ? 'Бито! Вы выиграли партию'
        : end.outcome === 'loss'
          ? 'Бито! Победа соперника'
          : 'Бито! Ничья'
      : nextAttacker === 'player'
        ? 'Бито — теперь ваш ход'
        : 'Бито — ход соперника',
    turnStartedAt: Date.now(),
  };
}

function resolveTake(current: AuthoritativeMatchState, message: string): AuthoritativeMatchState {
  const takenCards: Card[] = [];
  for (const pair of current.table) {
    takenCards.push(pair.attack);
    if (pair.defense) takenCards.push(pair.defense);
  }

  const attackerSeat = current.attacker;
  const defenderSeat = otherSeat(attackerSeat);
  const defenderHandWithTaken = [...getHand(current, defenderSeat), ...takenCards];

  const drawn = drawUpToSix(
    current.deck,
    getHand(current, attackerSeat),
    defenderHandWithTaken,
  );

  const nextPlayerHand = attackerSeat === 'player' ? drawn.attackerHand : drawn.defenderHand;
  const nextOpponentHand = attackerSeat === 'opponent' ? drawn.attackerHand : drawn.defenderHand;
  const end = checkGameOutcome(drawn.deck.length, nextPlayerHand.length, nextOpponentHand.length);
  // Attacker keeps the turn after defender takes!
  const nextDefenderMax = attackerSeat === 'player' ? nextOpponentHand.length : nextPlayerHand.length;

  return {
    ...current,
    deck: drawn.deck,
    deckCount: drawn.deck.length,
    trumpCard: drawn.deck.length > 0 ? current.trumpCard : null,
    table: [],
    playerHand: nextPlayerHand,
    opponentHand: nextOpponentHand,
    boutNumber: end.outcome ? current.boutNumber : current.boutNumber + 1,
    attacker: attackerSeat,
    defenderMaxCards: nextDefenderMax,
    phase: end.outcome ? 'finished' : 'attack',
    outcome: end.outcome,
    loser: end.loser,
    lastActionText: end.outcome
      ? end.outcome === 'win'
        ? 'Победа! Соперник остался с картами'
        : end.outcome === 'loss'
          ? 'Поражение — карты закончились у соперника'
          : 'Ничья!'
      : `${message} · ${attackerSeat === 'player' ? 'ваш ход' : 'ход соперника'}`,
    turnStartedAt: Date.now(),
  };
}

/**
 * Smart yet fair Durak bot move selector.
 * Preserves trumps, prefers lowest valid cards, throws in non-trumps judiciously,
 * and avoids wasting high trumps in early game.
 */
function cardValue(card: Card, trumpSuit: Suit): number {
  return card.rank + (card.suit === trumpSuit ? 20 : 0);
}

export function chooseBotMove(state: AuthoritativeMatchState): MoveAction | null {
  if (state.phase === 'finished') return null;

  const botHand = state.opponentHand;
  const isBotAttacker = state.attacker === 'opponent';
  const maxAttacks = getBoutMaxAttacks(state.firstBitoDone, state.defenderMaxCards);
  const deckEmpty = state.deck.length === 0;

  if (state.phase === 'attack' && isBotAttacker) {
    if (state.table.length === 0) {
      // Initial attack: play lowest non-trump (or lowest pair rank to be savvy)
      if (botHand.length === 0) return null;
      const sorted = [...botHand].sort((a, b) => cardValue(a, state.trumpSuit) - cardValue(b, state.trumpSuit));
      return { type: 'attack', cardId: sorted[0].id };
    }

    // All cards on table are covered — throw in cheap matching rank or call Bito
    if (state.table.length < maxAttacks && state.playerHand.length > 0) {
      const ranks = getTableRanks(state.table);
      const candidates = botHand
        .filter((c) => ranks.has(c.rank))
        .sort((a, b) => cardValue(a, state.trumpSuit) - cardValue(b, state.trumpSuit));

      if (candidates.length > 0) {
        const best = candidates[0];
        const isTrump = best.suit === state.trumpSuit;
        if (!isTrump || deckEmpty || (best.rank <= 9 && state.playerHand.length <= 3)) {
          return { type: 'throw_in', cardId: best.id };
        }
      }
    }
    return { type: 'bito' };
  }

  if (state.phase === 'throw_in_after_take' && isBotAttacker) {
    if (state.table.length < maxAttacks) {
      const ranks = getTableRanks(state.table);
      const nonTrumps = botHand
        .filter((c) => ranks.has(c.rank) && c.suit !== state.trumpSuit)
        .sort((a, b) => a.rank - b.rank);
      if (nonTrumps.length > 0) {
        return { type: 'throw_in', cardId: nonTrumps[0].id };
      }
      if (deckEmpty) {
        const cheapTrump = botHand
          .filter((c) => ranks.has(c.rank) && c.suit === state.trumpSuit && c.rank <= 10)
          .sort((a, b) => a.rank - b.rank);
        if (cheapTrump.length > 0 && state.playerHand.length <= 4) {
          return { type: 'throw_in', cardId: cheapTrump[0].id };
        }
      }
    }
    return { type: 'finish_throw_in' };
  }

  if (state.phase === 'defend' && !isBotAttacker) {
    const uncovered = getUncoveredPairs(state.table);
    if (uncovered.length === 0) return null;

    // Defend the strongest uncovered card first or lowest index
    const target = [...uncovered].sort(
      (a, b) => cardValue(b.attack, state.trumpSuit) - cardValue(a.attack, state.trumpSuit),
    )[0];

    const candidates = botHand
      .filter((c) => canCardBeat(target.attack, c, state.trumpSuit))
      .sort((a, b) => cardValue(a, state.trumpSuit) - cardValue(b, state.trumpSuit));

    if (candidates.length === 0) {
      return { type: 'take' };
    }

    const best = candidates[0];
    const defendingWithHighTrump =
      best.suit === state.trumpSuit &&
      target.attack.suit !== state.trumpSuit &&
      best.rank >= 13 &&
      state.deck.length > 6 &&
      state.table.length <= 2;

    if (defendingWithHighTrump && botHand.length >= 4) {
      return { type: 'take' };
    }

    return {
      type: 'defend',
      cardId: best.id,
      targetAttackId: target.attack.id,
    };
  }

  return null;
}

/**
 * Computes realistic anti-cheat-compliant score for HUB_BRIDGE_V1 GAME_FINISH.
 * Capped safely below 100 pts/sec by caller as well.
 */
export function computeMatchScore(
  outcome: MatchOutcome,
  boutNumber: number,
  discardCount: number,
  durationSec: number,
): number {
  const base = outcome === 'win' ? 120 : outcome === 'draw' ? 60 : 20;
  const activity = Math.min(200, boutNumber * 12 + discardCount * 3);
  const raw = base + activity;
  const antiCheatCap = Math.max(1, Math.round(durationSec)) * 90;
  return Math.max(0, Math.min(raw, antiCheatCap));
}
