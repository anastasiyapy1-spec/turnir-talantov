import type { ContestFormat } from './types';

export interface FormatTerms {
  formatLabel: string;
  formatName: string;
  formatHint: string;
  isVisual: boolean;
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
  submitButton: string;
  submittedToast: string;
  feedLabel: string;
  deadlineLabel: string;
  resultsItemsLabel: string;
  emptyFeed: string;
  emptyCollection: string;
  emptyWorksTitle: string;
  emptyWorksDescription: string;
  itemNumberLabel: string;
  yourItem: string;
  addItemAdmin: string;
  authorOfItem: string;
  bodyPlaceholder: string;
  limitReached: string;
  countLabel: string;
  workCount: [string, string, string];
}

export const FORMAT_KEYS: ContestFormat[] = ['poetry', 'creative'];

const TEXT_TERMS: FormatTerms = {
  formatLabel: 'Текстовые работы (стихи, проза, рассказы, тексты песен)',
  formatName: 'Текстовый конкурс',
  formatHint: 'Стихи, проза, рассказы, эссе, тексты песен',
  isVisual: false,
  workNominative: 'работа',
  workPlural: 'работы',
  workGenitivePlural: 'работ',
  author: 'автор',
  collectionTitle: 'Сборник работ',
  collectionTab: 'Мой сборник',
  collectionHistory: 'Все текстовые работы за историю конкурса',
  submitTitle: 'Новая текстовая работа',
  editTitle: 'Редактирование работы',
  sendItem: 'Отправить работу',
  submitButton: 'Отправить работу',
  submittedToast: 'Работа отправлена на конкурс',
  feedLabel: 'Лента работ',
  deadlineLabel: 'Приём работ',
  resultsItemsLabel: 'Работы выпуска',
  emptyFeed: 'Пока никто не отправил работу. Будьте первым!',
  emptyCollection: 'Вы ещё не отправляли работы.',
  emptyWorksTitle: 'Работ пока нет',
  emptyWorksDescription: 'Пока никто не отправил работу. Будьте первым!',
  itemNumberLabel: 'Работа №',
  yourItem: 'Ваша работа',
  addItemAdmin: 'Добавить работу от участника',
  authorOfItem: 'Автор работы',
  bodyPlaceholder: 'Текст произведения (стихи, проза, рассказ или песня)…',
  limitReached: 'Вы отправили максимум работ на этот выпуск.',
  countLabel: 'Работ',
  workCount: ['работа', 'работы', 'работ'],
};

const VISUAL_TERMS: FormatTerms = {
  formatLabel: 'Графические работы (фотографии, рисунки, иллюстрации)',
  formatName: 'Графический конкурс',
  formatHint: 'Фотографии, рисунки, иллюстрации, открытки',
  isVisual: true,
  workNominative: 'работа',
  workPlural: 'работы',
  workGenitivePlural: 'работ',
  author: 'автор',
  collectionTitle: 'Галерея работ',
  collectionTab: 'Мой сборник',
  collectionHistory: 'Все графические работы за историю конкурса',
  submitTitle: 'Новая графическая работа',
  editTitle: 'Редактирование работы',
  sendItem: 'Отправить работу',
  submitButton: 'Прикрепить работу на конкурс',
  submittedToast: 'Графическая работа отправлена на конкурс',
  feedLabel: 'Галерея работ',
  deadlineLabel: 'Приём работ',
  resultsItemsLabel: 'Работы выпуска',
  emptyFeed: 'Пока никто не загрузил работу. Будьте первым!',
  emptyCollection: 'Вы ещё не загружали работы.',
  emptyWorksTitle: 'Работ пока нет',
  emptyWorksDescription: 'Пока никто не загрузил фотографию или рисунок. Будьте первым!',
  itemNumberLabel: 'Работа №',
  yourItem: 'Ваша работа',
  addItemAdmin: 'Добавить работу от участника',
  authorOfItem: 'Автор работы',
  bodyPlaceholder: 'Короткое описание или комментарий к работе (необязательно)…',
  limitReached: 'Вы отправили максимум работ на этот выпуск.',
  countLabel: 'Работ',
  workCount: ['работа', 'работы', 'работ'],
};

export const FORMAT_TERMS: Record<ContestFormat, FormatTerms> = {
  poetry: TEXT_TERMS,
  prose: TEXT_TERMS,
  song_lyrics: TEXT_TERMS,
  creative: VISUAL_TERMS,
};

export function termsFor(format: ContestFormat | string | null | undefined): FormatTerms {
  if (format === 'creative') return VISUAL_TERMS;
  return TEXT_TERMS;
}

export const FORMAT_OPTIONS: { value: ContestFormat; label: string; hint: string }[] = [
  { value: 'poetry', label: 'Текстовые работы', hint: 'Стихи, проза, рассказы, эссе, тексты песен' },
  { value: 'creative', label: 'Графические работы', hint: 'Фотографии, рисунки, иллюстрации, открытки' },
];
