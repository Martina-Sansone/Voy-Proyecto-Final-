const { createHash } = require('node:crypto');
const cloudinary = require('cloudinary').v2;

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const CLOUDINARY_SETTINGS = {
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME?.trim(),
  api_key: process.env.CLOUDINARY_API_KEY?.trim(),
  api_secret: process.env.CLOUDINARY_API_SECRET?.trim(),
};
const cloudinaryEnabled = Object.values(CLOUDINARY_SETTINGS).every(Boolean);

if (cloudinaryEnabled) cloudinary.config(CLOUDINARY_SETTINGS);

async function saveEventImage(image, file) {
  const source = file ? `data:${file.mimetype};base64,${file.buffer.toString('base64')}` : image;
  // Las portadas ya guardadas por URL se conservan, sin descargarlas desde el servidor.
  if (typeof source !== 'string' || !source.startsWith('data:')) return source;

  const match = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(source);
  if (!match || Buffer.byteLength(match[2], 'base64') > MAX_IMAGE_BYTES) {
    throw new Error('La portada debe ser una imagen JPG, PNG o WebP de hasta 5 MB.');
  }
  if (!cloudinaryEnabled) return source;

  // Identificar el contenido evita nuevas copias al reintentar la misma subida.
  const digest = createHash('sha256').update(source).digest('hex');
  try {
    const uploaded = await cloudinary.uploader.upload(source, {
      resource_type: 'image',
      folder: 'voy-project/eventos',
      public_id: digest,
      overwrite: false,
      allowed_formats: ['jpg', 'jpeg', 'png', 'webp'],
    });
    if (!uploaded.secure_url?.startsWith('https://')) throw new Error('Sin URL segura');
    return uploaded.secure_url;
  } catch (error) {
    const status = Number(error?.http_code) || null;
    const message = error?.message || '';
    const reason = /unknown api key|invalid api key/i.test(message) ? 'api-key'
      : /signature/i.test(message) ? 'signature'
      : /cloud.?name|unknown cloud/i.test(message) ? 'cloud-name'
      : /format|image file/i.test(message) ? 'format'
      : status === 401 ? 'credentials'
      : status === 403 ? 'account-policy'
      : 'upload';
    console.warn('Cloudinary upload rejected:', { status, reason });
    throw new Error('No se pudo guardar la portada en Cloudinary. Intentá de nuevo.');
  }
}

const MAX_POST_IMAGE_BYTES = 3 * 1024 * 1024;
const MAX_POST_IMAGES = 3;

async function savePostImage(file) {
  const { buffer, mimetype } = file;
  const validImage = {
    'image/jpeg': () => buffer.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])),
    'image/png': () => buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])),
    'image/webp': () => buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP'
  };
  if (!Object.hasOwn(validImage, mimetype) || !validImage[mimetype]() || buffer.length > MAX_POST_IMAGE_BYTES) {
    throw Object.assign(new Error('Usá imágenes JPG, PNG o WebP de hasta 3 MB cada una.'), { status: 400 });
  }

  const source = `data:${mimetype};base64,${buffer.toString('base64')}`;
  if (!cloudinaryEnabled && process.env.NODE_ENV !== 'production') return source;
  if (!cloudinaryEnabled) {
    throw Object.assign(new Error('La carga de imágenes no está disponible en este momento.'), { status: 503 });
  }

  try {
    const { secure_url } = await cloudinary.uploader.upload(source, {
      resource_type: 'image',
      folder: 'voy-project/publicaciones',
      public_id: createHash('sha256').update(buffer).digest('hex'),
      overwrite: false,
      allowed_formats: ['jpg', 'jpeg', 'png', 'webp']
    });
    if (!secure_url?.startsWith('https://')) throw new Error('Sin URL segura');
    return secure_url;
  } catch {
    throw Object.assign(new Error('No se pudo subir la imagen. Intentá de nuevo.'), { status: 502 });
  }
}

module.exports = { MAX_IMAGE_BYTES, MAX_POST_IMAGE_BYTES, MAX_POST_IMAGES, saveEventImage, savePostImage };
