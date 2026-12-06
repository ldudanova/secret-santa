// Иконки-SVG. Цвет берут из текста (currentColor), размер — из шрифта (1em).

export function PencilIcon({ className = '' }: { className?: string }) {
  return (
    <svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" className={className}>
      <path d="M4 20h4l10-10a2.5 2.5 0 0 0-3.5-3.5L4.5 16.5z" />
      <path d="m14 7 3 3" />
    </svg>
  );
}

/** Стрелка аккордеона: вниз, при open — поворачивается вверх */
export function ChevronIcon({ open = false, className = '' }: { open?: boolean; className?: string }) {
  return (
    <svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" className={`transition-transform duration-200 ${open ? 'rotate-180' : ''} ${className}`}>
      <path d="M6 9l6 6 6-6" />
    </svg>
  );
}

export function CloseIcon({ className = '' }: { className?: string }) {
  return (
    <svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" focusable="false" className={className}>
      <path d="M6 6l12 12M18 6 6 18" />
    </svg>
  );
}
