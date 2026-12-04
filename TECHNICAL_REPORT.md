# Informe técnico de QA · VOY Project

2 de diciembre de 2026 · `77156fc` · Vite, API Express y MongoDB aislados en loopback.

## Integración frontend, API y persistencia

- El alta por los tres roles generó documentos MongoDB con `client`, `producer` y `artist`. La bio del fan quedó guardada. Comentarios, favoritos, publicaciones, seguimiento y reacción tuvieron evidencia de lectura posterior en la UI. La edición del evento se vio en su detalle. El estado de pausa se reflejó en la vista pública y se recuperó al regresar al panel.
- La reserva gratuita `VOY-26451` conservó su evento y dejó stock `299/300`. La orden QR `VOY-19833` quedó `PENDIENTE`, registró $5.000 y ocupó las cinco entradas. Su comprobante mostró $5.500. Luego de cancelar el evento desde el panel, la orden quedó con una referencia a un documento eliminado. Ver BUG-01 a BUG-03.
- La reserva paga en puerta `VOY-84740` confirmó la discrepancia fuera del QR. El comprobante mostró $6.600, la orden pendiente guardó $6.000 y el stock quedó en `89/90`. `ProducerDashboard.jsx` estima ventas e ingresos desde las diferencias de stock y convierte un precio formateado con el separador local mediante `parseFloat`. El panel mostró dos ventas y $6 de ingresos tras la reserva pendiente. Calcular los indicadores desde órdenes y estados de pago, con precios numéricos y un período explícito. Ver BUG-10.
- La recarga en la misma pestaña conservó la confirmación de la orden QR. La apertura directa del enlace de la reserva `VOY-26451` en otra pestaña perdió los datos de evento y titular. La URL del QR usa `numeroOrden` y la recuperación del componente usa un identificador MongoDB. El flujo necesita un identificador consistente y un estado visible cuando la verificación falla.
- Mercado Pago Checkout Pro devolvió 503 al solicitar la preferencia, con `Falta configurar el Access Token de prueba de Mercado Pago en el servidor.` El entorno se preparó sin credenciales de terceros. Cobro, retorno, conciliación y webhook quedaron bloqueados por esa dependencia.

## Peticiones HTTP

Además de los códigos visibles en los errores Axios del navegador, se hicieron consultas de lectura directas a la API local. La tabla registra una pasada después del recorrido de cancelación. `ms` es tiempo total medido desde el cliente HTTP en la misma máquina. El tamaño es el del cuerpo recibido.

| Petición | Estado | Bytes | ms | Observación |
| --- | --- | --- | --- | --- |
| `GET /api/health` | 200 | 15 | 112 | API conectada a MongoDB. |
| `GET /api/events` | 200 | 8391 | 12 | Catálogo de la base QA. |
| `GET /api/users/artists` | 200 | 4254 | 7 | Directorio QA. |
| `GET /api/posts` | 200 | 342 | 4 | Feed QA. |
| `GET /api/orders/mis-ordenes` sin sesión | 401 | 41 | 1 | Rechazo de una consulta anónima. |
| `GET /api/events/6b0faa87daa07dfd2bff96ca` | 404 | 34 | 2 | Evento eliminado desde el panel. |

El navegador aportó consola, DOM y evidencia de estado de la aplicación. La interfaz de inspección disponible no expuso un registro completo de solicitudes y respuestas ni los datos de `PerformanceResourceTiming` de la página. No se midieron latencias de las escrituras.

## Consola

| Mensaje observado | Contexto |
| --- | --- |
| `No routes matched location "/ruta-inexistente-qa"` | Reproducido al abrir una ruta inválida. La pantalla quedó vacía. |
| `Error creating payment preference` con HTTP 503 | Reproducido al elegir Mercado Pago en la instancia sin token. La pantalla informó la dependencia. |
| `Error fetching event` con HTTP 404 | Después de cancelar el evento ficticio. La UI mostró `Evento no encontrado`. |
| `Parameter client_id is not set correctly` y aviso de inicialización múltiple de GSI | Aparecieron en el ingreso con Google desconfigurado. La opción seguía visible en la pantalla. |
| Advertencias de React Router sobre cambios de comportamiento futuros | Registradas en consola de desarrollo. Pendientes para una actualización del router. |
| `AxiosError: Network Error` | Registrado durante el arranque inicial, cuando Express aún no estaba disponible. El catálogo recuperó datos tras arrancar Express y recargar. |

## Seguridad e integridad

- **Control observado.** El navegador redirigió a login al visitante que abrió el panel y a Inicio al fan que intentó entrar. La API respondió 401 a la consulta anónima de órdenes. Permisos cruzados, caducidad y revocación de tokens quedan pendientes.
- **Riesgo corroborado por lectura de código.** `backend/controllers/orderController.js` acepta los importes positivos del cliente en la orden directa y crea la orden antes de decrementar el stock en una operación separada. El recorrido de cinco entradas confirmó una discrepancia de importe y el descuento sobre una orden pendiente. Quedaron sin ejecutar manipulación de solicitudes, carreras e interrupciones entre escrituras. Calcular en el servidor, aplicar una política explícita de reserva y hacer el descuento condicional y atómico.
- **Riesgo identificado en código.** El JWT lo lee el interceptor desde `localStorage` en `frontend/src/services/api.js`. Cualquier script que se ejecute en el mismo origen puede leerlo. Evaluar el manejo de sesión junto con la política CSP y el diseño de protección contra CSRF si se usan cookies. No se ejecutaron pruebas de intrusión.
- **Entorno de despliegue.** `backend/routes/paymentRoutes.js` condiciona el webhook a `NODE_ENV` distinto de `production`. Revisar la estrategia de confirmación para el entorno de presentación y producción. La auditoría no confirmó un webhook desplegado ni credenciales reales.

## Rendimiento

- En el catálogo de muestra, ambas portadas visibles cargaron. A 488 px, el área de contenido y el documento midieron 488 px. Los tiempos HTTP de loopback tienen alcance de diagnóstico local y no representan experiencia en redes externas o bajo carga.
- Para cubrir el riesgo restante, medir carga inicial de catálogo, directorio y checkout en una compilación de producción y una red representativa. Repetir con un catálogo mayor e incluir tamaño de imágenes y respuestas, p95 de la API y escrituras concurrentes. Los mapas y las imágenes alojadas fuera de la aplicación requieren mediciones independientes.

## Accesibilidad y usabilidad

- El recorrido por teclado confirmó que las tarjetas de rol y de pago quedan fuera del orden de foco. Implementar controles nativos de selección y exponer estado y foco. BUG-04.
- Asociar los cinco filtros con sus etiquetas y anunciar el estado del corazón guardado. BUG-08 y BUG-09.
- Conservar el destino de compra después del ingreso y mostrar una salida para rutas inválidas. BUG-05 y BUG-07.
- La revisión se limitó a teclado, DOM semántico y ancho de la sesión. Contraste, lector de pantalla externo, zoom ampliado y otros tamaños siguen pendientes.
