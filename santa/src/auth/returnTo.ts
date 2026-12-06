// После входа Google/почта возвращают пользователя на главную страницу сайта,
// а не туда, куда он шёл (например, #/join/код). Поэтому путь сохраняем заранее.

const KEY = 'santa:returnTo';

export function saveReturnTo(path: string) {
  if (path && path !== '/' && path !== '/login') localStorage.setItem(KEY, path);
}

/** Забирает сохранённый путь (один раз) */
export function takeReturnTo(): string | null {
  const path = localStorage.getItem(KEY);
  localStorage.removeItem(KEY);
  return path;
}
