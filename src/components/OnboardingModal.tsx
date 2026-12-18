import { ArrowRight, Check, Feather, ShieldCheck, Sparkles, Trophy, X } from 'lucide-react';
import { useState } from 'react';

interface Props {
  onClose: () => void;
}

const SLIDES = [
  {
    icon: Trophy,
    badge: 'Шаг 1 из 3',
    title: 'Добро пожаловать в «Турнир талантов»',
    description:
      'Площадка для проведения честных творческих и семейных конкурсов в сообществах ВКонтакте. Участвуйте в открытых выпусках или организуйте свой конкурс за 1 минуту.',
    accent: 'bg-emerald-800 text-white',
  },
  {
    icon: ShieldCheck,
    badge: 'Шаг 2 из 3',
    title: 'Честное тайное голосование',
    description:
      'Во время приёма работ и голосования имена авторов скрыты. Участники оценивают только сами стихи, рассказы, фотографии и детские поделки без предвзятости.',
    accent: 'bg-amber-500 text-white',
  },
  {
    icon: Sparkles,
    badge: 'Шаг 3 из 3',
    title: 'Итоги, награды и личный сборник',
    description:
      'После завершения голосования имена авторов раскрываются, определяются победители, а все ваши произведения бережно сохраняются в личном творческом сборнике.',
    accent: 'bg-emerald-700 text-white',
  },
];

export function OnboardingModal({ onClose }: Props) {
  const [step, setStep] = useState(0);
  const current = SLIDES[step];
  const Icon = current.icon;
  const isLast = step === SLIDES.length - 1;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/60 p-4 backdrop-blur-xs">
      <div className="card relative w-full max-w-md overflow-hidden p-6 text-center shadow-xl">
        <button
          type="button"
          onClick={onClose}
          aria-label="Закрыть обучение"
          className="absolute top-3.5 right-3.5 rounded-xl p-1.5 text-stone-400 transition hover:bg-stone-100 hover:text-stone-700"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-stone-100 px-3 py-1 font-ui text-[11px] font-semibold text-stone-600">
          <Feather className="h-3 w-3 text-emerald-700" />
          {current.badge}
        </div>

        <div className={`mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl shadow-sm ${current.accent}`}>
          <Icon className="h-7 w-7" />
        </div>

        <h2 className="text-xl font-semibold leading-snug text-stone-900">{current.title}</h2>
        <p className="font-ui mx-auto mt-2.5 max-w-sm text-sm leading-relaxed text-stone-600">{current.description}</p>

        <div className="mt-5 flex items-center justify-center gap-1.5">
          {SLIDES.map((_, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => setStep(idx)}
              aria-label={`Слайд ${idx + 1}`}
              className={`h-2 rounded-full transition-all ${
                idx === step ? 'w-6 bg-emerald-800' : 'w-2 bg-stone-300 hover:bg-stone-400'
              }`}
            />
          ))}
        </div>

        <div className="mt-6 flex gap-2">
          {!isLast ? (
            <>
              <button type="button" onClick={onClose} className="btn-secondary flex-1 text-xs">
                Пропустить
              </button>
              <button type="button" onClick={() => setStep((s) => s + 1)} className="btn-primary flex-1 text-xs">
                Далее
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </>
          ) : (
            <button type="button" onClick={onClose} className="btn-primary w-full text-sm">
              <Check className="h-4 w-4" />
              Начать пользоваться
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
