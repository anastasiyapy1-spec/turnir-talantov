import { BookOpen, Feather, Users, X } from 'lucide-react';

interface Props {
  role: 'participant' | 'organizer';
  onClose: () => void;
}

export function RoleGuidesModal({ role, onClose }: Props) {
  const isOrg = role === 'organizer';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-stone-900/60 p-4 backdrop-blur-xs sm:items-center"
      onClick={onClose}
    >
      <div
        className="card max-h-[88vh] w-full max-w-md overflow-y-auto p-5 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-stone-100 pb-3">
          <div className="flex items-center gap-2.5">
            <span
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                isOrg ? 'bg-amber-100 text-amber-800' : 'bg-emerald-800 text-white'
              }`}
            >
              {isOrg ? <Feather className="h-4 w-4" /> : <Users className="h-4 w-4" />}
            </span>
            <div>
              <h3 className="text-base font-semibold text-stone-900">
                {isOrg ? 'Инструкция для организаторов' : 'Инструкция для участников'}
              </h3>
              <p className="font-ui text-xs text-stone-500">Пошаговая шпаргалка за 1 минуту</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-100 hover:text-stone-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {isOrg ? (
          <ol className="font-ui mt-4 space-y-3 text-xs leading-relaxed text-stone-700">
            <li className="rounded-xl bg-stone-50 p-3">
              <strong className="text-stone-900">1. Подключите площадку.</strong> Выберите ваше сообщество ВК или нажмите <em>«Создать клуб / класс / группу»</em>, если группы ВК нет (подходит для детских садов, школ и чатов в MAX).
            </li>
            <li className="rounded-xl bg-stone-50 p-3">
              <strong className="text-stone-900">2. Запустите выпуск.</strong> Во вкладке <em>«Управление»</em> укажите тему конкурса, формат (стихи, проза, рисунки/поделки или детский конкурс) и сроки приёма и голосования.
            </li>
            <li className="rounded-xl bg-stone-50 p-3">
              <strong className="text-stone-900">3. Пригласите участников.</strong> Нажмите <em>«Пригласить в конкурс»</em> и отправьте готовую карточку в чат или на стену группы.
            </li>
            <li className="rounded-xl bg-stone-50 p-3">
              <strong className="text-stone-900">4. Итоги и дипломы.</strong> После окончания таймера система сама определит 1–3 места и сформирует красивые именные дипломы А4 для всех призёров.
            </li>
          </ol>
        ) : (
          <ol className="font-ui mt-4 space-y-3 text-xs leading-relaxed text-stone-700">
            <li className="rounded-xl bg-stone-50 p-3">
              <strong className="text-stone-900">1. Войдите в конкурс.</strong> Перейдите по ссылке-приглашению от организатора или выберите открытый турнир в разделе <em>«Для участников»</em>.
            </li>
            <li className="rounded-xl bg-stone-50 p-3">
              <strong className="text-stone-900">2. Отправьте работу.</strong> Пока идёт приём, загрузите стихотворение, текст или фото творческой работы. Все работы публикуются анонимно под номерами.
            </li>
            <li className="rounded-xl bg-stone-50 p-3">
              <strong className="text-stone-900">3. Голосуйте и пишите рецензии.</strong> Когда откроется голосование, ставьте сердечки понравившимся работам и оставляйте отзывы. За свои работы голосовать нельзя.
            </li>
            <li className="rounded-xl bg-stone-50 p-3">
              <strong className="text-stone-900">4. Скачайте диплом и сборник.</strong> После подведения итогов откроются имена авторов, а победители смогут скачать именные дипломы. Все ваши работы навсегда сохраняются в разделе <em>«Мой сборник»</em>.
            </li>
          </ol>
        )}

        <button type="button" onClick={onClose} className="btn-primary mt-5 w-full text-xs">
          <BookOpen className="h-3.5 w-3.5" />
          <span>Всё понятно</span>
        </button>
      </div>
    </div>
  );
}
