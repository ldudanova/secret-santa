// После входа Google/Telegram/почта возвращают пользователя на главную страницу сайта,
// а не туда, куда он шёл (например, #/join/код). Поэтому путь запоминаем заранее:
// в localStorage и в самом адресе возврата (?next=...) — на случай, если localStorage потеряется.

const KEY = 'santa:returnTo';
const PARAM = 'next';

function isValid(path: string | null): path is string {
  return !!path && path.startsWith('/') && !path.startsWith('//') && path !== '/' && path !== '/login';
}

export function saveReturnTo(path: string) {
  if (isValid(path)) localStorage.setItem(KEY, path);
}

export function clearReturnTo() {
  localStorage.removeItem(KEY);
}

/** Адрес, куда Supabase вернёт пользователя после входа */
export function loginRedirectUrl(): string {
  const base = window.location.origin + import.meta.env.BASE_URL;
  const path = localStorage.getItem(KEY);
  return isValid(path) ? `${base}?${PARAM}=${encodeURIComponent(path)}` : base;
}

/** Забирает сохранённый путь (один раз) и убирает ?next= из адреса */
export function takeReturnTo(): string | null {
  const url = new URL(window.location.href);
  const fromUrl = url.searchParams.get(PARAM);
  if (fromUrl !== null) {
    url.searchParams.delete(PARAM);
    window.history.replaceState(window.history.state, '', url.toString());
  }
  const fromStorage = localStorage.getItem(KEY);
  clearReturnTo();
  if (isValid(fromUrl)) return fromUrl;
  return isValid(fromStorage) ? fromStorage : null;
}
