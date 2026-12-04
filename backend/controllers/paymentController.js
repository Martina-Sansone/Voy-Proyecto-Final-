/*
 * Integración con MercadoPago (Checkout y Webhooks)
 * Genera la preferencia de pago mediante el SDK oficial y procesa las
 * notificaciones Webhook entrantes actualizando el estado de la orden y
 * descontando el stock correspondiente de forma idempotente.
 */

const { MercadoPagoConfig, Preference, Payment } = require('mercadopago');
const mongoose = require('mongoose');
const Order = require('../models/Order');
const Event = require('../models/Event');
const { isUpcomingEvent } = require('../services/eventService');
const { validateCheckout, calculateOrderAmounts, validateCheckoutAttempt } = require('../services/checkoutService');

const accessToken = process.env.MP_ACCESS_TOKEN?.trim();
const client = accessToken ? new MercadoPagoConfig({ accessToken }) : null;
const sandboxOrigins = new Set(['https://sandbox.mercadopago.com', 'https://sandbox.mercadopago.com.ar']);

const createPreference = async (req, res) => {
  if (!client) {
    return res.status(503).json({ mensaje: 'Falta configurar el Access Token de prueba de Mercado Pago en el servidor.' });
  }

  let attempt;
  try {
    const { eventId, datosComprador, cantidad: quantity, checkoutAttemptId: rawAttemptId } = req.body ?? {};
    const checkout = validateCheckout(eventId, quantity, datosComprador);
    const checkoutAttemptId = validateCheckoutAttempt(rawAttemptId);
    if (checkoutAttemptId) {
      attempt = { userId: req.user._id, eventId, checkoutAttemptId };
      const existing = await Order.findOne(attempt).select('numeroOrden');
      if (existing) return res.json({ orderId: existing.numeroOrden });
    }
    const { cantidad } = checkout;

    const evento = await Event.findById(eventId);
    if (!evento) return res.status(404).json({ mensaje: 'Evento no encontrado' });
    if (!isUpcomingEvent(evento)) return res.status(409).json({ mensaje: 'La venta de entradas de este evento está cerrada.' });
    if (evento.stock < cantidad) return res.status(400).json({ mensaje: 'Stock insuficiente' });
    if (evento.precio <= 0) return res.status(400).json({ mensaje: 'Reservá en puerta para un evento gratuito.' });
    const { subtotal, cargoServicio, total } = calculateOrderAmounts(evento.precio, cantidad);

    const orderId = new mongoose.Types.ObjectId();

    const returnOrigin = process.env.FRONTEND_URL?.trim().replace(/\/$/, '');
    const returnUrl = returnOrigin?.startsWith('https://')
      ? `${returnOrigin}/compra/confirmacion?external_reference=${orderId}`
      : null;

    const preference = new Preference(client);
    const result = await preference.create({
      body: {
        items: [
          {
            id: evento._id.toString(),
            title: evento.nombre,
            quantity: Number(cantidad),
            unit_price: Number(evento.precio),
            currency_id: 'ARS',
          },
          ...(cargoServicio ? [{ id: 'cargo-servicio', title: 'Cargo por servicio', quantity: 1, unit_price: cargoServicio, currency_id: 'ARS' }] : [])
        ],
        external_reference: orderId.toString(),
        ...(returnUrl && {
          back_urls: { success: returnUrl, failure: returnUrl, pending: returnUrl },
          auto_return: 'approved'
        })
      }
    });

    const checkoutUrl = typeof result.sandbox_init_point === 'string' && URL.canParse(result.sandbox_init_point)
      ? new URL(result.sandbox_init_point) : null;
    if (!checkoutUrl || !sandboxOrigins.has(checkoutUrl.origin) || checkoutUrl.username || checkoutUrl.password || !result.id) {
      return res.status(502).json({ mensaje: 'Mercado Pago no devolvió un enlace válido de prueba.' });
    }
    const existingOrder = await mongoose.connection.transaction(async session => {
      const existing = attempt && await Order.findOne(attempt).select('numeroOrden').session(session);
      if (existing) return existing;
      // Serializa la creación de la orden con cambios de precio, inventario y borrado.
      const current = await Event.findOneAndUpdate(
        { _id: eventId, stock: { $gte: cantidad }, precio: evento.precio },
        { $inc: { __v: 1 } }, { session }
      );
      if (!current || !isUpcomingEvent(current)) {
        throw Object.assign(new Error('El evento cambió durante el checkout. Volvé a elegir tus entradas.'), { checkoutStatus: 409 });
      }
      await new Order({
        _id: orderId,
        userId: req.user._id,
        eventId,
        checkoutAttemptId,
        ...checkout,
        subtotal,
        total,
        numeroOrden: `VOY-${orderId.toString().toUpperCase()}`,
        estadoPago: 'PENDIENTE',
        metodoPago: 'mercadopago',
        mpPreferenceId: result.id
      }).save({ session });
      return null;
    });
    if (existingOrder) return res.json({ orderId: existingOrder.numeroOrden });

    res.status(200).json({
      preferenceId: result.id,
      initPoint: checkoutUrl.href
    });

  } catch (error) {
    if (error.code === 11000 && attempt) {
      const existing = await Order.findOne(attempt).select('numeroOrden');
      if (existing) return res.json({ orderId: existing.numeroOrden });
    }
    const checkoutStatus = error.checkoutStatus || (error.status === 400 ? 400 : null);
    if (checkoutStatus) return res.status(checkoutStatus).json({ mensaje: error.message });
    const providerStatus = Number(error.status);
    console.error('Error al crear preferencia de Mercado Pago:', error.name, providerStatus || 'sin estado');
    const credencialRechazada = providerStatus === 401 || providerStatus === 403;
    res.status(502).json({
      mensaje: credencialRechazada
        ? 'Mercado Pago rechazó el Access Token. Revisá las credenciales de prueba de Checkout Pro.'
        : 'No se pudo generar la preferencia de pago de prueba.'
    });
  }
};

const receiveWebhook = async (req, res) => {
  if (!client) return res.sendStatus(503);
  try {
    const body = req.body ?? {};
    const { type, data, action } = body;

    if (type === 'payment' || action?.startsWith('payment') || req.query.topic === 'payment' || body.resource) {
      let paymentId = data?.id || req.query.id || body.id;

      if (!paymentId && typeof body.resource === 'string') {
        paymentId = body.resource.split('/').pop();
      }

      if (!paymentId) return res.sendStatus(200);

      const payment = new Payment(client);
      const paymentInfo = await payment.get({ id: paymentId });
      if (paymentInfo.live_mode !== false) return res.sendStatus(200);

      const { status, external_reference } = paymentInfo;

      if (!mongoose.isObjectIdOrHexString(external_reference)) return res.sendStatus(200);

      let nuevoEstado = 'PENDIENTE';
      if (status === 'approved') nuevoEstado = 'PAGADA';
      else if (status === 'rejected') nuevoEstado = 'RECHAZADA';
      else if (status === 'in_process') nuevoEstado = 'EN_PROCESO';

      await mongoose.connection.transaction(async session => {
        const order = await Order.findOne({ _id: external_reference, metodoPago: 'mercadopago' }).session(session);
        if (!order || order.estadoPago === 'PAGADA') return;

        if (nuevoEstado === 'PAGADA') {
          if (paymentInfo.currency_id !== 'ARS' || paymentInfo.transaction_amount !== order.total) return;
          const reserved = await Event.updateOne(
            { _id: order.eventId, stock: { $gte: order.cantidad }, estadoPublicacion: { $ne: 'CANCELADO' } },
            { $inc: { stock: -order.cantidad } },
            { session }
          );
          order.requiereRevision = !reserved.matchedCount;
          const approvedAt = new Date(paymentInfo.date_approved ?? Date.now());
          order.pagadaEn = Number.isNaN(approvedAt.getTime()) ? new Date() : approvedAt;
        }
        order.estadoPago = nuevoEstado;
        order.mpPaymentId = String(paymentId);
        await order.save({ session });
      });
    }
    res.sendStatus(200);
  } catch (error) {
    console.error('Error procesando webhook de MP:', error.message);
    res.sendStatus(502);
  }
};

module.exports = { createPreference, receiveWebhook };
