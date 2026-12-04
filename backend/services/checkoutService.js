const { isObjectIdOrHexString } = require('mongoose');

function validateCheckout(eventId, quantity, buyer) {
  const cantidad = Number(quantity);
  if (!isObjectIdOrHexString(eventId) || !['number', 'string'].includes(typeof quantity) ||
      !Number.isSafeInteger(cantidad) || cantidad < 1 || cantidad > 10) {
    throw Object.assign(new Error('Seleccioná un evento y entre 1 y 10 entradas.'), { status: 400 });
  }

  const dni = typeof buyer?.dni === 'string' ? buyer.dni.trim().replaceAll('.', '') : '';
  if (!/^\d{7,8}$/.test(dni)) {
    throw Object.assign(new Error('Ingresá un DNI de 7 u 8 dígitos.'), { status: 400 });
  }

  const nombre = typeof buyer.nombre === 'string' ? buyer.nombre.trim() : '';
  const apellido = typeof buyer.apellido === 'string' ? buyer.apellido.trim() : '';
  const email = typeof buyer.email === 'string' ? buyer.email.trim() : '';
  if (!nombre || !apellido || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw Object.assign(new Error('Completá el nombre, apellido y correo del comprador.'), { status: 400 });
  }
  return { cantidad, datosComprador: { nombre, apellido, email, dni } };
}

function calculateOrderAmounts(price, quantity) {
  const subtotal = Math.round(price * quantity * 100) / 100;
  const cargoServicio = Math.round(subtotal * 0.10);
  return { subtotal, cargoServicio, total: subtotal + cargoServicio };
}

function validateCheckoutAttempt(id) {
  if (id === undefined) return undefined;
  if (typeof id !== 'string' || !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(id)) {
    throw Object.assign(new Error('El identificador del checkout no es válido. Volvé al evento e intentá de nuevo.'), { status: 400 });
  }
  return id.toLowerCase();
}

module.exports = { validateCheckout, calculateOrderAmounts, validateCheckoutAttempt };
