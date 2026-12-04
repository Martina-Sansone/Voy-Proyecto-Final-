import { artistAvatarSource } from '../../services/api';
import { useEffect, useRef, useState } from 'react';
import { ChartNoAxesColumn, Megaphone, Plus, Radio } from 'lucide-react';
import EmojiPicker from 'emoji-picker-react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { EmptyPanel, ImageUpload, PreviewPanel } from '../../design-system';
import { fetchPosts, savePost, deletePost, changeReaction } from '../../services/postService';
import PostPoll from './PostPoll';
import styles from './Artists.module.css';

const REACTION_LABELS = new Map([
  ['❤️', 'Corazón'], ['🔥', 'Fuego'], ['😍', 'Encantado'],
  ['🎸', 'Guitarra'], ['😭', 'Llanto'], ['💀', 'Calavera']
]);
const acceptedTypes = ['image/jpeg', 'image/png', 'image/webp'];
const dateFormatter = new Intl.DateTimeFormat('es-AR', { dateStyle: 'medium', timeStyle: 'short' });
const errorMessage = (error, fallback) => error.response?.data?.mensaje || fallback;

function PostEditor({ post, onSave, onCancel }) {
  const { user } = useAuth();
  const [text, setText] = useState(post?.text || '');
  const [images, setImages] = useState(post?.images || []);
  const [files, setFiles] = useState([]);
  const [poll, setPoll] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const objectUrls = useRef(new Set());

  useEffect(() => {
    const urls = objectUrls.current;
    return () => urls.forEach(url => URL.revokeObjectURL(url));
  }, []);

  function selectFiles(selected) {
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
    const cleanPoll = poll && { question: poll.question.trim(), options: poll.options.map(option => option.trim()) };
    if (cleanPoll && (!cleanPoll.question || cleanPoll.options.some(option => !option) ||
        new Set(cleanPoll.options.map(option => option.toLocaleLowerCase('es-AR'))).size !== cleanPoll.options.length)) {
      setError('Ingresá una pregunta y completá todas las opciones con respuestas diferentes.');
      return;
    }
    if (!text.trim() && !images.length && !files.length && !cleanPoll && !post?.poll) {
      setError('Agregá texto, una imagen o una encuesta para publicar.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const saved = await savePost(post?._id, text, images.map(image => image._id), files.map(item => item.file), cleanPoll);
      onSave(saved);
    } catch (requestError) {
      setError(errorMessage(requestError, 'No se pudo guardar la publicación. Intentá de nuevo.'));
      setBusy(false);
    }
  }

  const draft = {
    author: post?.author || user || { nombre: 'Tu perfil' },
    text: text.trim(),
    images: [...images, ...files.map(({ url }) => ({ _id: url, url }))],
    createdAt: post?.createdAt,
    reactionCounts: post?.reactionCounts || {},
    poll: poll ? {
      question: poll.question.trim() || 'Tu pregunta',
      options: poll.options.map((option, index) => option.trim() || `Opción ${index + 1}`),
      counts: poll.options.map(() => 0)
    } : post?.poll
  };

  return (
    <div className={styles.postEditorLayout}>
      <form className={styles.card} onSubmit={submit}>
        <h2>{post ? 'Editar publicación' : 'Nueva publicación'}</h2>
        <label className={styles.field}>
          Texto <textarea autoFocus maxLength={1000} rows={4} value={text} onChange={event => setText(event.target.value)} disabled={busy} />
        </label>
        <ImageUpload label="Adjuntar imágenes" hint="JPG, PNG o WebP · hasta 3 imágenes de 3 MB cada una"
          multiple accept={acceptedTypes.join(',')} onSelect={selectFiles} disabled={busy} />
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
        {!post?.poll && !poll && (
          <div className={styles.actions}>
            <button className={`${styles.button} ${styles.pollAction}`} type="button" disabled={busy}
              onClick={() => { setPoll({ question: '', options: ['', ''] }); setError(''); }}>
              <ChartNoAxesColumn size={17} aria-hidden="true" /> Agregar encuesta
            </button>
          </div>
        )}
        {poll && (
          <fieldset className={styles.pollEditor} disabled={busy}>
            <legend>Encuesta</legend>
            <label className={styles.field}>
              Pregunta <input autoFocus value={poll.question} maxLength={180}
                onChange={event => setPoll({ ...poll, question: event.target.value })} />
            </label>
            {poll.options.map((option, index) => (
              <label key={index} className={styles.field}>
                Opción {index + 1}
                <input value={option} maxLength={80}
                  onChange={event => setPoll({ ...poll, options: poll.options.map((item, i) => i === index ? event.target.value : item) })} />
              </label>
            ))}
            <div className={styles.actions}>
              {poll.options.length < 4 && <button className={`${styles.button} ${styles.pollAction}`} type="button"
                onClick={() => setPoll({ ...poll, options: [...poll.options, ''] })}>
                <Plus size={16} aria-hidden="true" /> Agregar opción
              </button>}
              {poll.options.length > 2 && <button className={styles.button} type="button"
                onClick={() => setPoll({ ...poll, options: poll.options.slice(0, -1) })}>Quitar última opción</button>}
              <button className={styles.button} type="button"
                onClick={() => { setPoll(null); setError(''); }}>Quitar encuesta</button>
            </div>
          </fieldset>
        )}
        {post?.poll && <div className={styles.poll}>
          <p><strong>{post.poll.question}</strong></p>
          <p className={styles.pollFooter}>La pregunta y las opciones se conservan para quienes ya votaron.</p>
        </div>}
        {error && <p className={styles.feedback} role="alert">{error}</p>}
        <div className={styles.actions}>
          <button className={styles.primary} type="submit" disabled={busy}>{busy ? 'Guardando…' : post ? 'Guardar cambios' : 'Publicar'}</button>
          <button className={styles.button} type="button" onClick={onCancel} disabled={busy}>Cancelar</button>
        </div>
      </form>
      <PreviewPanel title="Así se va a ver en el feed" collapsible>
        <PostCard post={draft} preview />
      </PreviewPanel>
    </div>
  );
}

function PostCard({ post, canManage, onEdit, onDelete, onUpdate, preview = false }) {
  const { isAuthenticated } = useAuth();
  const location = useLocation();
  const { author } = post;
  const [reacting, setReacting] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [error, setError] = useState('');
  const [deleting, setDeleting] = useState(false);
  const displayName = author.nombreArtistico || author.nombre || 'Tu perfil';
  const reactionCounts = post.reactionCounts || {};
  const activeReactions = Object.keys(reactionCounts).filter(emoji => reactionCounts[emoji] > 0);
  const visibleReactions = preview || !isAuthenticated
    ? [...new Set([...REACTION_LABELS.keys(), ...activeReactions])]
    : activeReactions;
  const avatar = artistAvatarSource(author);
  const Container = preview ? 'div' : 'article';
  const identity = <>
    {avatar ? <img className={styles.avatar} src={avatar} alt="" /> : <span className={styles.avatar} aria-hidden="true">{displayName[0]}</span>}
    <strong>{displayName}</strong>
  </>;

  async function react(emoji) {
    if (reacting) return;
    const nextReaction = post.myReaction === emoji ? null : emoji;
    setReacting(true);
    setError('');
    try {
      onUpdate(post._id, await changeReaction(post._id, nextReaction));
    } catch (requestError) {
      setError(errorMessage(requestError, 'No se pudo guardar la reacción.'));
    } finally {
      setReacting(false);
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
    <Container className={`${styles.card} ${preview ? '' : styles.interactiveCard}`}>
      <header className={styles.postHeader}>
        {preview ? <div className={styles.identity}>{identity}</div>
          : <Link className={styles.identity} to={`/profile/id/${author._id}`}>{identity}</Link>}
        {post.createdAt && <time dateTime={post.createdAt}>{dateFormatter.format(new Date(post.createdAt))}</time>}
      </header>
      {post.text && <p className={styles.postText}>{post.text}</p>}
      {post.images.length > 0 && <div className={styles.images}>
        {post.images.map((image, index) => (
          <div key={image._id} className={styles.postMedia}>
            <img src={image.url} alt={`Imagen ${index + 1} de la publicación`} loading="lazy" />
          </div>
        ))}
      </div>}
      {post.poll && <PostPoll id={post._id} poll={post.poll} authorId={author._id} onUpdate={onUpdate} preview={preview} />}
      <div className={styles.reactions} aria-label="Reacciones">
        {visibleReactions.map(emoji => {
          const label = REACTION_LABELS.get(emoji) || emoji;
          const count = reactionCounts[emoji] || 0;
          if (preview) return <span className={styles.reactionCount} key={emoji} aria-label={`${label}, ${count} reacciones`}>{emoji} {count}</span>;
          if (!isAuthenticated) return (
            <Link key={emoji} className={styles.button} to="/register" state={{ from: location }}
              aria-label={`${label}, ${count} reacciones. Registrate para reaccionar`}>
              {emoji} {count}
            </Link>
          );
          return (
            <button key={emoji} className={styles.reactionButton} type="button" aria-label={`${label}, ${count} reacciones`} aria-pressed={post.myReaction === emoji} disabled={reacting} onClick={() => react(emoji)}>
              {emoji} {count}
            </button>
          );
        })}
        {!preview && isAuthenticated && <div className={styles.emojiPickerWrap}>
          <button className={styles.addReaction} type="button" aria-label="Agregar reacción" aria-expanded={pickerOpen} disabled={reacting} onClick={() => setPickerOpen(open => !open)}>＋</button>
          {pickerOpen && <div className={styles.emojiPicker}>
            <EmojiPicker colorScheme="dark" emojiStyle="native" width={320} height={380} previewConfig={{ showPreview: false }} onEmojiClick={({ emoji }) => { setPickerOpen(false); react(emoji); }} />
          </div>}
        </div>}
      </div>
      {reacting && <p className={styles.feedback} role="status">Guardando reacción…</p>}
      {canManage && <div className={styles.actions}>
        <button className={styles.button} type="button" onClick={() => onEdit(post)} disabled={deleting}>Editar</button>
        <button className={styles.button} type="button" onClick={remove} disabled={deleting}>{deleting ? 'Eliminando…' : 'Eliminar'}</button>
      </div>}
      {error && <p className={styles.feedback} role="alert">{error}</p>}
    </Container>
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
    <EmptyPanel icon={Radio} title="Seguí la movida"
      text="Iniciá sesión para ver publicaciones de los artistas que seguís."
      action={{ label: 'Iniciar sesión', to: '/login', state: { from: location } }} />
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

  function onUpdate(id, changes) {
    setPosts(current => current.map(post => post._id === id ? { ...post, ...changes } : post));
  }

  return (
    <div className={styles.feed} ref={feedRef}>
      {editor && !editor._id && <PostEditor onSave={onSave} onCancel={() => setEditor(null)} />}
      {loading && <p role="status">Cargando publicaciones…</p>}
      {error && <p className={styles.feedback} role="alert">{error} <button className={styles.button} type="button" onClick={posts.length ? loadMore : () => setRetry(value => value + 1)}>Reintentar</button></p>}
      {!loading && !error && !posts.length && !editor && (
        scope === 'artist' ? (
          <EmptyPanel icon={Megaphone} title={canPublish ? 'Todavía no publicaste nada' : 'Este artista todavía no publicó'}
            text={canPublish ? 'Soltá un adelanto, anunciá una fecha o tirá una encuesta. Que tu gente se entere por vos.'
              : !isAuthenticated && 'Sumate a la escena y seguí a tus artistas para encontrar sus novedades en tu feed.'}
            action={canPublish ? { label: 'Crear mi primera publicación', onClick: () => setEditor({}) }
              : !isAuthenticated && { label: 'Registrarme', to: '/register', state: { from: location } }} />
        ) : scope === 'following' ? (
          <EmptyPanel icon={Radio} title="Tu feed todavía está vacío"
            text="Seguí a los artistas que te mueven para ver acá sus adelantos, fechas y encuestas."
            action={{ label: 'Descubrí artistas', to: '/artists?tab=discover' }} />
        ) : <p>Todavía no hay publicaciones.</p>
      )}
      {!loading && posts.map(post => editor?._id === post._id
        ? <PostEditor key={post._id} post={post} onSave={onSave} onCancel={() => setEditor(null)} />
        : <PostCard key={post._id} post={post} canManage={canPublish && !editor && post.author._id === (user?._id || user?.id)} onEdit={setEditor} onDelete={onDelete} onUpdate={onUpdate} />)}
      {!loading && !error && next && <button className={styles.button} onClick={loadMore} type="button" disabled={loadingMore}>{loadingMore ? 'Cargando…' : 'Ver más publicaciones'}</button>}
    </div>
  );
}
