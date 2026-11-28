import { useEffect, useRef, useState } from 'react';
import { getGachaCardDescription } from '@/entities/gacha-card/api/getGachaCardDescription';

export type GachaCardDescriptionStatus =
  | { status: 'loading' }
  | { status: 'ready'; description: string }
  | { status: 'empty' }
  | { status: 'error'; message: string };

type StoredDescriptionStatus = GachaCardDescriptionStatus & {
  cardId: string;
  scopeKey: string;
};

const descriptionLoadError = (error: unknown) =>
  error instanceof Error && error.message.trim().length > 0
    ? error.message
    : 'Не удалось загрузить описание';

export const useGachaCardDescription = (cardId: string, userId: string, courseId: string) => {
  const scopeKey = `${userId}:${courseId}`;
  const [stored, setStored] = useState<StoredDescriptionStatus | null>(null);
  const [attempt, setAttempt] = useState(0);
  const requestGuardRef = useRef(0);

  useEffect(() => {
    const guard = ++requestGuardRef.current;
    const requestedCardId = cardId;
    const requestedScopeKey = scopeKey;

    const loadDescription = async () => {
      try {
        const description = await getGachaCardDescription(requestedCardId);

        if (requestGuardRef.current !== guard) {
          return;
        }

        if (!description || description.description.trim().length === 0) {
          setStored({
            status: 'empty',
            cardId: requestedCardId,
            scopeKey: requestedScopeKey,
          });
          return;
        }

        if (description.card_id !== requestedCardId) {
          setStored({
            status: 'error',
            cardId: requestedCardId,
            scopeKey: requestedScopeKey,
            message: 'Некорректный ответ описания карты',
          });
          return;
        }

        setStored({
          status: 'ready',
          cardId: requestedCardId,
          scopeKey: requestedScopeKey,
          description: description.description,
        });
      } catch (error) {
        if (requestGuardRef.current !== guard) {
          return;
        }

        setStored({
          status: 'error',
          cardId: requestedCardId,
          scopeKey: requestedScopeKey,
          message: descriptionLoadError(error),
        });
      }
    };

    void loadDescription();

    return () => {
      requestGuardRef.current += 1;
    };
  }, [attempt, cardId, scopeKey]);

  const load: GachaCardDescriptionStatus =
    stored && stored.cardId === cardId && stored.scopeKey === scopeKey
      ? stored
      : { status: 'loading' };

  const retry = () => {
    setStored({
      status: 'loading',
      cardId,
      scopeKey,
    });
    setAttempt((current) => current + 1);
  };

  return { load, retry };
};
