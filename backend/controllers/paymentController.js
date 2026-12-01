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

const accessToken = process.env.MP_ACCESS_TOKEN?.trim();
const client = accessToken ? new MercadoPagoConfig({ accessToken }) : null;

const createPreference = async (req, res) => {
  if (!client) {
    return res.status(503).json({ mensaje: 'Falta configurar el Access Token de prueba de Mercado Pago en el servidor.' });
  }

  try {
    const { eventId, datosComprador } = req.body;
    const cantidad = Number(req.body.cantidad);
    if (!mongoose.isValidObjectId(eventId) || !Number.isSafeInteger(cantidad) || cantidad < 1) {
      return res.status(400).json({ mensaje: 'Evento o cantidad inválidos.' });
    }

    const evento = await Event.findById(eventId);
    if (!evento) return res.status(404).json({ mensaje: 'Evento no encontrado' });
    if (!isUpcomingEvent(evento)) return res.status(409).json({ mensaje: 'La venta de entradas de este evento está cerrada.' });
    if (evento.stock < cantidad) return res.status(400).json({ mensaje: 'Stock insuficiente' });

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
          }
        ],
        external_reference: orderId.toString(),
        ...(returnUrl && {
          back_urls: { success: returnUrl, failure: returnUrl, pending: returnUrl },
          auto_return: 'approved'
        })
      }
    });

    const checkoutUrl = result.sandbox_init_point ? new URL(result.sandbox_init_point) : null;
    if (checkoutUrl?.protocol !== 'https:' || !/^sandbox\.mercadopago\.com(?:\.ar)?$/.test(checkoutUrl.hostname)) {
      return res.status(502).json({ mensaje: 'Mercado Pago no devolvió un enlace válido de prueba.' });
    }
    const totalCalculado = evento.precio * cantidad;

    await Order.create({
      _id: orderId,
      userId: req.user._id,
      eventId,
      cantidad,
      datosComprador,
      subtotal: totalCalculado,
      total: totalCalculado,
      numeroOrden: `VOY-${orderId.toString().toUpperCase()}`,
      estadoPago: 'PENDIENTE',
      metodoPago: 'mercadopago',
      mpPreferenceId: result.id
    });

    res.status(200).json({
      preferenceId: result.id,
      initPoint: checkoutUrl.href
    });

  } catch (error) {
    console.error('Error al crear preferencia de Mercado Pago:', error.status, error.code);
    const credencialRechazada = error.status === 401 || error.status === 403;
    res.status(502).json({
      mensaje: credencialRechazada
        ? 'Mercado Pago rechazó el Access Token. Revisá las credenciales de prueba de Checkout Pro.'
        : 'No se pudo generar la preferencia de pago de prueba.'
    });
  }
};

const receiveWebhook = async (req, res) => {
  if (!client) return res.sendStatus(503);
  res.status(200).send('OK');

  try {
    const { type, data, action } = req.body;

    if (type === 'payment' || action?.startsWith('payment') || req.query.topic === 'payment' || req.body.resource) {
      let paymentId = data?.id || req.query.id || req.body.id;

      if (!paymentId && req.body.resource) {
        paymentId = req.body.resource.split('/').pop();
      }

      if (!paymentId) return;

      const payment = new Payment(client);
      const paymentInfo = await payment.get({ id: paymentId });
      if (paymentInfo.live_mode !== false) return;

      const { status, external_reference } = paymentInfo;

      if (!external_reference) return;

      let nuevoEstado = 'PENDIENTE';
      if (status === 'approved') nuevoEstado = 'PAGADA';
      else if (status === 'rejected') nuevoEstado = 'RECHAZADA';
      else if (status === 'in_process') nuevoEstado = 'EN_PROCESO';

      const order = await Order.findById(external_reference);
      if (!order) return;

      const estadoAnterior = order.estadoPago;

      order.estadoPago = nuevoEstado;
      if (data?.id) {
        order.mpPaymentId = data.id.toString();
      }

      if (nuevoEstado === 'PAGADA' && estadoAnterior !== 'PAGADA') {
        await Event.findByIdAndUpdate(order.eventId, {
          $inc: { stock: -order.cantidad }
        });
      }

      await order.save();
    }
  } catch (error) {
    console.error('Error procesando webhook de MP:', error.message);
  }
};

module.exports = { createPreference, receiveWebhook };
