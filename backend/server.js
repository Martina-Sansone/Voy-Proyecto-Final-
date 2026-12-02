const express    = require('express');
const dotenv     = require('dotenv');
const cors       = require('cors');
const mongoose   = require('mongoose');
const seedDemo = require('./scripts/seedDemo');
const { notFound, errorHandler } = require('./middlewares/errorMiddleware');

if (require.main === module) dotenv.config();

const isProduction = process.env.NODE_ENV === 'production';

const app = express();

// CORS — en producción acepta solo los orígenes listados en ALLOWED_ORIGINS (separados por coma)
const allowedOrigins = process.env.ALLOWED_ORIGINS
  ? process.env.ALLOWED_ORIGINS.split(',').map(o => o.trim()).filter(Boolean)
  : [];

app.use(cors({
  origin: (origin, callback) => {
    // Permitir requests sin origin (Postman, curl, server-to-server)
    if (!origin) return callback(null, true);
    // En desarrollo (sin ALLOWED_ORIGINS definido) permitir todo
    if (!isProduction && allowedOrigins.length === 0) return callback(null, true);
    if (allowedOrigins.includes(origin)) return callback(null, true);
    callback(null, false);
  },
  credentials: true,
}));

app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

app.get('/api/health', (_req, res) => {
  const ready = mongoose.connection.readyState === 1;
  res.status(ready ? 200 : 503).json({ status: ready ? 'ok' : 'unavailable' });
});

// --- DEFINICIÓN DE RUTAS ---
app.use('/api/auth',     require('./routes/authRoutes'));
app.use('/api/events',   require('./routes/eventRoutes'));
app.use('/api/orders',   require('./routes/orderRoutes'));
app.use('/api/payments', require('./routes/paymentRoutes')); // <-- Integración de Mercado Pago
app.use('/api/users',    require('./routes/userRoutes'));
app.use('/api/posts',    require('./routes/postRoutes'));

// --- MIDDLEWARES DE ERROR ---
app.use(notFound);
app.use(errorHandler);

async function start() {
  if (isProduction && (process.env.JWT_SECRET?.length ?? 0) < 32) {
    throw new Error('Configurar JWT_SECRET con al menos 32 caracteres.');
  }
  await mongoose.connect(process.env.MONGO_URI);
  if (process.env.SEED_DEMO === 'true') await seedDemo();

  const port = process.env.PORT || 5000;
  const host = process.env.HOST || (isProduction ? '0.0.0.0' : '127.0.0.1');
  app.listen(port, host, () => console.log(`Servidor listo en el puerto ${port}.`));
}

if (require.main === module) {
  start().catch(error => {
    console.error('No se pudo iniciar VOY:', error.name);
    process.exit(1);
  });
}

module.exports = app;

