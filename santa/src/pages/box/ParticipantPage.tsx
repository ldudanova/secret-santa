import { Navigate, useParams } from 'react-router-dom';
import BackLink from '../../components/BackLink';
import { useAuth } from '../../auth/AuthProvider';
import MyCard from '../../components/MyCard';
import LeaveBox from '../../components/LeaveBox';
import { card } from '../../components/ui';
import { useBox } from './BoxLayout';

/**
 * Карточка участника. Участник редактирует свою карточку,
 * организатор — карточку любого участника коробки.
 */
export default function ParticipantPage({ self = false }: { self?: boolean }) {
  const { pid } = useParams();
  const { user } = useAuth();
  const { box, participants, me, isAdmin, reload } = useBox();
  // self: вкладка «Моя карточка» (/boxes/:id/me)
  const participant = self ? me : participants.find((p) => p.id === pid);

  if (self && !me) return <Navigate to={`/boxes/${box.id}`} replace />;

  const back = <BackLink fallback={`/boxes/${box.id}`} />;

  if (!participant) return <div className="space-y-4">{back}<p className="text-slate-500">Участник не найден.</p></div>;

  const isMe = participant.user_id === user?.id;
  if (!isMe && !isAdmin) {
    return (
      <div className="space-y-4">
        {back}
        <p className={`${card} text-slate-500`}>Карточку участника может посмотреть только он сам и организатор.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {!self && back}
      <MyCard
        key={participant.id}
        me={participant}
        onNameChange={reload}
        telegram={isMe}
        title={isMe ? 'Моя карточка' : `Карточка: ${participant.name}`}
        note={
          isMe
            ? 'Пожелания, адрес и телефон увидит только твой Тайный Санта после жеребьёвки (и организатор).'
            : participant.user_id
              ? 'Ты редактируешь карточку как организатор. Участник увидит твои изменения.'
              : 'Участник ещё не зарегистрировался. Можно заполнить карточку за него — она сохранится, когда он займёт своё имя.'
        }
      />
      {isMe && <LeaveBox boxId={box.id} drawn={box.status === 'drawn'} isAdmin={isAdmin} onLeft={reload} />}
    </div>
  );
}
