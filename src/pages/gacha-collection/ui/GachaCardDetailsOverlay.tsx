import { useEffect, useId, useRef, type MouseEvent } from 'react';
import { createPortal } from 'react-dom';
import type { GachaCardRarity } from '@/entities/gacha-card/model/types';
import { GachaCard } from '@/entities/gacha-card/ui/GachaCard';
import type { UserGachaCollectionItem } from '@/features/gacha/api/getUserGachaCollection';
import { useGachaCardDescription } from '@/pages/gacha-collection/model/useGachaCardDescription';
import { lockBackgroundScroll } from '@/shared/lib/lockBackgroundScroll';
import { cn } from '@/shared/lib/cn';
import './GachaCardDetailsOverlay.css';

type GachaCardDetailsOverlayProps = {
  card: UserGachaCollectionItem;
  userId: string;
  courseId: string;
  onClose: () => void;
};

const rarityLabelMap: Record<GachaCardRarity, string> = {
  common: 'Обычная',
  rare: 'Редкая',
  epic: 'Эпическая',
  legendary: 'Легендарная',
};

const rarityTextClassName: Record<GachaCardRarity, string> = {
  common: 'text-[#f3e6d0]',
  rare: 'text-[#c5dcff]',
  epic: 'text-[#e4ccff]',
  legendary: 'text-[#ffe7a3]',
};

const rarityGlowClassName: Partial<Record<GachaCardRarity, string>> = {
  epic: 'bg-[#a855f7]/45',
  legendary: 'bg-[#f2c14d]/50',
};

const retryButtonClassName =
  'mt-3 inline-flex min-h-11 items-center rounded-full border border-white/40 bg-white/10 px-4 text-sm font-medium text-white transition hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white';

const formatUnlockedAt = (value: string | null): string | null => {
  if (!value || value.trim().length === 0) {
    return null;
  }

  const timestamp = Date.parse(value);

  if (Number.isNaN(timestamp)) {
    return null;
  }

  return new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date(timestamp));
};

export const GachaCardDetailsOverlay = ({
  card,
  userId,
  courseId,
  onClose,
}: GachaCardDetailsOverlayProps) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const { load, retry } = useGachaCardDescription(card.id, userId, courseId);
  const unlockedAtLabel = formatUnlockedAt(card.unlockedAt);
  const glowClassName = rarityGlowClassName[card.rarity];

  useEffect(() => {
    const dialog = dialogRef.current;

    if (!dialog) {
      return;
    }

    const scrollingElement = document.scrollingElement;
    const scrollTop = scrollingElement?.scrollTop ?? window.scrollY;
    const scrollLeft = scrollingElement?.scrollLeft ?? window.scrollX;
    const restoreScroll = () => {
      if (scrollingElement) {
        scrollingElement.scrollTop = scrollTop;
        scrollingElement.scrollLeft = scrollLeft;
        return;
      }

      window.scrollTo(scrollLeft, scrollTop);
    };

    const unlock = lockBackgroundScroll(dialog);

    if (!dialog.open) {
      dialog.showModal();
    }

    closeButtonRef.current?.focus();

    return () => {
      unlock();

      // Cleanup also reaches dialog.close(), including React StrictMode.
      // That native close is not a user dismissal: Escape is handled in onCancel.
      if (dialog.open) {
        dialog.close();
      }

      restoreScroll();
    };
  }, []);

  const closeOnBackgroundClick = (event: MouseEvent<HTMLElement>) => {
    if (event.target === event.currentTarget) {
      onClose();
    }
  };

  return createPortal(
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      className="gacha-card-details-dialog fixed inset-0 m-0 h-dvh max-h-none w-full max-w-full overflow-hidden border-0 bg-transparent p-0 text-white outline-none"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <button
        ref={closeButtonRef}
        type="button"
        aria-label="Закрыть"
        className="absolute top-[max(0.75rem,env(safe-area-inset-top))] right-[max(0.75rem,env(safe-area-inset-right))] z-20 inline-flex size-11 items-center justify-center rounded-full border border-white/30 bg-black/40 text-white transition hover:bg-black/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
        onClick={onClose}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true" className="size-6">
          <path
            d="M6 6l12 12M18 6L6 18"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      </button>

      <div className="h-full overflow-x-hidden overflow-y-auto overscroll-contain">
        <div
          className="flex min-h-full w-full flex-col items-center px-4 pt-[max(4.5rem,calc(env(safe-area-inset-top)+3.5rem))] pb-[max(1.5rem,env(safe-area-inset-bottom))]"
          onClick={closeOnBackgroundClick}
        >
          <div className="my-auto flex w-fit max-w-full flex-col items-center gap-8 md:flex-row md:items-start md:gap-12">
            <div className="gacha-card-details-card relative isolate shrink-0">
              {glowClassName ? (
                <div
                  aria-hidden="true"
                  className={cn(
                    'pointer-events-none absolute inset-6 -z-10 rounded-full blur-2xl',
                    glowClassName,
                  )}
                />
              ) : null}
              <GachaCard
                rarity={card.rarity}
                imageUrl={card.image_url ?? ''}
                alt={card.title}
                imageTransform={card.image_transform}
                className="drop-shadow-[0_16px_28px_rgba(0,0,0,0.5)]"
              />
            </div>

            <div className="gacha-card-details-copy flex min-w-0 flex-col gap-3 text-center md:text-left">
              <p
                className={cn(
                  'text-sm font-semibold tracking-wide',
                  rarityTextClassName[card.rarity],
                )}
              >
                {rarityLabelMap[card.rarity]}
              </p>
              <h2
                id={titleId}
                className="text-2xl leading-tight font-semibold break-words text-white sm:text-3xl"
              >
                {card.title}
              </h2>
              {unlockedAtLabel ? (
                <p className="text-sm text-white/75">Получена {unlockedAtLabel}</p>
              ) : null}
              <div className="text-left" aria-live="polite">
                {load.status === 'loading' ? (
                  <p className="text-sm text-white/80">Загрузка описания...</p>
                ) : null}
                {load.status === 'empty' ? (
                  <p className="text-base text-white/85">Описание пока не добавлено</p>
                ) : null}
                {load.status === 'error' ? (
                  <div>
                    <p role="alert" className="text-sm leading-relaxed text-[#ffd0d8]">
                      {load.message}
                    </p>
                    <button type="button" className={retryButtonClassName} onClick={retry}>
                      Повторить
                    </button>
                  </div>
                ) : null}
                {load.status === 'ready' ? (
                  <p className="text-base leading-relaxed break-words whitespace-pre-wrap text-white">
                    {load.description}
                  </p>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      </div>
    </dialog>,
    document.body,
  );
};
