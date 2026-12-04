# Publicar la demo de VOY

La entrega usa MongoDB Atlas para los datos, Render para la API y Vercel para la interfaz. El checkout de Mercado Pago solo admite enlaces de prueba. La demo está pensada para mostrar el sitio y la apertura del checkout, sin completar compras.

## Verificar la versión en `dev`

Desde la raíz del repositorio, con las dependencias instaladas, ejecutá `npm run test:all` y `npm run build`. Para incluir el caso de diseño del botón de Google en PowerShell, ejecutá `$env:VOY_QA_GOOGLE_LAYOUT = '1'` y después `npm run test:e2e`. Ese caso usa una respuesta simulada del SDK de Google.

Compará `git log --oneline origin/main..dev` para revisar los commits candidatos al próximo deploy. Al validar una vista previa, usá una base de Atlas separada y configurá `VITE_API_URL`, `ALLOWED_ORIGINS` y `FRONTEND_URL` con las URL de ese entorno.

## 1. MongoDB Atlas

1. Creá un clúster para la entrega, separado de tu base local.
2. En **Database Access**, creá un usuario con permiso de lectura y escritura sobre `voy_demo`.
3. En **Connect → Drivers**, copiá la cadena, reemplazá la contraseña y poné `voy_demo` como nombre de la base en la URL. Guardala para el panel de Render.
4. En **Network Access**, autorizá los rangos de salida del servicio de Render. Podés encontrarlos en el panel de ese servicio, en **Connect → Outbound**. Si el primer despliegue queda esperando la conexión a MongoDB, agregá esos rangos y volvé a desplegar.

[Conexión a Atlas](https://www.mongodb.com/docs/atlas/connect-to-database-deployment/) · [Rangos de salida de Render](https://render.com/docs/outbound-ip-addresses)

## 2. Backend en Render

1. Conectá GitHub en Render y elegí **New → Blueprint**. Seleccioná `Martina-Sansone/Voy-Proyecto-Final-` y la rama `main`. El archivo `render.yaml` define un servicio gratuito con la carpeta `backend`.
2. En `MONGO_URI`, pegá la cadena de Atlas. Render genera una clave JWT propia para el servicio. El arranque agrega los eventos ficticios que falten en la base `voy_demo`, conserva los datos existentes y no restablece el stock.
3. Cuando termine, copiá la URL pública y abrí `/api/health`. Esperá una respuesta HTTP 200 con `{"status":"ok"}`.
4. Si vas a mostrar Mercado Pago, agregá `MP_ACCESS_TOKEN` en **Environment** con tu Access Token vigente del entorno **Prueba**. Es opcional para navegar y registrarse. Mantené el token y la cadena de conexión en el panel del backend.

[Blueprints de Render](https://render.com/docs/infrastructure-as-code) · [Servicios gratuitos](https://render.com/docs/free)

## 3. Frontend en Vercel

1. Elegí **Add New → Project** e importá el mismo repositorio y rama. Seleccioná **Vite** y configurá **Root Directory** como `frontend`. El comando de compilación es `npm run build` y la salida es `dist`.
2. Cargá `VITE_API_URL` con la URL de Render más `/api`, por ejemplo `https://voy-demo-api.onrender.com/api`. Usá el dominio que te asignó Render.
3. Desplegá. En Render, agregá `ALLOWED_ORIGINS` y `FRONTEND_URL` con el origen HTTPS que te asignó Vercel, sin barra final. Volvé a desplegar el backend.
4. Abrí el sitio desde otro dispositivo. Probá el registro con datos ficticios, la cartelera y la apertura del checkout de prueba. La API de producción mantiene desactivado el webhook público, por lo que la orden de prueba quedará pendiente.

[Vite en Vercel](https://vercel.com/docs/frameworks/frontend/vite) · [Montar el checkout de prueba](https://www.mercadopago.com.ar/developers/es/docs/checkout-pro-preferences/integration-test/test-purchases)

## Cargar el catálogo de la demo local

Con VOY local en funcionamiento, ejecutá ambos comandos desde la raíz del repositorio. Antes de importar, cargá la cadena de Atlas de la base `voy_demo` o `voy_demo_artistas` en la variable de entorno `DEMO_MONGO_URI` de la sesión.

```powershell
node backend/scripts/demoCatalog.js export
node backend/scripts/demoCatalog.js import
```

La exportación crea `.runtime/voy-demo-catalog.json`, que está excluido de Git. Incluye los perfiles públicos de artistas, sus enlaces de Spotify, sus publicaciones y los eventos visibles con sus vínculos de lineup. La importación crea cuentas de demostración con correos sintéticos y contraseñas aleatorias. Las credenciales locales, seguidores, reacciones, comentarios y compras se excluyen de la copia. Ambos comandos admiten una ruta de archivo explícita. La importación agrega registros faltantes por ID y conserva los registros existentes.

Para mostrar este catálogo en una base nueva, configurá `SEED_DEMO=false` en Render (o en el Blueprint si lo administra Git) antes de arrancar la API. Así el catálogo publicado coincide con el importado. Las fechas conservan sus valores originales y se clasifican según el día del despliegue. Revisá los enlaces de Spotify de muestra antes de compartir la demo.

Para desplegar la vista previa de artistas por separado, creá otro Blueprint en Render con la rama `preview/voy-artistas` y la ruta `render.preview.yaml`. Usá una credencial de Atlas limitada a `voy_demo_artistas`. En Vercel, asigná `VITE_API_URL` con la nueva URL de Render más `/api` solo a la rama de vista previa. Después redeplegá esa rama y comprobá que Render permita el origen de su URL estable.

## Integraciones opcionales

- **Cloudinary.** En **Console Settings → API Keys**, copiá el Cloud Name, API Key y API Secret. En Render guardalos como `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY` y `CLOUDINARY_API_SECRET`. Después de redeplegar, subí una portada desde el formulario de productor y verificá que el evento guarde una URL HTTPS de Cloudinary. Las portadas anteriores siguen funcionando. [Credenciales de Cloudinary](https://cloudinary.com/documentation/finding_your_credentials_tutorial)
- **Google.** En Google Auth Platform, creá un cliente OAuth de tipo **Web application**. Agregá `https://voy-proyecto-final.vercel.app` como origen JavaScript autorizado. Cargá el mismo Client ID en Render como `GOOGLE_CLIENT_ID` y en Vercel como `VITE_GOOGLE_CLIENT_ID`. Redeplegá los dos servicios. Probá con una cuenta Google habilitada para la aplicación y que todavía no esté registrada en VOY. [Configuración de Google Identity Services](https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid)
