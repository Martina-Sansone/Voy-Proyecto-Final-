import { useState } from 'react';
import { ChartNoAxesColumn, Check } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { voteInPoll } from '../../services/postService';
import styles from './Artists.module.css';

export default function PostPoll({ id, poll, authorId, onUpdate, preview = false }) {
  const { isAuthenticated, user } = useAuth();
  const location = useLocation();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const canVote = isAuthenticated && authorId !== (user?._id || user?.id);
  const total = poll.counts.reduce((sum, count) => sum + count, 0);

  async function vote(index) {
    if (pending || index === poll.myVote) return;
    setPending(true);
    setError('');
    try {
      onUpdate(id, await voteInPoll(id, index));
    } catch (requestError) {
      setError(requestError.response?.data?.mensaje || 'No se pudo guardar tu voto. Intentá de nuevo.');
    } finally {
      setPending(false);
    }
  }

  return (
    <section className={styles.poll} aria-label="Encuesta">
      <h3 className={styles.pollTitle}>
        <ChartNoAxesColumn aria-hidden="true" size={18} />
        <span>{poll.question}</span>
      </h3>
      <div className={styles.pollOptions}>
        {poll.options.map((option, index) => {
          const share = total ? (poll.counts[index] / total) * 100 : 0;
          const selected = poll.myVote === index;
          const content = <>
            <span className={styles.pollChoice}>{selected && <Check size={15} aria-hidden="true" />}{option}</span>
            <span className={styles.pollPercent}>{Math.round(share)}%</span>
          </>;
          const style = { '--poll-share': `${share}%` };
          return canVote || preview ? (
            <button key={index} type="button" className={styles.pollOption} style={style}
              aria-pressed={selected} disabled={preview || pending} onClick={() => vote(index)}>{content}</button>
          ) : (
            <div key={index} className={styles.pollOption} style={style}>{content}</div>
          );
        })}
      </div>
      <div className={styles.pollFooter}>
        <span role="status">{total} {total === 1 ? 'voto' : 'votos'}</span>
        {!preview && !isAuthenticated && <Link to="/login" state={{ from: location }}>Iniciá sesión para votar</Link>}
      </div>
      {error && <p className={styles.feedback} role="alert">{error}</p>}
    </section>
  );
}
