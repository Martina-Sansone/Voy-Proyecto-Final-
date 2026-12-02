import { artistAvatarSource } from '../../services/api';
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { fetchPosts, savePost, deletePost, changeReaction } from '../../services/postService';
import styles from './Artists.module.css';

const REACTIONS = [
  ['❤️', 'Corazón'], ['🔥', 'Fuego'], ['😍', 'Encantado'],
  ['🎸', 'Guitarra'], ['😭', 'Llanto'], ['💀', 'Calavera']
];
const acceptedTypes = ['image/jpeg', 'image/png', 'image/webp'];
const dateFormatter = new Intl.DateTimeFormat('es-AR', { dateStyle: 'medium', timeStyle: 'short' });
const errorMessage = (error, fallback) => error.response?.data?.mensaje || fallback;

function PostEditor({ post, onSave, onCancel }) {
  const [text, setText] = useState(post?.text || '');
  const [images, setImages] = useState(post?.images || []);
  const [files, setFiles] = useState([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const objectUrls = useRef(new Set());

  useEffect(() => {
    const urls = objectUrls.current;
    return () => urls.forEach(url => URL.revokeObjectURL(url));
  }, []);

  function selectFiles(event) {
    const selected = [...event.target.files];
    event.target.value = '';
    if (images.length + files.length + selected.length > 3) {
      setError('Podés adjuntar hasta 3 imágenes.');
      return;
    }
    if (selected.some(file => !acceptedTypes.includes(file.type) || file.size > 3 * 1024 * 1024)) {
      setError('Elegí imágenes JPG, PNG o WebP de hasta 3 MB cada una.');
      return;
    }
    const previews = selected.map(file => {
      const url = URL.createObjectURL(file);
      objectUrls.current.add(url);
      return { file, url };
    });
    setFiles(current => [...current, ...previews]);
    setError('');
  }

  function removePreview(url) {
    URL.revokeObjectURL(url);
    objectUrls.current.delete(url);
    setFiles(current => current.filter(item => item.url !== url));
  }

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    if (!text.trim() && !images.length && !files.length) {
      setError('Agregá texto o una imagen para publicar.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const saved = await savePost(post?._id, text, images.map(image => image._id), files.map(item => item.file));
      onSave(saved);
    } catch (requestError) {
      setError(errorMessage(requestError, 'No se pudo guardar la publicación. Intentá de nuevo.'));
      setBusy(false);
    }
  }

  return (
    <form className={styles.card} onSubmit={submit}>
      <h2>{post ? 'Editar publicación' : 'Nueva publicación'}</h2>
      <label className={styles.field}>
        Texto <textarea autoFocus maxLength={1000} rows={4} value={text} onChange={event => setText(event.target.value)} disabled={busy} />
      </label>
      <label className={styles.field}>
        Imágenes JPG, PNG o WebP · hasta 3 de 3 MB
        <input type="file" multiple accept={acceptedTypes.join(',')} onChange={selectFiles} disabled={busy} />
      </label>
      {(images.length > 0 || files.length > 0) && <div className={styles.previews}>
        {images.map((image, index) => (
          <div key={image._id}>
            <img src={image.url} alt={`Imagen guardada ${index + 1}`} />
            <button type="button" disabled={busy} onClick={() => setImages(current => current.filter(item => item._id !== image._id))}>Quitar</button>
          </div>
        ))}
        {files.map(({ file, url }) => (
          <div key={url}>
            <img src={url} alt={file.name} />
            <button type="button" disabled={busy} onClick={() => removePreview(url)}>Quitar</button>
          </div>
        ))}
      </div>}
      {error && <p className={styles.feedback} role="alert">{error}</p>}
      <div className={styles.actions}>
        <button className={styles.primary} type="submit" disabled={busy}>{busy ? 'Guardando…' : post ? 'Guardar cambios' : 'Publicar'}</button>
        <button className={styles.button} type="button" onClick={onCancel} disabled={busy}>Cancelar</button>
      </div>
    </form>
  );
}

function PostCard({ post, canManage, onEdit, onDelete, onReaction }) {
  const { isAuthenticated } = useAuth();
  const { author } = post;
  const [pendingReaction, setPendingReaction] = useState(null);
  const reacting = pendingReaction !== null;
  const visibleReaction = reacting ? pendingReaction.emoji : post.myReaction;
  const [error, setError] = useState('');
  const [deleting, setDeleting] = useState(false);
  const displayName = author.nombreArtistico || author.nombre;
  const avatar = artistAvatarSource(author);

  async function react(emoji) {
    if (reacting) return;
    const nextReaction = post.myReaction === emoji ? null : emoji;
    setPendingReaction({ emoji: nextReaction });
    setError('');
    try {
      onReaction(post._id, await changeReaction(post._id, nextReaction));
    } catch (requestError) {
      setError(errorMessage(requestError, 'No se pudo guardar la reacción.'));
    } finally {
      setPendingReaction(null);
    }
  }

  async function remove() {
    if (deleting || !window.confirm('¿Eliminar esta publicación?')) return;
    setDeleting(true);
    setError('');
    try {
      await onDelete(post._id);
    } catch (requestError) {
      setError(errorMessage(requestError, 'No se pudo eliminar la publicación.'));
      setDeleting(false);
    }
  }

  return (
    <article className={`${styles.card} ${styles.interactiveCard}`}>
      <header className={styles.postHeader}>
        <Link className={styles.identity} to={`/profile/id/${author._id}`}>
          {avatar ? <img className={styles.avatar} src={avatar} alt="" /> : <span className={styles.avatar} aria-hidden="true">{displayName[0]}</span>}
          <strong>{displayName}</strong>
        </Link>
        <time dateTime={post.createdAt}>{dateFormatter.format(new Date(post.createdAt))}</time>
      </header>
      {post.text && <p className={styles.postText}>{post.text}</p>}
      {post.images.length > 0 && <div className={styles.images}>
        {post.images.map((image, index) => (
          <div key={image._id} className={styles.postMedia}>
            <img src={image.url} alt={`Imagen ${index + 1} de la publicación`} loading="lazy" />
          </div>
        ))}
      </div>}
      <div className={styles.reactions} aria-label="Reacciones">
        {REACTIONS.map(([emoji, label]) => {
          const count = (post.reactionCounts[emoji] || 0)
            + Number(visibleReaction === emoji) - Number(post.myReaction === emoji);
          return isAuthenticated ? (
            <button key={emoji} className={styles.button} type="button" aria-label={`${label}, ${count} reacciones`} aria-pressed={visibleReaction === emoji} disabled={reacting} onClick={() => react(emoji)}>
              {emoji} {count}
            </button>
          ) : <span className={styles.reactionCount} key={emoji} aria-label={`${label}, ${count} reacciones`}>{emoji} {count}</span>;
        })}
      </div>
      {canManage && <div className={styles.actions}>
        <button className={styles.button} type="button" onClick={() => onEdit(post)} disabled={deleting}>Editar</button>
        <button className={styles.button} type="button" onClick={remove} disabled={deleting}>{deleting ? 'Eliminando…' : 'Eliminar'}</button>
      </div>}
      {error && <p className={styles.feedback} role="alert">{error}</p>}
    </article>
  );
}

export default function PostList({ scope, artistId, canPublish = false, createRequest = false, onCreateRequestConsumed }) {
  const { user, isAuthenticated } = useAuth();
  const location = useLocation();
  const [posts, setPosts] = useState([]);
  const [next, setNext] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [editor, setEditor] = useState(null);
  const feedRef = useRef(null);

  useEffect(() => {
    if (!canPublish || !createRequest || loading) return;
    setEditor(current => current || {});
    feedRef.current?.scrollIntoView({ block: 'start' });
    onCreateRequestConsumed();
  }, [canPublish, createRequest, loading, onCreateRequestConsumed]);

  useEffect(() => {
    if (scope === 'following' && !isAuthenticated) return;
    const controller = new AbortController();
    setLoading(true);
    setError('');
    fetchPosts(scope, artistId, null, controller.signal)
      .then(data => {
        if (controller.signal.aborted) return;
        setPosts(data.posts);
        setNext(data.next);
      })
      .catch(requestError => {
        if (!controller.signal.aborted) setError(errorMessage(requestError, 'No se pudieron cargar las publicaciones.'));
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [scope, artistId, isAuthenticated, retry]);

  async function loadMore() {
    setLoadingMore(true);
    setError('');
    try {
      const data = await fetchPosts(scope, artistId, next);
      setPosts(current => [...current, ...data.posts.filter(post => !current.some(item => item._id === post._id))]);
      setNext(data.next);
    } catch (requestError) {
      setError(errorMessage(requestError, 'No se pudieron cargar más publicaciones.'));
    } finally {
      setLoadingMore(false);
    }
  }

  if (scope === 'following' && !isAuthenticated) return (
    <p>Iniciá sesión para ver publicaciones de artistas que seguís. <Link to="/login" state={{ from: location }}>Iniciar sesión</Link></p>
  );

  function onSave(saved) {
    setPosts(current => editor._id
      ? current.map(post => post._id === saved._id ? saved : post)
      : [saved, ...current]);
    setEditor(null);
  }

  async function onDelete(id) {
    await deletePost(id);
    setPosts(current => current.filter(post => post._id !== id));
  }

  function onReaction(id, reaction) {
    setPosts(current => current.map(post => post._id === id ? { ...post, ...reaction } : post));
  }

  return (
    <div className={styles.feed} ref={feedRef}>
      {editor && !editor._id && <PostEditor onSave={onSave} onCancel={() => setEditor(null)} />}
      {loading && <p role="status">Cargando publicaciones…</p>}
      {error && <p className={styles.feedback} role="alert">{error} <button className={styles.button} type="button" onClick={posts.length ? loadMore : () => setRetry(value => value + 1)}>Reintentar</button></p>}
      {!loading && !error && !posts.length && !editor && (
        <p>{scope === 'following' ? <>Todavía no hay publicaciones de artistas que seguís. <Link to="/artists?tab=directory">Descubrí artistas</Link>.</> : 'Todavía no hay publicaciones.'}</p>
      )}
      {!loading && posts.map(post => editor?._id === post._id
        ? <PostEditor key={post._id} post={post} onSave={onSave} onCancel={() => setEditor(null)} />
        : <PostCard key={post._id} post={post} canManage={canPublish && !editor && post.author._id === (user?._id || user?.id)} onEdit={setEditor} onDelete={onDelete} onReaction={onReaction} />)}
      {!loading && !error && next && <button className={styles.button} onClick={loadMore} type="button" disabled={loadingMore}>{loadingMore ? 'Cargando…' : 'Ver más publicaciones'}</button>}
    </div>
  );
}
