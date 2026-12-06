export type BoxStatus = 'draft' | 'drawn';

export interface Box {
  id: string;
  admin_id: string;
  name: string;
  budget_enabled: boolean;
  currency: string;
  budget_min: number | null;
  budget_max: number | null;
  invite_code: string;
  status: BoxStatus;
  created_at: string;
}

export interface Participant {
  id: string;
  box_id: string;
  /** null — карточку внёс админ, и её ещё никто не занял */
  user_id: string | null;
  name: string;
  avatar_url: string | null;
  created_at: string;
}

export interface ParticipantDetails {
  participant_id: string;
  wishes: string | null;
  address: string | null;
  phone: string | null;
}

/** Ответ get_box_by_invite() */
export interface InviteInfo {
  id: string;
  name: string;
  status: BoxStatus;
  free_participants: { id: string; name: string }[];
}

export function inviteUrl(code: string): string {
  return `${window.location.origin}${import.meta.env.BASE_URL}#/join/${code}`;
}

export const MAX_BOXES = 3;

export const CURRENCIES = [
  { code: 'RUB', symbol: '₽' },
  { code: 'EUR', symbol: '€' },
  { code: 'USD', symbol: '$' },
  { code: 'GBP', symbol: '£' },
  { code: 'KZT', symbol: '₸' },
  { code: 'BYN', symbol: 'Br' },
  { code: 'UAH', symbol: '₴' },
  { code: 'GEL', symbol: '₾' },
  { code: 'TRY', symbol: '₺' },
  { code: 'RSD', symbol: 'din' },
];

export function currencySymbol(code: string): string {
  return CURRENCIES.find((c) => c.code === code)?.symbol ?? code;
}

/** «1 000 – 3 000 ₽», «до 3 000 ₽», «от 1 000 ₽» или null, если бюджета нет */
export function formatBudget(box: Pick<Box, 'budget_enabled' | 'budget_min' | 'budget_max' | 'currency'>): string | null {
  if (!box.budget_enabled) return null;
  const fmt = (n: number) => n.toLocaleString('ru-RU');
  const sym = currencySymbol(box.currency);
  const { budget_min: min, budget_max: max } = box;
  if (min != null && max != null) return `${fmt(min)} – ${fmt(max)} ${sym}`;
  if (max != null) return `до ${fmt(max)} ${sym}`;
  if (min != null) return `от ${fmt(min)} ${sym}`;
  return null;
}
