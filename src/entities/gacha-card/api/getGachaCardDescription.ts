import { mapGachaCardDescription } from '@/entities/gacha-card/lib/mapGachaCardDescription';
import type { GachaCardDescription } from '@/entities/gacha-card/model/types';
import { supabase } from '@/shared/api/supabase/client';

// A missing row is valid. RLS can also hide a description the caller cannot
// read, so null does not prove that the card has no description.
export const getGachaCardDescription = async (
  cardId: string,
): Promise<GachaCardDescription | null> => {
  const { data, error } = await supabase
    .from('gacha_card_descriptions')
    .select('card_id, description')
    .eq('card_id', cardId)
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }

  if (!data) {
    return null;
  }

  const description = mapGachaCardDescription(data);

  if (description.card_id !== cardId) {
    throw new Error('Некорректный ответ описания карты');
  }

  return description;
};
