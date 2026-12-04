const assert = require('node:assert/strict');
const sharp = require('sharp');
const User = require('../../models/User');
const { Post } = require('../../models/Post');
const { missingId, png } = require('../fixture.cjs');

module.exports = qa => describe('Artistas, agenda, seguimiento y publicaciones', () => {
  it('filtra directorio, ordena por seguidores y pagina sin repetir artistas', async () => {
    await User.collection.insertMany(Array.from({ length: 18 }, (_, index) => ({
      role: 'artist', nombre: 'Banda Extra ' + String(index).padStart(2, '0'),
      email: 'extra' + index + '@example.invalid', generosMusicales: ['Jazz']
    })));
    await qa.call('post', '/users/' + qa.users.artist._id + '/follow', 'fan').expect(200);
    const { body } = await qa.call('get', '/users/artists?sort=popular', 'fan').expect(200);
    assert.equal(body.artists.length, 18);
    assert.equal(body.nextPage, 2);
    assert.equal(body.artists[0]._id, String(qa.users.artist._id));
    assert.equal(body.artists[0].isFollowing, true);
    assert.deepEqual(body.genres, ['Jazz', 'Rock']);
    const { body: next } = await qa.call('get', '/users/artists?sort=popular&page=2', 'fan').expect(200);
    assert.equal(next.nextPage, null);
    assert.equal(new Set([...body.artists, ...next.artists].map(item => item._id)).size, 20);
    const { body: filtered } = await qa.call('get', '/users/artists?q=banda%20qa&genre=rock').expect(200);
    assert.deepEqual(filtered.artists.map(item => item.displayName), ['Banda QA']);
    const { body: empty } = await qa.call('get', '/users/artists?q=%2A').expect(200);
    assert.deepEqual(empty.artists, []);
    const { body: lineup } = await qa.call('get', '/users/artists/list').expect(200);
    assert.ok(lineup.some(item => item._id === String(qa.users.artist._id)));
    assert.ok(!lineup.some(item => item._id === String(qa.users.suspended._id)));
  });

  it('sirve una miniatura WebP y protege avatares privados o inexistentes', async () => {
    const image = await sharp({ create: { width: 8, height: 10, channels: 3, background: 'red' } }).png().toBuffer();
    const avatar = 'data:image/png;base64,' + image.toString('base64');
    const route = '/users/artists/' + qa.users.artist._id + '/avatar';
    await qa.call('get', route).expect(404);
    await qa.call('put', '/users/me', 'artist').send({ avatar }).expect(200);
    const { body } = await qa.call('get', '/users/artists?q=banda%20qa').expect(200);
    assert.match(body.artists[0].avatarUrl, new RegExp('^/api' + route));
    const response = await qa.call('get', route).expect('Content-Type', /image\/webp/).expect(200);
    const { width, height } = await sharp(response.body).metadata();
    assert.deepEqual([width, height], [128, 128]);
    await qa.call('put', '/users/me', 'artist').send({ perfilPublico: false }).expect(200);
    await qa.call('get', route).expect(404);
  });

  it('clasifica próximos shows e historial y limita la agenda privada a su titular', async () => {
    await qa.call('patch', '/events/' + qa.events.free._id + '/cancel', 'producer').expect(200);
    const route = '/users/artists/' + qa.users.artist._id + '/events';
    const { body } = await qa.call('get', route).expect(200);
    assert.deepEqual(body.upcoming.map(item => item.nombre).sort(), ['Festival QA', 'Show Agotado QA']);
    assert.deepEqual(body.other.map(item => item.nombre), ['Show Gratis QA', 'Show Pasado QA']);
    const privateRoute = '/users/artists/' + qa.users.private._id + '/events';
    await qa.call('get', privateRoute, 'fan').expect(404);
    await qa.call('get', privateRoute, 'private').expect(200, { upcoming: [], other: [] });
    await qa.call('get', '/users/artists/' + qa.users.fan._id + '/events').expect(404);
  });

  it('sigue y deja de seguir sin duplicar, y actualiza las listas sociales y el feed', async () => {
    const route = '/users/' + qa.users.artist._id + '/follow';
    await qa.call('post', route).expect(401);
    await qa.call('post', '/users/' + qa.users.fan._id + '/follow', 'fan').expect(400);
    await qa.call('post', '/users/' + missingId + '/follow', 'fan').expect(404);
    await qa.call('post', route, 'suspended').expect(403);
    await qa.call('get', '/posts/following').expect(401);
    await qa.call('post', '/posts', 'artist').send({ text: 'Anuncio' }).expect(201);
    await qa.call('get', '/posts/following', 'fan').expect(200, { posts: [], next: null });
    for (let attempt = 0; attempt < 2; attempt++) {
      await qa.call('post', route, 'fan').expect(200, { isFollowing: true, followersCount: 1 });
    }
    const { body: artist } = await qa.call('get', '/users/artist').expect(200);
    const { body: fan } = await qa.call('get', '/users/fan').expect(200);
    assert.deepEqual(artist.seguidores.map(user => user.username), ['fan']);
    assert.deepEqual(fan.siguiendo.map(user => user.username), ['artist']);
    const { body: feed } = await qa.call('get', '/posts/following', 'fan').expect(200);
    assert.equal(feed.posts[0].text, 'Anuncio');
    await qa.call('delete', route, 'fan').expect(200, { isFollowing: false, followersCount: 0 });
    await qa.call('get', '/posts/following', 'fan').expect(200, { posts: [], next: null });
  });

  it('agrega y quita eventos de favoritos y conserva el resultado al consultar el perfil', async () => {
    const id = String(qa.events.paid._id);
    const route = '/users/favorites/' + id;
    await qa.call('put', route).expect(401);
    await qa.call('get', '/users/me/favorites').expect(401);
    await qa.call('put', '/users/favorites/no-es-un-id', 'fan').expect(400);
    await qa.call('put', route, 'fan').expect(200, { favoritos: [id] });
    const { body } = await qa.call('get', '/users/me', 'fan').expect(200);
    assert.deepEqual(body.favoritos, [id]);
    const { body: saved } = await qa.call('get', '/users/me/favorites', 'fan').expect(200);
    assert.deepEqual(saved.map(event => event._id), [id]);
    await qa.call('get', '/users/me/favorites', 'rival').expect(200, []);
    await qa.call('put', route, 'fan').expect(200, { favoritos: [] });
  });

  it('conserva ambos favoritos cuando se guardan eventos distintos en paralelo', async () => {
    const ids = [qa.events.paid._id, qa.events.past._id].map(String);
    await Promise.all(ids.map(id => qa.call('put', '/users/favorites/' + id, 'fan').expect(200)));
    const { body } = await qa.call('get', '/users/me/favorites', 'fan').expect(200);
    assert.deepEqual(body.map(event => event._id).sort(), ids.sort());
  });

  it('publica, edita y elimina como autor y aplica restricciones por rol y propiedad', async () => {
    for (const [role, status] of [[null, 401], ['fan', 403], ['producer', 403], ['admin', 403], ['suspended', 403]]) {
      await qa.call('post', '/posts', role).send({ text: 'Anuncio' }).expect(status);
    }
    for (const text of ['  ', 123, 'a'.repeat(1001)]) {
      await qa.call('post', '/posts', 'artist').send({ text }).expect(400);
    }
    const { body: post } = await qa.call('post', '/posts', 'artist').send({ text: '  Primera fecha  ' }).expect(201);
    assert.equal(post.text, 'Primera fecha');
    const route = '/posts/' + post._id;
    await qa.call('put', route, 'guest').send({ text: 'Cambio ajeno' }).expect(403);
    await qa.call('delete', route, 'guest').expect(403);
    await qa.call('put', route, 'artist').send({ text: 'Fecha editada' }).expect(200);
    const feed = '/posts/artist/' + qa.users.artist._id;
    const { body } = await qa.call('get', feed).expect(200);
    assert.equal(body.posts[0].text, 'Fecha editada');
    await qa.call('delete', route, 'artist').expect(204);
    await qa.call('delete', route, 'artist').expect(404);
    await qa.call('get', feed).expect(200, { posts: [], next: null });
  });

  it('adjunta, conserva y quita imágenes y valida cantidad, peso y formato', async () => {
    const publish = () => qa.call('post', '/posts', 'artist');
    const image = { filename: 'imagen.png', contentType: 'image/png' };
    const { body } = await publish().attach('images', png, image).attach('images', png, image).expect(201);
    assert.equal(body.images.length, 2);
    assert.match(body.images[0].url, /^data:image\/png/);
    const edit = () => qa.call('put', '/posts/' + body._id, 'artist');
    await edit().field('keepImages', missingId).expect(400);
    const { body: updated } = await edit().field('keepImages', body.images[0]._id).expect(200);
    assert.deepEqual(updated.images.map(item => item._id), [body.images[0]._id]);
    await edit().field('keepImages', '').expect(400);
    await publish().attach('images', Buffer.from('texto'), image).expect(400);
    await publish().attach('images', Buffer.alloc(3 * 1024 * 1024 + 2), image).expect(400);
    const overflow = publish();
    for (let index = 0; index < 4; index++) overflow.attach('images', png, image);
    await overflow.expect(400);
  });

  it('pagina el feed con cursor estable y excluye autores privados o suspendidos', async () => {
    const posts = Array.from({ length: 13 }, (_, index) => ({ author: qa.users.artist._id, text: 'Post ' + index }));
    await Post.insertMany([...posts, { author: qa.users.private._id, text: 'Privado' },
      { author: qa.users.suspended._id, text: 'Suspendido' }]);
    const { body: first } = await qa.call('get', '/posts').expect(200);
    assert.equal(first.posts.length, 12);
    const { body: next } = await qa.call('get', '/posts').query({ before: first.next }).expect(200);
    assert.equal(next.next, null);
    assert.deepEqual([...first.posts, ...next.posts].map(post => post.text).sort(), posts.map(post => post.text).sort());
    await qa.call('get', '/posts?before=invalido').expect(400);
    const privateRoute = '/posts/artist/' + qa.users.private._id;
    await qa.call('get', privateRoute).expect(404);
    const { body: own } = await qa.call('get', privateRoute, 'private').expect(200);
    assert.equal(own.posts[0].text, 'Privado');
  });

  it('reemplaza y quita reacciones individuales sin alterar las de otros usuarios', async () => {
    const { body: post } = await qa.call('post', '/posts', 'artist').send({ text: 'Anuncio' }).expect(201);
    const route = '/posts/' + post._id + '/reaction';
    await qa.call('put', route).send({ emoji: '❤️' }).expect(401);
    await qa.call('put', route, 'suspended').send({ emoji: '❤️' }).expect(403);
    for (const emoji of ['texto', '1́', '🎤🔥']) {
      await qa.call('put', route, 'fan').send({ emoji }).expect(400);
    }
    await qa.call('put', route, 'fan').send({ emoji: '🎤' }).expect(200, { reactionCounts: { '🎤': 1 }, myReaction: '🎤' });
    await qa.call('put', route, 'producer').send({ emoji: '❤️' }).expect(200);
    await qa.call('put', route, 'fan').send({ emoji: '🔥' })
      .expect(200, { reactionCounts: { '❤️': 1, '🔥': 1 }, myReaction: '🔥' });
    await qa.call('delete', route, 'fan').expect(200, { reactionCounts: { '❤️': 1 }, myReaction: null });
    await qa.call('put', '/users/me', 'artist').send({ perfilPublico: false }).expect(200);
    await qa.call('delete', route, 'fan').expect(404);
  });

  it('publica encuestas, conserva un voto por cuenta y expone solo el resultado agregado', async () => {
    const publish = () => qa.call('post', '/posts', 'artist');
    const poll = { question: '¿Qué quieren escuchar?', options: ['Tema nuevo', 'Un acústico'] };
    await publish().field('poll', 'malformada').expect(400);
    await publish().send({ poll: { ...poll, options: ['Sí', ' sí '] } }).expect(400);
    await publish().send({ poll: { ...poll, options: ['Una sola'] } }).expect(400);
    const { body: post } = await publish().field('poll', JSON.stringify(poll)).expect(201);
    assert.deepEqual(post.poll, { ...poll, counts: [0, 0], myVote: null });
    const route = '/posts/' + post._id;
    const vote = (role, option) => qa.call('put', route + '/poll/vote', role).send({ option });
    await vote(null, 0).expect(401);
    await vote('artist', 0).expect(403);
    await vote('suspended', 0).expect(403);
    await vote('fan', '0').expect(400);
    await vote('fan', 2).expect(404);
    await Promise.all([
      vote('fan', 0).expect(200),
      vote('fan', 0).expect(200),
      vote('other', 1).expect(200)
    ]);
    const { body: voted } = await vote('fan', 1).expect(200);
    assert.deepEqual(voted.poll, { ...poll, counts: [0, 2], myVote: 1 });
    await qa.call('put', route, 'artist').send({ poll: { ...poll, question: 'Otra pregunta' } }).expect(400);
    await qa.call('put', route, 'artist').send({ text: 'Gracias por participar' }).expect(200);
    const { body: publicFeed } = await qa.call('get', '/posts').expect(200);
    assert.deepEqual(publicFeed.posts[0].poll, { ...poll, counts: [0, 2], myVote: null });
    const { body: fanFeed } = await qa.call('get', '/posts', 'fan').expect(200);
    assert.deepEqual(fanFeed.posts[0].poll, { ...poll, counts: [0, 2], myVote: 1 });
    await qa.call('put', '/users/me', 'artist').send({ perfilPublico: false }).expect(200);
    await vote('other', 0).expect(404);
    await qa.call('delete', route, 'artist').expect(204);
    const { body: plainPost } = await publish().send({ text: 'Anuncio' }).expect(201);
    const { body: edited } = await qa.call('put', '/posts/' + plainPost._id, 'artist')
      .field('poll', JSON.stringify(poll)).expect(200);
    assert.deepEqual(edited.poll, { ...poll, counts: [0, 0], myVote: null });
  });
});
