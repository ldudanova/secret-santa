const DUPLICATE_NAME =
    'В коробке уже есть участник с таким именем. Добавь фамилию или её первую букву, например «Юля К.».';

/** Имя в сравнимом виде — так же, как public.name_key в базе: без лишних пробелов, без регистра, ё = е */
export function nameKey(name: string): string {
    return name.trim().replace(/\s+/g, ' ').toLowerCase().replace(/ё/g, 'е');
}

/** Есть ли уже такое имя среди участников (кроме карточки exceptId) */
export function isDuplicateName(name: string, participants: { id: string; name: string }[], exceptId?: string): boolean {
    const key = nameKey(name);
    return participants.some((p) => p.id !== exceptId && nameKey(p.name) === key);
}

export const duplicateNameText = DUPLICATE_NAME;

/** Понятный текст для ошибок базы, которые может увидеть пользователь */
export function friendlyError(error: { code?: string; message: string }): string {
    if (error.code === '23505' && error.message.includes('participants_box_name_uniq')) return DUPLICATE_NAME;
    // Тексты ошибок из базы, созданной до перехода сайта на «ты»
    const informal: [string, string][] = [
        ['Укажите своё имя', 'Укажи своё имя'],
        ['Укажите имя', 'Укажи имя'],
        ['Вы не участвуете в этой коробке', 'Ты не участвуешь в этой коробке'],
        ['попросите организатора', 'попроси организатора'],
    ];
    return informal.reduce((msg, [from, to]) => msg.replace(from, to), error.message);
}
