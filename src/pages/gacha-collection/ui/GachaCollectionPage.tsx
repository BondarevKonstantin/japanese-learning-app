import { useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { AppLayout } from '@/app/layouts/AppLayout';
import { useAuth } from '@/app/providers/auth/useAuth';
import type { GachaCardRarity } from '@/entities/gacha-card/model/types';
import { GachaCard } from '@/entities/gacha-card/ui/GachaCard';
import {
  getUserGachaCollection,
  type UserGachaCollectionItem,
} from '@/features/gacha/api/getUserGachaCollection';
import { GachaCardDetailsOverlay } from '@/pages/gacha-collection/ui/GachaCardDetailsOverlay';
import { routes } from '@/shared/config/routes';
import { BackButton } from '@/shared/ui/BackButton';

const rarityOptions: Array<GachaCardRarity | 'all'> = [
  'all',
  'common',
  'rare',
  'epic',
  'legendary',
];

const rarityFilterLabelMap: Record<GachaCardRarity | 'all', string> = {
  all: 'Все редкости',
  common: 'Обычная',
  rare: 'Редкая',
  epic: 'Эпическая',
  legendary: 'Легендарная',
};

type CollectionLoad =
  | { status: 'loading' }
  | { status: 'ready'; cards: UserGachaCollectionItem[] }
  | { status: 'error'; message: string };

const collectionLoadError = (error: unknown) =>
  error instanceof Error ? error.message : 'Не удалось загрузить коллекцию';

const emptyCards: UserGachaCollectionItem[] = [];

const cardButtonClassName =
  'gacha-collection-card-button flex w-full min-w-0 cursor-pointer flex-col rounded-md border-0 bg-transparent p-0 text-center font-[inherit] text-inherit focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background';

// A new viewer or course gets a fresh page, so collection A cannot flash back
// on A → B → A before the next response arrives.
export const GachaCollectionPage = () => {
  const { user } = useAuth();
  const { courseId } = useParams<{ courseId: string }>();
  const pageKey = `${user?.id ?? ''}:${courseId ?? ''}`;

  return <GachaCollectionPageView key={pageKey} />;
};

const GachaCollectionPageView = () => {
  const { user, isLoading: isAuthLoading } = useAuth();
  const { courseId } = useParams<{ courseId: string }>();
  const userId = user?.id;
  const requestGuardRef = useRef(0);
  const cardButtonRefs = useRef(new Map<string, HTMLButtonElement>());
  const previousSelectedCardIdRef = useRef<string | null>(null);

  const [load, setLoad] = useState<CollectionLoad | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [search, setSearch] = useState('');
  const [rarityFilter, setRarityFilter] = useState<GachaCardRarity | 'all'>('all');
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);

  const cards = load?.status === 'ready' ? load.cards : emptyCards;
  const errorMessage = load?.status === 'error' ? load.message : '';
  const isCollectionLoading =
    Boolean(courseId && userId) && (load === null || load.status === 'loading');
  const selectedCard =
    load?.status === 'ready' && selectedCardId
      ? (cards.find((card) => card.id === selectedCardId && card.isUnlocked) ?? null)
      : null;

  if (selectedCardId !== null && load?.status === 'ready' && selectedCard === null) {
    setSelectedCardId(null);
  }

  useEffect(() => {
    if (!courseId || !userId) {
      return;
    }

    const guard = ++requestGuardRef.current;
    const targetCourseId = courseId;
    const targetUserId = userId;

    const loadCollection = async () => {
      try {
        const nextCards = await getUserGachaCollection(targetCourseId, targetUserId);

        if (requestGuardRef.current !== guard) {
          return;
        }

        setLoad({
          status: 'ready',
          cards: nextCards,
        });
      } catch (error) {
        if (requestGuardRef.current !== guard) {
          return;
        }

        setLoad({
          status: 'error',
          message: collectionLoadError(error),
        });
      }
    };

    void loadCollection();

    return () => {
      requestGuardRef.current += 1;
    };
  }, [courseId, reloadKey, userId]);

  useEffect(() => {
    const previousCardId = previousSelectedCardIdRef.current;
    previousSelectedCardIdRef.current = selectedCardId;

    if (!previousCardId || selectedCardId) {
      return;
    }

    const button = cardButtonRefs.current.get(previousCardId);

    if (button?.isConnected) {
      button.focus({ preventScroll: true });
    }
  }, [selectedCardId]);

  const normalizedSearch = search.trim().toLowerCase();
  const hasSearch = normalizedSearch.length > 0;
  const filtersActive = hasSearch || rarityFilter !== 'all';

  const filteredCards = useMemo(
    () =>
      cards.filter((card) => {
        if (rarityFilter !== 'all' && card.rarity !== rarityFilter) {
          return false;
        }

        if (!hasSearch) {
          return true;
        }

        return card.isUnlocked && card.title.toLowerCase().includes(normalizedSearch);
      }),
    [cards, hasSearch, normalizedSearch, rarityFilter],
  );

  const retryLoad = () => {
    if (!courseId || !userId) {
      return;
    }

    setLoad({ status: 'loading' });
    setReloadKey((current) => current + 1);
  };

  const closeDetails = () => {
    setSelectedCardId(null);
  };

  if (!courseId) {
    return (
      <AppLayout allowPageScroll>
        <div className="p-6 text-accent">Course id не найден</div>
      </AppLayout>
    );
  }

  const totalCards = cards.length;
  const unlockedCards = cards.filter((card) => card.isUnlocked).length;
  const coursePath = routes.course.replace(':courseId', courseId);
  const showCollection = !isCollectionLoading && !errorMessage && Boolean(userId);

  return (
    <AppLayout allowPageScroll>
      <div className="min-w-0 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <div className="flex min-w-0 items-center justify-between gap-3">
          <h1 className="min-w-0 truncate text-xl font-bold text-text-primary">Коллекция карт</h1>
          <div className="shrink-0">
            <BackButton fallbackTo={coursePath} label="К курсу" />
          </div>
        </div>

        {userId ? (
          <div className="mt-3 grid gap-2 sm:grid-cols-[minmax(0,1fr)_11.5rem]">
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              enterKeyHint="search"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              aria-label="Поиск по названию"
              placeholder="Поиск по названию"
              className="min-h-11 w-full min-w-0 scroll-mb-[40dvh] rounded-xl border border-border bg-surface px-3 text-base text-text-primary outline-none transition focus:border-primary focus:ring-2 focus:ring-primary-light"
            />

            <select
              value={rarityFilter}
              onChange={(event) => setRarityFilter(event.target.value as GachaCardRarity | 'all')}
              aria-label="Редкость"
              className="min-h-11 w-full min-w-0 scroll-mb-[40dvh] rounded-xl border border-border bg-surface px-3 text-base text-text-primary outline-none transition focus:border-primary focus:ring-2 focus:ring-primary-light"
            >
              {rarityOptions.map((option) => (
                <option key={option} value={option}>
                  {rarityFilterLabelMap[option]}
                </option>
              ))}
            </select>
          </div>
        ) : null}

        {showCollection ? (
          <div className="mt-3">
            <div className="flex min-w-0 items-baseline justify-between gap-3">
              <p className="min-w-0 text-sm text-text-primary">
                Собрано {unlockedCards} из {totalCards} карт
              </p>
              {filtersActive ? (
                <p className="shrink-0 text-sm text-text-secondary">
                  Найдено {filteredCards.length}
                </p>
              ) : null}
            </div>
            {totalCards > 0 ? (
              <div
                className="mt-1.5 h-1 overflow-hidden rounded-full bg-border"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={totalCards}
                aria-valuenow={unlockedCards}
                aria-label={`Собрано ${unlockedCards} из ${totalCards} карт`}
              >
                <div
                  className="h-full rounded-full bg-primary"
                  style={{ width: `${(unlockedCards / totalCards) * 100}%` }}
                />
              </div>
            ) : null}
          </div>
        ) : null}

        {isCollectionLoading || (isAuthLoading && !userId) ? (
          <p className="mt-6 text-sm text-text-secondary">Загрузка...</p>
        ) : null}

        {!isAuthLoading && !userId ? (
          <p className="mt-4 text-sm text-accent" role="alert">
            Пользователь не найден
          </p>
        ) : null}

        {errorMessage ? (
          <div className="mt-4" role="alert">
            <p className="rounded-2xl border border-accent bg-secondary px-4 py-3 text-sm text-accent">
              {errorMessage}
            </p>
            <button
              type="button"
              onClick={retryLoad}
              className="mt-3 inline-flex min-h-11 items-center rounded-2xl bg-primary px-4 text-sm font-medium text-white transition hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              Повторить
            </button>
          </div>
        ) : null}

        {showCollection && totalCards === 0 ? (
          <p className="mt-6 text-sm text-text-secondary">В этом курсе пока нет карт.</p>
        ) : null}

        {showCollection && totalCards > 0 && filteredCards.length === 0 ? (
          <p className="mt-6 text-sm text-text-secondary">По текущим фильтрам ничего не найдено.</p>
        ) : null}

        {showCollection && filteredCards.length > 0 ? (
          <ul className="mt-4 grid list-none grid-cols-2 items-start gap-x-2 gap-y-3 p-0 sm:grid-cols-3 sm:gap-x-3 md:grid-cols-4 min-[1024px]:grid-cols-5 min-[1200px]:grid-cols-6">
            {filteredCards.map((card) => (
              <li key={card.id} className="min-w-0">
                {card.isUnlocked ? (
                  <button
                    type="button"
                    ref={(node) => {
                      if (!node) {
                        return;
                      }

                      cardButtonRefs.current.set(card.id, node);

                      return () => {
                        if (cardButtonRefs.current.get(card.id) === node) {
                          cardButtonRefs.current.delete(card.id);
                        }
                      };
                    }}
                    aria-label={`Открыть карту ${card.title}`}
                    aria-haspopup="dialog"
                    aria-expanded={selectedCard?.id === card.id}
                    onClick={() => {
                      setSelectedCardId(card.id);
                    }}
                    className={cardButtonClassName}
                  >
                    <GachaCard
                      rarity={card.rarity}
                      imageUrl={card.image_url ?? ''}
                      alt=""
                      imageTransform={card.image_transform}
                    />
                    <p className="mt-1 truncate text-center text-xs leading-4 font-medium text-text-primary sm:text-sm">
                      {card.title}
                    </p>
                  </button>
                ) : (
                  <>
                    <GachaCard
                      rarity={card.rarity}
                      imageUrl=""
                      alt="Закрытая карта"
                      isLocked
                      imageTransform={null}
                    />
                    <p className="mt-1 truncate text-center text-xs leading-4 text-text-secondary sm:text-sm">
                      ???
                    </p>
                  </>
                )}
              </li>
            ))}
          </ul>
        ) : null}
      </div>

      {selectedCard && userId ? (
        <GachaCardDetailsOverlay
          key={selectedCard.id}
          card={selectedCard}
          userId={userId}
          courseId={courseId}
          onClose={closeDetails}
        />
      ) : null}
    </AppLayout>
  );
};
