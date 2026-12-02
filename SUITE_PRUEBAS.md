# Suite de pruebas de VOY

La suite prueba el repositorio integrado **Proyecto Final VOY**. Incluye visitantes, fans (`client`), productores (`producer`), artistas (`artist`), cuentas suspendidas y el rol `admin` que la API admite para cuentas preexistentes. El registro y el frontend actual carecen de un flujo de administración.

## Ejecución

Desde la raíz del repositorio, con las dependencias de los tres paquetes instaladas:

```powershell
npm ci
npm --prefix backend ci
npm --prefix frontend ci
npm run test:all
```

- `npm test` ejecuta las pruebas unitarias, las rutas Express con MongoDB y las integraciones con proveedores simulados.
- `npm run test:e2e` levanta la API y Vite y ejecuta la suite Cypress en Electron. Se puede filtrar por archivo con `npm run test:e2e -- --spec cypress/qa/shows.cy.js`.
- MongoDB usa un replica set temporal de un nodo y cada prueba carga sus propios datos. El backend de prueba escucha en un puerto asignado por el sistema y Vite usa el primer puerto disponible a partir de 5190. La primera ejecución puede descargar MongoDB o Cypress. Las integraciones usan respuestas simuladas.
- Cypress guarda capturas de fallos en `frontend/cypress/screenshots`. Los dos archivos Cypress históricos conservan su configuración. La suite de este documento usa `frontend/cypress.qa.config.js`.
- La prueba del formulario de eventos escribe fecha y hora en los campos y simula la apertura del selector nativo. La prueba de compartir verifica la URL enviada al portapapeles mediante una simulación del navegador.

### Regresiones

Los 13 casos se ejecutan con la suite base. Para correr solo las regresiones de navegador, usá el siguiente comando. El [tablero de tickets](TICKETS_QA.md) contiene la evidencia y el resultado de cada corrección.

```powershell
npm run test:e2e -- --spec cypress/qa/regressions.cy.js
```

| Caso | Criterio de aceptación |
| --- | --- |
| REG-01 | El comprobante de una reserva por transferencia en puerta muestra su estado e importe reales. |
| REG-02 | Un enlace abierto directamente por número de orden recupera el evento de ese comprobante. |
| REG-03 | Cancelar desde el panel conserva el evento y las órdenes asociadas. |
| REG-04a / REG-04b | El teclado permite seleccionar rol y método de pago, y continuar. |
| REG-05 | Al iniciar sesión desde una compra, se retoma el checkout del mismo evento. |
| REG-06 | Un DNI de tres dígitos impide avanzar al pago. |
| REG-07 | Una URL de frontend inexistente muestra una página con salida a Inicio o Eventos. |
| REG-08 | El corazón anuncia el estado activo al guardar un favorito. |
| REG-09 | Los controles de lugar, fecha, género, precio y orden tienen nombres accesibles. |
| REG-10 | Una reserva pendiente no incrementa la métrica de entradas vendidas. |
| REG-11 | La API de eventos filtra exclusivamente por el día solicitado. |
| REG-12 | Dos compradores que reservan al mismo tiempo la última entrada generan una sola orden y dejan stock en cero. |

## Cobertura automatizada por área

| Área y roles | Casos positivos | Casos negativos y de borde | Pruebas |
| --- | --- | --- | --- |
| Navegación y catálogo público | Inicio, tema, ayuda, búsqueda, lugar, género, precio, detalle, portadas, artista vinculado, compartir, vista de 488 px | Sin coincidencias, ID inválido o ausente, venta cerrada, pausa, agotado, filtro de fecha de API | API eventos, E2E cuentas y eventos, REG-07/09/11 |
| Registro, sesión y onboarding | Alta en los tres roles, onboarding fan, login, sesión persistida, logout y Google simulado | Contraseñas distintas, correo o alias duplicados, credenciales inválidas, JWT vencido, cuenta suspendida, roles no admitidos, Google deshabilitado o rechazado | API cuentas, E2E cuentas, REG-04a |
| Perfil y conexiones | Edición de bio, avatar/portada, alias, géneros, redes, nombre artístico, Spotify, listas sociales, favoritos, seguir/dejar de seguir | Perfil privado, alias inválido o duplicado, red inválida, campos reservados, auto-seguimiento, destino inexistente, controles sin sesión | API cuentas y social, E2E cuentas, artistas y eventos, REG-08 |
| Directorio, publicaciones y agenda | Búsqueda, popularidad, género y paginación, miniatura, shows futuros e historial, CRUD de posts, adjuntos, feed, reacciones | Privacidad, suspensión, rol y autoría, texto vacío/largo, archivo inválido/pesado, máximo de imágenes, cursor inválido, reacción inválida | API social, E2E artistas |
| Producción y administración | Panel, creación, lineup, edición, pausa, reactivación, cancelación y borrado; API de eventos propios para admin legado | Obligatorios, perfil de lineup inválido, archivo inválido, cambios sobre eventos ajenos, guardas y restricción por rol | API eventos y órdenes, E2E eventos y cuentas, REG-03/10 |
| Comentarios | Publicar, persistir, eliminar comentario propio o moderar como productor dueño del evento | Comentario vacío, sin sesión, recurso inexistente o borrado por tercero | API eventos, E2E eventos |
| Compra, comprobante e inventario | Reserva gratuita o paga, transferencia en puerta, cantidad limitada por el stock y el tope de 10, historial y comprobante al recargar | Venta cerrada, sin login, DNI inválido, orden ajena, inventario insuficiente, competencia por última entrada y fallo de escritura | API órdenes, E2E eventos, REG-01/02/04b/05/06/12 |
| Mercado Pago y Cloudinary | Preferencia sandbox, notificaciones secuenciales y concurrentes, guardado de URL de portada y publicación | Servicio sin credenciales, rechazo del SDK, URL sandbox ausente, validación de cantidad, fallo de subida y pago pendiente de revisión por falta de entradas | API órdenes y proveedores, E2E eventos |

## Casos manuales para completar la verificación

Usá una instancia de QA separada con cuentas y datos descartables. Registrá navegador, ancho, rol, datos de entrada, resultado observado y evidencia. La tabla anterior indica qué verificaciones ya cubre la automatización.

| ID | Pasos | Resultado esperado |
| --- | --- | --- |
| M01 | En Chrome, Edge y Firefox, abrir Inicio y el catálogo en escritorio y móvil. Recorrer carrusel, menú, ayuda, cambio de tema y recarga. Combinar género, fecha, lugar, gratis y orden; limpiar y volver desde un detalle. | Controles operables, tema persistido, resultados acordes a los filtros, navegación utilizable sin recortes. |
| M02 | En alta y checkout, recorrer controles con Tab, Mayús+Tab, Enter y Espacio. Revisar etiquetas de filtros, errores, foco y favorito con lector de pantalla. | Se puede completar el flujo con teclado y se anuncian el nombre y estado de cada control. Revisar REG-04a/04b/08/09 si fallan. |
| M03 | En onboarding, retroceder y probar también saltar pasos. Editar avatar, portada, bio, géneros, vibra y redes. | El flujo permite retomar o terminar y los cambios persisten. La privacidad se configura por API y se verifica en E2E al abrir el perfil. |
| M04 | Como productor, crear y editar un show con selector nativo, autocomplete de sala, vista previa del mapa y lineup con perfil vinculado y artista libre. Abrir Cómo llegar y los perfiles desde el detalle. | La fecha, la ubicación y los artistas elegidos coinciden con el detalle. Cómo llegar abre la ubicación y los perfiles se resuelven correctamente. |
| M05 | Publicar como artista con tres imágenes, quitar una al editar y recargar el perfil y el feed. Probar un cuarto adjunto y un archivo superior a 3 MB. Ir a Seguidores/Siguiendo, buscar un usuario y quitar el seguimiento. | Se guardan los adjuntos seleccionados, los excesos se rechazan y las listas reflejan el seguimiento. |
| M06 | Guardar y borrar un favorito desde las vistas que ofrecen la acción. Publicar un comentario y comparar el botón de borrado como autor, otro fan y productor dueño. Compartir en un teléfono real. | El perfil refleja el favorito, los permisos de comentario se cumplen y la hoja nativa de compartir recibe la URL del evento. |
| M07 | Reservar una entrada paga en puerta y una gratuita. Comparar importe, estado, stock e historial entre detalle, comprobante y orden. Abrir el QR en otra pestaña con el titular y con otra cuenta. | Los datos coinciden y la orden solo se muestra al titular. Revisar REG-01/02 ante discrepancias. |
| M08 | Como productor, registrar reservas pendientes y ventas aprobadas de dos períodos, editar capacidad con entradas ya vendidas e intentar bajarla por debajo de lo vendido. Cancelar un evento que ya tiene órdenes. | Métricas e inventario coherentes con el período y el estado de cobro; el historial sigue consultable. Revisar REG-03/10/12 ante diferencias. |
| M09 | Con credenciales QA de Google, ingresar con una cuenta nueva y repetir con la misma cuenta; probar cancelación OAuth, correo ya registrado y cuenta suspendida. | La cuenta nueva completa onboarding; el reingreso conserva identidad y los rechazos se muestran en pantalla. |
| M10 | Con Checkout Pro sandbox y backend QA, recorrer aprobación, rechazo y pendiente con retorno a la app. Inspeccionar la orden y el stock después de cada notificación. | Cada estado concuerda con el proveedor y el stock solo se descuenta una vez al aprobar. El código actual habilita el webhook únicamente fuera de producción. |
| M11 | Con Cloudinary QA, subir portadas y adjuntos válidos, recargar en otra sesión y repetir una subida. Probar un rechazo de carga con credenciales de prueba inválidas. | Los archivos se sirven desde su URL y se informa el fallo; la edición previa permanece accesible. |

El QR bancario dinámico, la descarga de PDF, la recuperación de contraseña, los reembolsos y la validación de ingreso por un operador siguen como funcionalidades pendientes. El QR de la entrada abre el comprobante para su titular.
