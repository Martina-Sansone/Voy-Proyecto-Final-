const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const { OAuth2Client } = require('google-auth-library');
const User = require('../../models/User');
const { missingId, password } = require('../fixture.cjs');

module.exports = qa => describe('Cuentas, sesión y perfil', () => {
  for (const role of ['client', 'producer', 'artist']) {
    it('registra, inicia sesión y consulta el perfil de ' + role, async () => {
      const payload = { nombre: 'Álta QA', email: 'Alta@EXAMPLE.INVALID', password, role };
      const { body: created } = await qa.call('post', '/auth/register').send(payload).expect(201);
      assert.equal(created.role, role);
      assert.equal(created.username, 'altaqa');
      assert.equal(created.email, payload.email.toLowerCase());
      assert.equal(created.password, undefined);

      const { body: logged } = await qa.call('post', '/auth/login')
        .send({ email: created.email, password }).expect(200);
      assert.equal(logged._id, created._id);
      const { body: profile } = await qa.call('get', '/users/me').auth(logged.token, { type: 'bearer' }).expect(200);
      assert.equal(profile._id, created._id);
      assert.equal(profile.password, undefined);
      if (role === 'artist') {
        assert.equal(created.onboardingCompleted, false);
        assert.equal(logged.onboardingCompleted, false);
        assert.equal(profile.onboardingCompleted, false);
      }
    });
  }

  it('impide correo y alias duplicados y reserva admin para cuentas preexistentes', async () => {
    const payload = { nombre: 'Alta QA', email: 'alta@example.invalid', password };
    await qa.call('post', '/auth/register').send({ nombre: payload.nombre }).expect(400);
    await qa.call('post', '/auth/register').send({ ...payload, email: ' FAN@example.invalid ' }).expect(400);
    await qa.call('post', '/auth/register').send({ ...payload, username: ' FAN ' }).expect(400);
    const { body } = await qa.call('post', '/auth/register').send({ ...payload, role: 'admin' }).expect(201);
    assert.equal(body.role, 'client');
  });

  it('rechaza login incompleto, credenciales incorrectas y cuenta suspendida', async () => {
    await qa.call('post', '/auth/login').send({}).expect(400);
    for (const [email, secret, status] of [
      [qa.users.fan.email, 'Incorrecta', 401],
      ['inexistente@example.invalid', password, 401],
      [qa.users.suspended.email, password, 403]
    ]) await qa.call('post', '/auth/login').send({ email, password: secret }).expect(status);
  });

  it('rechaza sesiones ausentes, inválidas, vencidas o de una cuenta inexistente', async () => {
    await qa.call('get', '/users/me').expect(401);
    for (const token of [
      'token-invalido',
      jwt.sign({ id: qa.users.fan._id }, process.env.JWT_SECRET, { expiresIn: -1 }),
      jwt.sign({ id: missingId }, process.env.JWT_SECRET)
    ]) await qa.call('get', '/users/me').auth(token, { type: 'bearer' }).expect(401);
  });

  it('edita preferencias, enlaces, alias e imágenes y aplica visibilidad pública', async () => {
    const { body } = await qa.call('put', '/users/me', 'fan').send({
      nombre: 'Fan Actualizado', username: ' Nuevo_Fan ', bio: '  Voy a recitales  ',
      generosMusicales: ['Rock', ' Rock ', 'Punk'], vibeEnShows: ['Pogo'],
      redesSociales: { instagram: '@fanqa' }, avatar: '/avatar.png', bannerImagen: '/banner.png'
    }).expect(200);
    assert.equal(body.username, 'nuevo_fan');
    assert.equal(body.bio, 'Voy a recitales');
    assert.deepEqual(body.generosMusicales, ['Rock', 'Punk']);
    const { body: publicProfile } = await qa.call('get', '/users/NUEVO_FAN').expect(200);
    assert.equal(publicProfile.redesSociales.instagram, '@fanqa');
    assert.equal(publicProfile.bannerImagen, '/banner.png');
    assert.equal(publicProfile.avatar, '/avatar.png');
    assert.equal(publicProfile.email, undefined);
    await qa.call('get', '/users/id/' + body._id).expect(200);
    await qa.call('put', '/users/me', 'fan').send({ perfilPublico: false }).expect(200);
    await qa.call('get', '/users/nuevo_fan').expect(403);
    await qa.call('get', '/users/me', 'fan').expect(200);
    await qa.call('get', '/users/id/' + missingId).expect(404);
  });

  it('valida alias, biografía, géneros, enlaces y evita modificar campos reservados', async () => {
    await qa.call('get', '/users/check-username/nuevo', 'fan').expect(200, { disponible: true });
    await qa.call('get', '/users/check-username/ARTIST', 'fan').expect(200, { disponible: false });
    await qa.call('get', '/users/check-username/no-valido', 'fan').expect(400);
    for (const invalid of [
      { username: 'otro !' }, { username: 'artist' }, { username: '' }, { bio: 'a'.repeat(281) },
      { generosMusicales: [42] }, { redesSociales: { youtube: 'https://example.invalid/channel/a' } }
    ]) await qa.call('put', '/users/me', 'fan').send(invalid).expect(400);
    await qa.call('put', '/users/me', 'fan').send({ role: 'admin' }).expect(400);
    await qa.call('put', '/users/me', 'fan').send({ role: 'producer', onboardingCompleted: true }).expect(403);
    await qa.call('put', '/users/me', 'fan').send({ nombreArtistico: 'Alias' }).expect(403);
    const { body } = await qa.call('put', '/users/me', 'fan')
      .send({ bio: 'Válida', email: 'otra@example.invalid', isSuspended: true, password: 'otra-clave' }).expect(200);
    assert.equal(body.email, qa.users.fan.email);
    assert.notEqual(body.isSuspended, true);
    assert.equal(body.password, undefined);
  });

  it('guarda nombre artístico y normaliza el perfil de Spotify', async () => {
    const spotify = 'https://open.spotify.com/artist/0123456789abcdefghijAB';
    await qa.call('put', '/users/me', 'artist')
      .send({ redesSociales: { spotify: spotify.replace('/artist/', '/track/') } }).expect(400);
    const { body } = await qa.call('put', '/users/me', 'artist').send({
      nombreArtistico: 'Banda Renombrada',
      redesSociales: { spotify: spotify.replace('/artist/', '/intl-es/artist/') + '?si=qa' }
    }).expect(200);
    assert.equal(body.nombreArtistico, 'Banda Renombrada');
    assert.equal(body.redesSociales.spotify, spotify);
  });

  it('limita a tres géneros a un fan y permite reducir selecciones anteriores', async () => {
    const genres = ['Rock', 'Punk', 'Jazz', 'Grunge'];
    const update = role => qa.call('put', '/users/me', role);
    await update('fan').send({ generosMusicales: genres }).expect(400);
    await update('fan').send({ generosMusicales: genres.slice(0, 3) }).expect(200);
    await update('artist').send({ generosMusicales: genres }).expect(200);
    await User.updateOne({ _id: qa.users.fan._id }, { generosMusicales: [...genres, 'Metal'] });
    const { body } = await update('fan').send({ generosMusicales: genres }).expect(200);
    assert.deepEqual(body.generosMusicales, genres);
    await update('fan').send({ generosMusicales: [...genres, 'Hardcore'] }).expect(400);
  });

  it('maneja Google deshabilitado, cuenta nueva, reingreso, rechazo y onboarding con SDK simulado', async () => {
    await qa.call('post', '/auth/google').send({ credential: 'fixture' }).expect(503);
    const original = OAuth2Client.prototype.verifyIdToken;
    process.env.GOOGLE_CLIENT_ID = 'cliente-qa';
    let payload = { sub: 'google-qa', email: 'google@example.invalid', email_verified: false, name: 'Google QA' };
    OAuth2Client.prototype.verifyIdToken = async options => {
      assert.equal(options.audience, 'cliente-qa');
      if (options.idToken === 'rechazada') throw new Error('Credencial rechazada');
      return { getPayload: () => payload };
    };
    const google = credential => qa.call('post', '/auth/google').send({ credential });
    try {
      await google('').expect(400);
      await google('rechazada').expect(401);
      await google('fixture').expect(401);
      payload = { ...payload, email_verified: true, email: qa.users.fan.email };
      await google('fixture').expect(409);
      payload = { ...payload, email: 'google@example.invalid' };
      const { body: user } = await google('fixture').expect(200);
      assert.equal(user.role, 'client');
      assert.equal(user.onboardingCompleted, false);
      const update = () => qa.call('put', '/users/me').auth(user.token, { type: 'bearer' });
      const { body: updated } = await update().send({ role: 'artist', onboardingCompleted: false }).expect(200);
      assert.equal(updated.role, 'artist');
      assert.equal(updated.onboardingCompleted, false);
      const { body: incomplete } = await google('fixture').expect(200);
      assert.equal(incomplete.role, 'artist');
      assert.equal(incomplete.onboardingCompleted, false);
      await update().send({ role: 'producer', onboardingCompleted: true }).expect(403);
      await update().send({ onboardingCompleted: true, nombreArtistico: ' ' }).expect(400);
      await update().send({ onboardingCompleted: true, nombreArtistico: 'Proyecto Google QA' }).expect(200);
      const { body: logged } = await google('fixture').expect(200);
      assert.equal(logged._id, user._id);
      assert.equal(logged.onboardingCompleted, true);
    } finally {
      OAuth2Client.prototype.verifyIdToken = original;
      process.env.GOOGLE_CLIENT_ID = '';
    }
  });
});
