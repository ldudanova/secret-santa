import { useContext } from 'react';
import { AvatarContext, animalFor } from '../lib/avatars';

const SIZES = {
  /** на мобиле поменьше, с планшета как sm */
  xs: 'h-7 w-7 text-base sm:h-9 sm:w-9 sm:text-xl',
  sm: 'h-9 w-9 text-xl',
  md: 'h-14 w-14 text-3xl',
  lg: 'h-24 w-24 text-5xl',
};

/** Аватарка участника: зверёк без повторов внутри коробки */
export default function Avatar({ id, size = 'md' }: { id: string; size?: keyof typeof SIZES }) {
  const animals = useContext(AvatarContext);
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-full bg-indigo-900 outline-2 outline-offset-2 outline-dashed outline-indigo-300 ${SIZES[size]}`}
      aria-hidden
    >
      {animals.get(id) ?? animalFor(id)}
    </span>
  );
}
