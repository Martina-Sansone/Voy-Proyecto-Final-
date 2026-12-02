import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Receipt, Ticket } from 'lucide-react';
import { formatPrice } from '../../utils/helpers';
import { getOrderById } from '../../services/orderService';
import styles from './PurchaseSuccessPage.module.css';

const paymentLabels = {
  efectivo: 'Pago en puerta',
  transferencia: 'Transferencia en puerta',
  mercadopago: 'Mercado Pago',
  'Pago en Puerta': 'Pago en puerta',
  'Pago por QR': 'Transferencia en puerta'
};

function describeOrder(order) {
  if (order.eventId.estadoPublicacion === 'CANCELADO') {
    return { title: 'EVENTO CANCELADO', message: 'Conservá este comprobante y contactá a la organización para consultar sobre tu orden.' };
  }
  if (order.requiereRevision) {
    return { title: 'PAGO EN REVISIÓN', message: 'Se registró el pago y la entrada quedó en revisión. Contactá a soporte con tu número de orden.' };
  }
  if (order.estadoPago === 'RECHAZADA') {
    return { title: 'PAGO RECHAZADO', message: 'El pago fue rechazado. Podés volver al evento e intentar con otro medio.' };
  }
  if (order.estadoPago === 'PAGADA') {
    return { title: 'COMPRA CONFIRMADA', message: 'Mostrá el comprobante al ingresar.', ticket: true };
  }
  if (order.metodoPago === 'mercadopago') {
    return { title: 'PAGO PENDIENTE', message: 'La confirmación de Mercado Pago todavía está pendiente. Volvé a consultar esta página.' };
  }
  return {
    title: 'RESERVA CONFIRMADA',
    message: order.total > 0 ? 'Tu reserva está pendiente de pago. Aboná al ingresar al evento.' : 'Tu reserva gratuita está registrada. Mostrá el comprobante al ingresar.',
    ticket: true
  };
}

function ReceiptRow({ label, children }) {
  return (
    <div className={styles.receiptRow}>
      <span className={styles.rl}>{label}</span>
      <span className={styles.rr}>{children}</span>
    </div>
  );
}

export default function PurchaseSuccessPage() {
  const location = useLocation();
  const [search] = useSearchParams();
  const identifier = search.get('external_reference') || search.get('orderId') || location.state?.orderId;
  const [result, setResult] = useState(null);

  useEffect(() => {
    if (!identifier) return;
    let active = true;
    getOrderById(identifier).then(
      order => { if (active) setResult({ identifier, order }); },
      () => { if (active) setResult({ identifier, order: null }); }
    );
    return () => { active = false; };
  }, [identifier]);

  if (identifier && result?.identifier !== identifier) {
    return <main className={styles.pageRoot}><p role="status">Consultando tu comprobante…</p></main>;
  }

  const order = identifier ? result?.order : null;
  if (!order?.eventId) {
    return (
      <main className={styles.pageRoot}>
        <h1 className={styles.successTitle}>No pudimos verificar el comprobante</h1>
        <p className={styles.successSubtitle}>Revisá el enlace o consultá tu historial con la cuenta titular.</p>
        <div className={styles.actions}>
          <Link to="/profile/me?tab=historial" className={styles.homeBtn}>IR A MI HISTORIAL</Link>
          <Link to="/events" className={styles.homeBtn}>VER EVENTOS</Link>
        </div>
      </main>
    );
  }

  const event = order.eventId;
  const { title, message, ticket } = describeOrder(order);
  const fecha = new Intl.DateTimeFormat('es-AR', { timeZone: 'UTC' }).format(new Date(event.fecha));
  const buyer = [order.datosComprador?.nombre, order.datosComprador?.apellido].filter(Boolean).join(' ');
  const url = new URL('/compra/confirmacion', window.location.origin);
  url.searchParams.set('orderId', order.numeroOrden);

  return (
    <main className={styles.pageRoot}>
      <header className={styles.successHeader}>
        <p className={styles.orderLabel}>{order.numeroOrden} · {order.estadoPago.replaceAll('_', ' ')}</p>
        <h1 className={styles.successTitle}>{title}</h1>
        <p className={styles.successSubtitle}>{message}</p>
      </header>

      <div className={styles.twoColumnGrid}>
        <section className={styles.sectionContainer}>
          <div className={styles.sectionHeader}>
            <span className={styles.sectionIcon}><Ticket size={18} /></span>
            <span>{ticket ? 'ENTRADA DIGITAL' : 'DETALLE DEL EVENTO'}</span>
          </div>
          <div className={styles.ticket}>
            <div className={styles.ticketMain}>
              <h2 className={styles.eventName}>{event.nombre}</h2>
              <p className={styles.ticketValue}>{fecha} · {event.hora} HS</p>
              <p className={styles.ticketValue}>{event.lugar}</p>
              <p className={styles.ticketRef}>{order.cantidad} × Entrada general</p>
            </div>
            {ticket && (
              <div className={styles.ticketStub}>
                <div className={styles.qrContainer}>
                  <QRCodeSVG value={url.href} title="Enlace al comprobante de la orden" bgColor="#fff" fgColor="#08090d" size={95} />
                </div>
                <span className={styles.qrInstruction}>QR DEL COMPROBANTE</span>
              </div>
            )}
          </div>
        </section>

        <section className={styles.sectionContainer}>
          <div className={styles.sectionHeader}>
            <span className={styles.sectionIcon}><Receipt size={18} /></span>
            <span>COMPROBANTE DE LA ORDEN</span>
          </div>
          <div className={styles.receipt}>
            <div className={styles.receiptBody}>
              <ReceiptRow label="Nº COMPROBANTE">{order.numeroOrden}</ReceiptRow>
              <ReceiptRow label="TITULAR">{buyer}</ReceiptRow>
              <ReceiptRow label="ESTADO">{order.estadoPago.replaceAll('_', ' ')}</ReceiptRow>
              <ReceiptRow label="MÉTODO DE PAGO">{paymentLabels[order.metodoPago] || order.metodoPago}</ReceiptRow>
            </div>
            <div className={styles.receiptTotals}>
              <ReceiptRow label="Subtotal">{formatPrice(order.subtotal)}</ReceiptRow>
              <ReceiptRow label="Cargo por servicio">{formatPrice(Math.max(0, order.total - order.subtotal))}</ReceiptRow>
              <div className={styles.receiptRowTotal}>
                <span className={styles.rl}>TOTAL</span>
                <span className={styles.rrTotal}>{formatPrice(order.total)}</span>
              </div>
            </div>
          </div>
        </section>
      </div>
      <div className={styles.actions}>
        <Link to="/profile/me?tab=historial" className={styles.homeBtn}>IR A MI HISTORIAL</Link>
        <Link to="/events" className={styles.homeBtn}>VER EVENTOS</Link>
      </div>
    </main>
  );
}
