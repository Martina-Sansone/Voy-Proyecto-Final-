# VOY — Proyecto Final

Frontend React/Vite y backend Express/MongoDB en un único repositorio independiente. Consultar [ORIGEN.md](ORIGEN.md) para la procedencia del código preexistente.

## En esta computadora

Ubicación: `C:\Facu\Proyecto Final VOY`.

Para iniciar después de cerrar los procesos o reiniciar Windows:

```powershell
cd 'C:\Facu\Proyecto Final VOY'
npm run dev
```

Abrir http://localhost:5173. API: http://localhost:5000/api/events.
Detener con Ctrl+C en la terminal donde se inició. No iniciar una segunda instancia si los puertos 5173, 5000 o 27017 ya están ocupados.

MongoDB 8.0.16 se descarga automáticamente la primera vez (aproximadamente 756 MB de descarga). Se ejecuta como proceso local, sin Docker ni servicio de Windows. Aunque la herramienta de arranque se llama `mongodb-memory-server`, se usa WiredTiger con almacenamiento **persistente** en `.runtime/mongodb`. No borrar esa carpeta si se quieren conservar los datos. No se inicia automáticamente al encender Windows.

El primer arranque con estas correcciones configura la instancia local como un replica set de un nodo sobre la carpeta existente. Detené la instancia anterior de VOY antes de reiniciar con `npm run dev`. Las reservas requieren transacciones de MongoDB. Para instancias administradas por fuera del script, usá Atlas o un replica set y actualizá `MONGO_URI` si corresponde.

La primera ejecución carga 8 eventos y 19 usuarios de demostración solo si la base está vacía. Cuentas de prueba:

| Rol | Correo | Contraseña local |
| --- | --- | --- |
| Usuario | juan@test.com | password123 |
| Productor | oskar@test.com | password123 |
| Artista | lacrifagia@test.com | password123 |

Estos datos son de demostración y no deben usarse como cuentas de producción. `backend/seed.js` es el script original y elimina usuarios y eventos si se ejecuta directamente; no ejecutarlo sobre una base con datos propios.

## Preparación desde cero

Verificado con Node.js 26.13.0 y npm 11.20.0 en Windows.

```powershell
npm ci
npm --prefix backend ci
npm --prefix frontend ci
node scripts/setup.cjs
npm run dev
```

El script de configuración genera un secreto JWT aleatorio y conserva cualquier `.env` existente. Los secretos, dependencias, binarios y datos locales están excluidos de Git.

## Servicios externos opcionales

La navegación, los usuarios y los eventos utilizan la base local. Para completar estas integraciones hacen falta credenciales propias:

- Google: `GOOGLE_CLIENT_ID` en `backend/.env` y `VITE_GOOGLE_CLIENT_ID` en `frontend/.env`, autorizando el origen local en la configuración OAuth.
- Mercado Pago: configurá `MP_ACCESS_TOKEN` en `backend/.env` con el Access Token de la sección **Prueba** de Checkout Pro. Verificá el entorno en el panel, ya que el prefijo `APP_USR` también puede corresponder a pruebas. Para una compra de prueba, usá una ventana privada, un comprador de prueba distinto del vendedor y una tarjeta de prueba. `FRONTEND_URL` con HTTPS habilita el regreso desde el checkout. La acreditación por webhook funciona en un entorno de pruebas aislado y la API consulta el pago de prueba antes de actualizar la orden. En producción, el webhook está desactivado. `npm test` cubre la preferencia, el regreso, los reintentos y la notificación con el SDK simulado. [Guía de compras de prueba de Mercado Pago](https://www.mercadopago.com.ar/developers/es/docs/checkout-pro-preferences/integration-test/test-purchases)
- Cloudinary: `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY` y `CLOUDINARY_API_SECRET` en `backend/.env`. Con las tres variables, las portadas nuevas se suben a Cloudinary y MongoDB guarda su URL. Sin ellas, el formulario guarda la portada comprimida en MongoDB.
- Las publicaciones admiten hasta 1000 caracteres y 3 imágenes JPG, PNG o WebP de hasta 3 MB cada una. Las imágenes usan Cloudinary cuando está configurado. En desarrollo sin credenciales se guardan en MongoDB.

Reiniciar los servidores luego de cambiar las variables. No publicar archivos `.env` ni pegar secretos en el README. Esta configuración es para desarrollo local, no un despliegue de producción.

## Comprobaciones

```powershell
npm run build
npm test
```

Para ejecutar también los recorridos Cypress en un entorno aislado, corré `npm run test:all`. La [suite de pruebas](SUITE_PRUEBAS.md) detalla los casos por rol, los proveedores simulados, las regresiones conocidas y las verificaciones manuales.

Los [tickets de QA](TICKETS_QA.md) registran las correcciones, el impacto operativo y la verificación.
