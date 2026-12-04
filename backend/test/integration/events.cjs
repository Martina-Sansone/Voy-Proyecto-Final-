const assert = require('node:assert/strict');
const { day, eventData, missingId, png } = require('../fixture.cjs');

module.exports = qa => describe('Catálogo, eventos, permisos y comentarios', () => {
  it('responde a salud, rutas inexistentes, filtros y límite', async () => {
    await qa.call('get', '/health').expect(200, { status: 'ok' });
    await qa.call('get', '/inexistente').expect(404);
    const { body } = await qa.call('get', '/events').expect(200);
    assert.deepEqual(body.map(event => event.nombre).sort(), ['Festival QA', 'Show Agotado QA', 'Show Gratis QA']);
    for (const [query, total] of [
      ['genero=pUnK', 1], ['lugar=sala%20sur', 1], ['artist=banda', 3],
      ['maxPrice=0', 1],
      ['genero=rock,punk&lugar=norte', 2], ['limit=1', 1], ['lugar=inexistente', 0]
    ]) {
      const { body: result } = await qa.call('get', '/events?' + query).expect(200);
      assert.equal(result.length, total, query);
    }
  });

  it('REG-11: el filtro de fecha devuelve exclusivamente el día solicitado', async () => {
    for (const [date, expected] of [[day(9), ['Show Gratis QA']], [day(-7), []]]) {
      const { body } = await qa.call('get', '/events').query({ fecha: date }).expect(200);
      assert.deepEqual(body.map(event => event.nombre), expected);
    }
  });

  it('rechaza publicar o reprogramar en el pasado y conserva la edición de eventos históricos', async () => {
    const earlier = new Date(Date.now() - 60_000).toLocaleString('sv-SE', { timeZone: 'America/Argentina/Buenos_Aires' });
    const [fecha, hora] = earlier.split(' ');
    const { body: rejected } = await qa.call('post', '/events', 'producer')
      .send(eventData({ fecha, hora: hora.slice(0, 5) })).expect(400);
    assert.match(rejected.mensaje, /pasado/);
    await qa.call('put', '/events/' + qa.events.paid._id, 'producer').send({ fecha: day(-1) }).expect(400);
    const { body: edited } = await qa.call('put', '/events/' + qa.events.past._id, 'producer')
      .send({ nombre: 'Show histórico renombrado', fecha: day(-7), hora: '22:00' }).expect(200);
    assert.equal(edited.nombre, 'Show histórico renombrado');
  });

  it('distingue detalle inválido, ausente, pasado, pausado y agotado', async () => {
    await qa.call('get', '/events/invalido').expect(400);
    await qa.call('get', '/events/' + missingId).expect(404);
    for (const [key, state, closed] of [
      ['paid', 'DISPONIBLE', false], ['past', 'DISPONIBLE', true],
      ['paused', 'PAUSADO', true], ['soldOut', 'AGOTADO', false]
    ]) {
      const { body } = await qa.call('get', '/events/' + qa.events[key]._id).expect(200);
      assert.equal(body.estado, state);
      assert.equal(body.ventasCerradas, closed);
      assert.equal(body.artistas[0].usuario._id, String(qa.users.artist._id));
    }
  });

  it('controla el acceso de visitante, fan, artista, productor, suspendido y admin legado', async () => {
    for (const [role, status] of [[null, 401], ['fan', 403], ['artist', 403], ['suspended', 403], ['admin', 200]]) {
      await qa.call('get', '/events/producer/my-events', role).expect(status);
    }
    const { body: own } = await qa.call('get', '/events/producer/my-events', 'producer').expect(200);
    assert.equal(own.length, 5);
    await qa.call('get', '/events/producer/my-events', 'rival').expect(200, []);
    const route = '/events/' + qa.events.paid._id;
    for (const role of ['rival', 'admin']) {
      await qa.call('put', route, role).send({ nombre: 'Edición ajena' }).expect(403);
      await qa.call('patch', route + '/pause', role).expect(403);
      await qa.call('patch', route + '/cancel', role).expect(403);
      await qa.call('delete', route, role).expect(403);
    }
    const { body: adminEvent } = await qa.call('post', '/events', 'admin').send(eventData()).expect(201);
    assert.equal(adminEvent.creador, String(qa.users.admin._id));
    await qa.call('delete', '/events/' + adminEvent._id, 'admin').expect(200);
  });

  it('crea, edita, pausa, reactiva, cancela y elimina un evento propio', async () => {
    const { body: created } = await qa.call('post', '/events', 'producer').send(eventData({ nombre: 'Nuevo show' })).expect(201);
    const route = '/events/' + created._id;
    assert.equal(created.creador, String(qa.users.producer._id));
    const { body: edited } = await qa.call('put', route, 'producer').send({ precio: 800, stock: 1 }).expect(200);
    assert.equal(edited.precio, 800);
    assert.equal(edited.estado, 'ÚLTIMAS ENTRADAS');
    await qa.call('patch', route + '/pause', 'producer').expect(200);
    const { body: paused } = await qa.call('get', route).expect(200);
    assert.equal(paused.estado, 'PAUSADO');
    await qa.call('put', route, 'producer').send({ estadoPublicacion: 'ACTIVO' }).expect(200);
    await qa.call('patch', route + '/cancel', 'producer').expect(200);
    const { body: cancelled } = await qa.call('get', route).expect(200);
    assert.equal(cancelled.estado, 'CANCELADO');
    assert.equal(cancelled.ventasCerradas, true);
    await qa.call('delete', route, 'producer').expect(200);
    await qa.call('get', route).expect(404);
  });

  it('valida obligatorios, lineup y portadas con y sin archivo', async () => {
    for (const data of [
      {}, eventData({ artistas: {} }),
      eventData({ artistas: [{ nombre: 'Fan', usuario: String(qa.users.fan._id) }] }),
      eventData({ imagen: 'data:image/svg+xml;base64,AAAA' })
    ]) await qa.call('post', '/events', 'producer').send(data).expect(400);
    const create = qa.call('post', '/events', 'producer');
    for (const [key, value] of Object.entries(eventData())) {
      create.field(key, typeof value === 'object' ? JSON.stringify(value) : String(value));
    }
    const { body } = await create.attach('imagen', png, { filename: 'flyer.png', contentType: 'image/png' }).expect(201);
    assert.match(body.imagen, /^data:image\/png;base64,/);
    assert.deepEqual(body.location.coordinates, [-65.2, -26.8]);
  });

  it('publica y borra comentarios propios o moderados y rechaza comentarios vacíos y borrado ajeno', async () => {
    const route = '/events/' + qa.events.paid._id + '/comments';
    await qa.call('post', route).send({ texto: 'Hola' }).expect(401);
    await qa.call('post', route, 'fan').send({ texto: '   ' }).expect(400);
    await qa.call('post', '/events/' + missingId + '/comments', 'fan').send({ texto: 'Hola' }).expect(404);
    const { body } = await qa.call('post', route, 'fan').send({ texto: '  Vamos al show  ' }).expect(201);
    assert.equal(body[0].texto, 'Vamos al show');
    assert.equal(body[0].usuario.username, 'fan');
    const comment = route + '/' + body[0]._id;
    await qa.call('delete', comment, 'other').expect(403);
    await qa.call('delete', comment, 'fan').expect(200);
    await qa.call('delete', comment, 'fan').expect(404);
    const { body: second } = await qa.call('post', route, 'artist').send({ texto: 'Nos vemos' }).expect(201);
    await qa.call('delete', route + '/' + second[0]._id, 'producer').expect(200);
    const { body: event } = await qa.call('get', '/events/' + qa.events.paid._id).expect(200);
    assert.deepEqual(event.comentarios, []);
  });
});
