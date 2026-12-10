import type { ContestFormat } from './types';

export interface FormatTerms {
  formatLabel: string;
  workNominative: string;
  workPlural: string;
  workGenitivePlural: string;
  author: string;
  collectionTitle: string;
  collectionTab: string;
  collectionHistory: string;
  submitTitle: string;
  editTitle: string;
  sendItem: string;
  feedLabel: string;
  deadlineLabel: string;
  resultsItemsLabel: string;
  emptyFeed: string;
  emptyCollection: string;
  itemNumberLabel: string;
  yourItem: string;
  addItemAdmin: string;
  authorOfItem: string;
  bodyPlaceholder: string;
  limitReached: string;
  countLabel: string;
}

export const FORMAT_KEYS: ContestFormat[] = ['poetry', 'prose', 'song_lyrics', 'creative'];

export const FORMAT_TERMS: Record<ContestFormat, FormatTerms> = {
  poetry: {
    formatLabel: 'Поэзия (стихи)',
    workNominative: 'стихотворение',
    workPlural: 'стихи',
    workGenitivePlural: 'стихов',
    author: 'поэт',
    collectionTitle: 'Сборник стихов',
    collectionTab: 'Мой сборник',
    collectionHistory: 'Все стихи за историю клуба',
    submitTitle: 'Новое стихотворение',
    editTitle: 'Редактирование стиха',
    sendItem: 'Отправить стих',
    feedLabel: 'Лента стихов',
    deadlineLabel: 'Приём стихов',
    resultsItemsLabel: 'Стихи игры',
    emptyFeed: 'Пока никто не отправил стихотворение. Будьте первым!',
    emptyCollection: 'Вы ещё не отправляли стихотворения.',
    itemNumberLabel: 'Стих №',
    yourItem: 'Ваш стих',
    addItemAdmin: 'Добавить стих от участника',
    authorOfItem: 'Автор стихотворения',
    bodyPlaceholder: 'Текст стихотворения…',
    limitReached: 'Вы отправили максимум стихотворений (3 из 3) на эту игру.',
    countLabel: 'Стихов',
  },
  prose: {
    formatLabel: 'Проза / Рассказы',
    workNominative: 'рассказ',
    workPlural: 'рассказы',
    workGenitivePlural: 'рассказов',
    author: 'автор',
    collectionTitle: 'Сборник рассказов',
    collectionTab: 'Мой сборник',
    collectionHistory: 'Все рассказы за историю клуба',
    submitTitle: 'Новый рассказ',
    editTitle: 'Редактирование рассказа',
    sendItem: 'Отправить рассказ',
    feedLabel: 'Лента рассказов',
    deadlineLabel: 'Приём рассказов',
    resultsItemsLabel: 'Рассказы игры',
    emptyFeed: 'Пока никто не отправил рассказ. Будьте первым!',
    emptyCollection: 'Вы ещё не отправляли рассказов.',
    itemNumberLabel: 'Рассказ №',
    yourItem: 'Ваш рассказ',
    addItemAdmin: 'Добавить рассказ от участника',
    authorOfItem: 'Автор рассказа',
    bodyPlaceholder: 'Текст рассказа…',
    limitReached: 'Вы отправили максимум рассказов (3 из 3) на этот конкурс.',
    countLabel: 'Рассказов',
  },
  song_lyrics: {
    formatLabel: 'Тексты песен',
    workNominative: 'текст песни',
    workPlural: 'тексты песен',
    workGenitivePlural: 'текстов песен',
    author: 'автор',
    collectionTitle: 'Сборник песен',
    collectionTab: 'Мой сборник',
    collectionHistory: 'Все тексты песен за историю клуба',
    submitTitle: 'Новый текст песни',
    editTitle: 'Редактирование текста песни',
    sendItem: 'Отправить текст песни',
    feedLabel: 'Лента текстов песен',
    deadlineLabel: 'Приём текстов песен',
    resultsItemsLabel: 'Тексты песен игры',
    emptyFeed: 'Пока никто не отправил текст песни. Будьте первым!',
    emptyCollection: 'Вы ещё не отправляли текстов песен.',
    itemNumberLabel: 'Текст песни №',
    yourItem: 'Ваш текст песни',
    addItemAdmin: 'Добавить текст песни от участника',
    authorOfItem: 'Автор текста песни',
    bodyPlaceholder: 'Текст песни…',
    limitReached: 'Вы отправили максимум текстов песен (3 из 3) на этот конкурс.',
    countLabel: 'Текстов песен',
  },
  creative: {
    formatLabel: 'Творческая работа / Эссе',
    workNominative: 'работа',
    workPlural: 'работы',
    workGenitivePlural: 'работ',
    author: 'участник',
    collectionTitle: 'Сборник работ',
    collectionTab: 'Мой сборник',
    collectionHistory: 'Все работы за историю клуба',
    submitTitle: 'Новая работа',
    editTitle: 'Редактирование работы',
    sendItem: 'Отправить работу',
    feedLabel: 'Лента работ',
    deadlineLabel: 'Приём работ',
    resultsItemsLabel: 'Работы игры',
    emptyFeed: 'Пока никто не отправил работу. Будьте первым!',
    emptyCollection: 'Вы ещё не отправляли работ.',
    itemNumberLabel: 'Работа №',
    yourItem: 'Ваша работа',
    addItemAdmin: 'Добавить работу от участника',
    authorOfItem: 'Автор работы',
    bodyPlaceholder: 'Текст работы…',
    limitReached: 'Вы отправили максимум работ (3 из 3) на этот конкурс.',
    countLabel: 'Работ',
  },
};

export function termsFor(format: ContestFormat | string | null | undefined): FormatTerms {
  if (format && format in FORMAT_TERMS) return FORMAT_TERMS[format as ContestFormat];
  return FORMAT_TERMS.poetry;
}
export const FORMAT_OPTIONS: { value: ContestFormat; label: string; hint: string }[] = [
  { value: 'poetry', label: 'Поэзия', hint: 'Стихотворения и поэмы' },
  { value: 'prose', label: 'Проза', hint: 'Рассказы, миниатюры и эссе' },
  { value: 'song_lyrics', label: 'Тексты песен', hint: 'Песенная поэзия' },
  { value: 'creative', label: 'Творчество', hint: 'Свободный литературный формат' },
];
