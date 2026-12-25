import {
  RANK_LABELS,
  SUIT_LABELS_RU,
  SUIT_SYMBOLS,
  type Card,
  type DeckThemeId,
  type Suit,
} from '../types/game';

interface PlayingCardProps {
  card: Card;
  theme?: DeckThemeId;
  isTrump?: boolean;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  playable?: boolean;
  dimmed?: boolean;
  selected?: boolean;
  highlighted?: boolean;
  className?: string;
  onClick?: () => void;
  ariaLabel?: string;
}

const SIZE_CLASSES: Record<NonNullable<PlayingCardProps['size']>, string> = {
  xs: 'w-[46px] h-[66px] rounded-[7px]',
  sm: 'w-[58px] h-[84px] rounded-[8px]',
  md: 'w-[68px] h-[98px] rounded-[10px] sm:w-[76px] sm:h-[110px]',
  lg: 'w-[78px] h-[112px] rounded-[11px] sm:w-[88px] sm:h-[126px]',
};

const RANK_TEXT_SIZES: Record<NonNullable<PlayingCardProps['size']>, string> = {
  xs: 'text-[11px] leading-none',
  sm: 'text-[13px] leading-none',
  md: 'text-[15px] leading-none sm:text-[17px]',
  lg: 'text-[17px] leading-none sm:text-[19px]',
};

const CORNER_SUIT_SIZES: Record<NonNullable<PlayingCardProps['size']>, string> = {
  xs: 'text-[10px] leading-none',
  sm: 'text-[11px] leading-none',
  md: 'text-[12px] leading-none sm:text-[13px]',
  lg: 'text-[13px] leading-none sm:text-[15px]',
};

const CENTER_SUIT_SIZES: Record<NonNullable<PlayingCardProps['size']>, string> = {
  xs: 'text-[22px] leading-none',
  sm: 'text-[28px] leading-none',
  md: 'text-[34px] leading-none sm:text-[38px]',
  lg: 'text-[38px] leading-none sm:text-[44px]',
};

function isRedSuit(suit: Suit): boolean {
  return suit === 'hearts' || suit === 'diamonds';
}

function getCardPalette(theme: DeckThemeId, suit: Suit) {
  const red = isRedSuit(suit);
  if (theme === 'obsidian') {
    return {
      surface: 'bg-[#121824] border-[#2B374E]',
      ink: red ? 'text-[#FF5A76]' : 'text-[#00D2FF]',
      accentBorder: red ? 'border-[#FF5A76]/25' : 'border-[#00D2FF]/25',
      centerFill: red ? 'bg-[#FF5A76]/10' : 'bg-[#00D2FF]/10',
      shadow: 'shadow-[0_6px_14px_rgba(0,0,0,0.55)]',
    };
  }
  if (theme === 'gold') {
    return {
      surface: 'bg-[#F6EBD4] border-[#C9A25B]',
      ink: red ? 'text-[#9E1B32]' : 'text-[#1C1917]',
      accentBorder: 'border-[#C9A25B]/55',
      centerFill: 'bg-[#C9A25B]/14',
      shadow: 'shadow-[0_6px_14px_rgba(0,0,0,0.45)]',
    };
  }
  // Classic ivory paper
  return {
    surface: 'bg-[#FAF8F3] border-[#D8D3C7]',
    ink: red ? 'text-[#C8282B]' : 'text-[#141A24]',
    accentBorder: red ? 'border-[#C8282B]/20' : 'border-[#141A24]/15',
    centerFill: red ? 'bg-[#C8282B]/8' : 'bg-[#141A24]/6',
    shadow: 'shadow-[0_6px_14px_rgba(0,0,0,0.42)]',
  };
}

export function PlayingCard({
  card,
  theme = 'classic',
  isTrump = false,
  size = 'md',
  playable = false,
  dimmed = false,
  selected = false,
  highlighted = false,
  className = '',
  onClick,
  ariaLabel,
}: PlayingCardProps) {
  const palette = getCardPalette(theme, card.suit);
  const rankLabel = RANK_LABELS[card.rank];
  const suitSymbol = SUIT_SYMBOLS[card.suit];
  const isCourt = card.rank >= 11;
  const interactive = Boolean(onClick);

  const label =
    ariaLabel ||
    `${rankLabel} ${SUIT_LABELS_RU[card.suit]}${isTrump ? ', козырь' : ''}`;

  const stateClasses = [
    selected
      ? 'ring-2 ring-[#00D2FF] -translate-y-3 z-20'
      : highlighted
        ? 'ring-2 ring-[#F5B942]'
        : playable && interactive
          ? 'ring-1 ring-[#00D2FF]/65 hover:-translate-y-2 active:scale-[0.97]'
          : '',
    dimmed ? 'opacity-50 saturate-75' : 'opacity-100',
    interactive ? 'cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00D2FF]' : 'cursor-default',
  ].join(' ');

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!interactive}
      aria-label={label}
      className={`relative shrink-0 select-none border transition-transform duration-150 ease-out ${SIZE_CLASSES[size]} ${palette.surface} ${palette.shadow} ${stateClasses} ${className}`}
    >
      {/* Top-left rank & suit index */}
      <div className={`absolute top-1 left-1.5 flex flex-col items-center font-extrabold tracking-tight ${palette.ink}`}>
        <span className={RANK_TEXT_SIZES[size]}>{rankLabel}</span>
        <span className={`${CORNER_SUIT_SIZES[size]} mt-0.5`}>{suitSymbol}</span>
      </div>

      {/* Subtle trump diamond mark in top-right corner */}
      {isTrump && (
        <span
          aria-hidden="true"
          className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-[#F5B942]"
          title="Козырь"
        />
      )}

      {/* Center artwork: court emblem for В/Д/К/Т or bold suit pip */}
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
        {isCourt ? (
          <div
            className={`w-[58%] h-[54%] rounded-[5px] border ${palette.accentBorder} ${palette.centerFill} flex flex-col items-center justify-center ${palette.ink}`}
          >
            <span className={`${size === 'xs' ? 'text-[14px]' : size === 'sm' ? 'text-[17px]' : 'text-[22px]'} font-extrabold leading-none`}>
              {card.rank === 14 ? suitSymbol : rankLabel}
            </span>
            {size !== 'xs' && (
              <span className="text-[10px] leading-none mt-0.5 opacity-80">
                {card.rank === 14 ? 'Т' : suitSymbol}
              </span>
            )}
          </div>
        ) : (
          <span className={`${CENTER_SUIT_SIZES[size]} ${palette.ink}`}>{suitSymbol}</span>
        )}
      </div>

      {/* Bottom-right mirrored index (hidden on xs for crispness) */}
      {size !== 'xs' && (
        <div
          aria-hidden="true"
          className={`absolute bottom-1 right-1.5 flex flex-col items-center rotate-180 font-extrabold tracking-tight ${palette.ink}`}
        >
          <span className={RANK_TEXT_SIZES[size]}>{rankLabel}</span>
          <span className={`${CORNER_SUIT_SIZES[size]} mt-0.5`}>{suitSymbol}</span>
        </div>
      )}
    </button>
  );
}

interface CardBackProps {
  theme?: DeckThemeId;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

export function CardBack({ theme = 'classic', size = 'sm', className = '' }: CardBackProps) {
  const outer =
    theme === 'obsidian'
      ? 'bg-[#0F172A] border-[#00D2FF]/50'
      : theme === 'gold'
        ? 'bg-[#2C1A0E] border-[#C9A25B]'
        : 'bg-[#173A5E] border-[#E5E7EB]/85';

  const patternStroke =
    theme === 'obsidian' ? '#00D2FF' : theme === 'gold' ? '#F5B942' : '#93C5FD';

  return (
    <div
      aria-hidden="true"
      className={`relative shrink-0 overflow-hidden border shadow-[0_5px_12px_rgba(0,0,0,0.45)] ${SIZE_CLASSES[size]} ${outer} ${className}`}
    >
      <div className="absolute inset-[3px] rounded-[5px] border border-white/15 overflow-hidden">
        <svg className="w-full h-full opacity-35" viewBox="0 0 60 88" preserveAspectRatio="none">
          <defs>
            <pattern id={`cb-${theme}`} width="10" height="10" patternUnits="userSpaceOnUse">
              <path
                d="M5 0 L10 5 L5 10 L0 5 Z"
                fill="none"
                stroke={patternStroke}
                strokeWidth="0.9"
              />
            </pattern>
          </defs>
          <rect width="60" height="88" fill={`url(#cb-${theme})`} />
        </svg>
        <div className="absolute inset-0 flex items-center justify-center">
          <div
            className="w-4 h-4 rotate-45 border"
            style={{ borderColor: patternStroke, backgroundColor: 'rgba(11,14,20,0.55)' }}
          />
        </div>
      </div>
    </div>
  );
}
