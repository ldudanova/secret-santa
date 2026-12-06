// Весёлые аватарки-зверята. Пока это эмодзи, выбранные по id участника:
// у одного и того же человека зверёк всегда одинаковый.
// В v2 сюда можно подставить картинку из participants.avatar_url.

const ANIMALS = ['🦥', '🐧', '🐻', '🐱', '🦊', '🐼', '🐯', '🐵', '🦌', '🐰', '🐨', '🦁', '🐸', '🦉', '🐶', '🐹', '🐷', '🦝', '🐮', '🦔'];

function hash(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

function animalFor(id: string): string {
  return ANIMALS[hash(id) % ANIMALS.length];
}

const SIZES = {
  sm: 'h-9 w-9 text-xl',
  md: 'h-14 w-14 text-3xl',
  lg: 'h-24 w-24 text-5xl',
};

export default function Avatar({ id, size = 'md' }: { id: string; size?: keyof typeof SIZES }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-full bg-indigo-900 outline-2 outline-offset-2 outline-dashed outline-indigo-300 ${SIZES[size]}`}
      aria-hidden
    >
      {animalFor(id)}
    </span>
  );
}
