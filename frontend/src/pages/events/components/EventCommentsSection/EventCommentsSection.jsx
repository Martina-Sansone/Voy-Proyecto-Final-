import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../../../context/AuthContext';
import { addEventComment, deleteEventComment } from '../../../../services/eventService';
import { TrashIcon, ChatBubbleIcon } from '../../../../components/icons';
import { PreviewPanel } from '../../../../design-system';
import styles from './EventCommentsSection.module.css';

function formatDate(dateStr) {
  if (!dateStr) return '';
  const date = new Date(dateStr);
  if (isNaN(date.getTime())) return '';
  return date.toLocaleDateString('es-AR', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function CommentCard({ text, author, date, onDelete, preview = false }) {
  const name = author?.nombre || 'Usuario';
  const username = author?.username || author?.id || author?._id;
  const avatar = author?.avatar || author?.avatarUrl || author?.fotoPerfil;
  const avatarColor = author?.avatarColor || 'transparent';
  const avatarStyle = avatarColor !== 'transparent' ? { background: avatarColor, padding: '2px' } : { background: '#1a1d29' };
  const role = author?.role || author?.rol;
  const [roleLabel, roleBadge] = role === 'artist' ? ['ARTISTA', styles.roleBadgeArtist]
    : role === 'producer' ? ['PRODUCTOR', styles.roleBadgeProducer] : ['FAN', styles.roleBadgeFan];
  const identity = <>
    <span className={styles.authorName}>{name}</span>
    {author?.username && <span className={styles.authorUsername}>@{author.username}</span>}
    <span className={`${styles.roleBadge} ${roleBadge}`}>{roleLabel}</span>
  </>;

  return (
    <div className={styles.commentCard}>
      <div className={styles.avatarSquare} style={avatarStyle}>
        {avatar ? <img src={avatar} alt="" className={styles.avatarImg} /> : name.charAt(0).toUpperCase()}
      </div>
      <div className={styles.commentBody}>
        <div className={styles.commentHeader}>
          {preview || !username ? <div className={styles.authorLink}>{identity}</div>
            : <Link to={`/profile/${username}`} className={styles.authorLink}>{identity}</Link>}
          {!preview && (
            <div className={styles.commentMeta}>
              <span className={styles.timeAgo}>{formatDate(date)}</span>
              {onDelete && (
                <button type="button" className={styles.deleteBtn} onClick={onDelete} title="Eliminar comentario">
                  <TrashIcon size={14} />
                </button>
              )}
            </div>
          )}
        </div>
        <div className={styles.commentText}>{text}</div>
      </div>
    </div>
  );
}

export default function EventCommentsSection({ eventId, initialComments = [], eventCreatorId }) {
  const { user, isAuthenticated } = useAuth();
  const [comments, setComments] = useState(initialComments);
  const [text, setText] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!text.trim() || isSubmitting) return;

    try {
      setIsSubmitting(true);
      setErrorMsg('');
      const updatedComments = await addEventComment(eventId, text.trim());
      setComments(updatedComments.map((c) => ({
        id: c._id || c.id,
        texto: c.texto,
        createdAt: c.createdAt,
        usuario: c.usuario ? {
          id: c.usuario._id || c.usuario.id,
          nombre: c.usuario.nombre || 'Usuario',
          username: c.usuario.username || '',
          avatar: c.usuario.avatar || c.usuario.avatarUrl || c.usuario.fotoPerfil || '',
          avatarColor: c.usuario.avatarColor || '#00FF9F',
          role: c.usuario.role || c.usuario.rol || 'client',
        } : null,
      })));
      setText('');
    } catch (err) {
      console.error(err);
      setErrorMsg('No se pudo enviar el comentario. Intentalo de nuevo.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (commentId) => {
    try {
      await deleteEventComment(eventId, commentId);
      setComments((prev) => prev.filter((c) => c.id !== commentId && c._id !== commentId));
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <div className={styles.commentsSection}>
      <div className={styles.headerRow}>
        <h2 className={styles.title}>
          <ChatBubbleIcon className={styles.titleIcon} size={20} />
          COMENTARIOS
        </h2>
        <span className={styles.countBadge}>{comments.length} COMENTARIOS</span>
      </div>

      {/* Form Box */}
      <div className={styles.formBox}>
        {isAuthenticated ? (
          <form onSubmit={handleSubmit}>
            <textarea
              className={styles.textarea}
              placeholder="Escribe un comentario..."
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={3}
            />
            {errorMsg && <div style={{ color: '#ef4444', fontSize: '0.8rem', marginTop: '6px' }}>{errorMsg}</div>}
            <div className={styles.formFooter}>
              <span className={styles.commentingNotice}>
                Comentando como <strong className={styles.commentingUser}>{user?.nombre || user?.username}</strong>
              </span>
              <button
                type="submit"
                className={styles.submitBtn}
                disabled={!text.trim() || isSubmitting}
              >
                {isSubmitting ? 'PUBLICANDO...' : 'PUBLICAR COMENTARIO'}
              </button>
            </div>
            {text.trim() && (
              <div className={styles.commentPreview}>
                <PreviewPanel title="Así se va a leer tu comentario">
                  <CommentCard text={text.trim()} author={user} preview />
                </PreviewPanel>
              </div>
            )}
          </form>
        ) : (
          <div className={styles.formFooter} style={{ justifyContent: 'center' }}>
            <span className={styles.loginNotice}>
              Para participar de la conversación, <Link to="/login" className={styles.loginLink}>iniciá sesión</Link>.
            </span>
          </div>
        )}
      </div>

      {/* Comments List */}
      {comments.length === 0 ? (
        <div className={styles.emptyComments}>
          Aún no hay comentarios en este evento. ¡Sé el primero en comentar!
        </div>
      ) : (
        <div className={styles.commentsList}>
          {comments.map(comment => {
            const authorId = comment.usuario?.id;
            const userId = user?._id || user?.id;
            const canDelete = userId && (userId === authorId || userId === eventCreatorId);
            const id = comment.id || comment._id;
            return <CommentCard key={id} text={comment.texto} author={comment.usuario}
              date={comment.createdAt} onDelete={canDelete ? () => handleDelete(id) : undefined} />;
          })}
        </div>
      )}
    </div>
  );
}
