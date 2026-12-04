# Cobertura funcional de VOY Project

Auditoría del 2 de diciembre de 2026 sobre el commit `77156fc`. **PASS** indica resultado observado conforme en el escenario indicado. **FAIL** indica un defecto observado. **BLOCKED** indica una dependencia que impidió avanzar. **NOT IMPLEMENTED** indica que la operación anunciada carece del comportamiento descrito en la versión recorrida. **NOT TESTED** indica un escenario pendiente de verificación funcional.

## Visita, autenticación y alta

| ID | Funcionalidad y escenario | Estado | Evidencia observada |
| --- | --- | --- | --- |
| F01 | Inicio público y navegación al catálogo | PASS | Inicio mostró cartelera y `VER TODOS LOS EVENTOS` abrió `/events`. |
| F02 | Búsqueda positiva y sin coincidencias | PASS | `Festival MAP` devolvió 1 show y `sin-coincidencia-qa-27182` devolvió 0. |
| F03 | Precio gratis y orden de mayor precio | PASS | Gratis mostró solo Festival MAP. Mayor precio ordenó Avant-Garde antes del gratuito. |
| F04 | Detalle y enlaces a artistas | PASS | Festival MAP mostró programación, lugar, comentarios, artistas y CTA de compra. |
| F05 | Visitar una ruta inexistente | FAIL | DOM sin contenido y advertencia de React Router. BUG-07. |
| F06 | Inicio de sesión negativo y positivo | PASS | Una clave incorrecta mostró error. Las tres cuentas demo ingresaron y mostraron opciones de su rol. |
| F07 | Cierre de sesión | PASS | Tras cerrarla se mostró `ACCEDER`. Una ruta protegida pidió ingreso. |
| F08 | Alta de fan y onboarding | PASS | Contraseñas distintas rechazadas. Alta correcta, bio, género y vibra guardados y visibles en el perfil. |
| F09 | Alta de artista | PASS | Abrió su propio perfil en Publicaciones y mostró rol ARTISTA. |
| F10 | Alta de productor | PASS | Abrió el panel del nuevo productor y mostró el estado sin eventos propios. |
| F11 | Selección de rol solo con teclado | FAIL | Tab saltó del logo a `Iniciá sesión`. BUG-04. |
| F12 | Acceso con Google | BLOCKED | La instancia carecía de credenciales QA válidas. El botón se mostró y GSI registró configuración inválida durante el ingreso. |
| F13 | Expiración de sesión y recuperación de clave | NOT TESTED | Sin recorrido de esas variantes en el navegador. |
| F51 | Registro con correo duplicado | PASS | La UI indicó `Este email ya está registrado`. MongoDB conservó una sola cuenta para esa dirección. |

## Fan y funciones sociales

| ID | Funcionalidad y escenario | Estado | Evidencia observada |
| --- | --- | --- | --- |
| F14 | Proteger el panel con visitante y con cuenta fan | PASS | Visitante llegó a `/login`. Fan volvió a Inicio. |
| F15 | Editar la bio del perfil | PASS | Se leyó el texto QA al recargar y se corroboró en MongoDB. |
| F16 | Guardar evento y recuperar en el perfil | PASS | Festival MAP siguió visible en `EVENTOS GUARDADOS` tras recargar y cambiar de pantalla. |
| F17 | Estado accesible del corazón guardado | FAIL | El evento persistido se leyó como `Guardar en favoritos` sin estado anunciado. BUG-08. |
| F18 | Comentario vacío y publicación de comentario | PASS | Botón deshabilitado con campo vacío. El comentario ficticio persistió tras recargar. |
| F19 | Explorar artistas y abrir perfil público | PASS | Se leyó la publicación de Lacrifagia en la exploración y se abrió su perfil. |
| F20 | Seguir y dejar de seguir al artista | PASS | `Dejar de seguir` persistió tras recargar. Al revertir volvió `Seguir usuario`. |
| F21 | Reaccionar y quitar reacción | PASS | Corazón `1` y estado pulsado tras recargar. Volvió a `0` al retirar. |
| F22 | Edición avanzada de perfil, visibilidad y listas sociales | NOT TESTED | Quedaron pendientes imágenes, preferencias de visibilidad, alias duplicado y recorrido de listas dedicadas. |
| F23 | Borrar comentario, quitar favorito y compartir evento | NOT TESTED | Operaciones no recorridas en esta ejecución. |

## Compra y entradas

| ID | Funcionalidad y escenario | Estado | Evidencia observada |
| --- | --- | --- | --- |
| F24 | Comprar como visitante y retomar tras ingresar | FAIL | El botón llevó al login y el ingreso terminó en `/`. BUG-05. |
| F25 | Cantidad mínima, máximo de cinco y desglose de precio | PASS | Botón menos deshabilitado en 1 y más deshabilitado en 5. Para cinco entradas de $1.000, la UI calculó $5.500 con cargo. |
| F26 | Validación de formulario sin datos | PASS | `CONTINUAR AL PAGO` deshabilitado con campos vacíos. |
| F27 | Validación de DNI de tres dígitos | FAIL | Llegó al pago y persistió en la orden. BUG-06. |
| F28 | Crear una reserva gratuita en puerta | PASS | Comprobante `VOY-26451` de $0, orden pendiente en MongoDB y stock de 300 a 299. |
| F29 | QR de pago bancario dinámico | NOT IMPLEMENTED | La opción anunció un QR para pagar y la operación creó una orden directa. El QR mostrado correspondía a la entrada. BUG-01. |
| F30 | Coherencia del estado, cargo y stock de la orden QR | FAIL | `VOY-19833` pendiente y $5.000 en MongoDB, con comprobante de compra confirmada por $5.500 y cinco entradas descontadas. BUG-01. |
| F31 | Reabrir el enlace QR en otra pestaña | FAIL | `VOY-26451` mostró una confirmación genérica aun con el evento conservado y la sesión activa. BUG-02. |
| F32 | Recargar confirmación en la misma pestaña y ver Mis entradas | PASS | `VOY-19833` persistió en la misma pestaña tras recargar y el evento apareció en `MIS ENTRADAS` antes de la cancelación. |
| F33 | Agotamiento en el detalle público | PASS | Con cinco entradas consumidas, el detalle mostró `AGOTADO` y deshabilitó su CTA. |
| F34 | Seleccionar método de pago con teclado | FAIL | Tab omitió los tres métodos y el botón de confirmación quedó deshabilitado. BUG-04. |
| F35 | Checkout Pro, retorno y webhook | BLOCKED | Preferencia devolvió 503 por falta de token QA. Sin ejecución de cobro, retorno externo ni webhook. |
| F36 | Reembolso y control de ingreso | NOT TESTED | Sin validación por operador en puerta ni reversión de pago. |
| F52 | Reserva paga en puerta y consistencia del importe | FAIL | La reserva `VOY-84740` se creó y descontó una entrada. La UI mostró $6.600 y MongoDB registró $6.000. BUG-01. |

## Productor, artista y escenarios transversales

| ID | Funcionalidad y escenario | Estado | Evidencia observada |
| --- | --- | --- | --- |
| F37 | Crear evento y validar obligatorios | PASS | Los campos vacíos mostraron errores. El evento ficticio completo quedó en el panel. Fecha y hora se ingresaron con controles de teclado al ajustar el valor del selector nativo. |
| F38 | Editar evento y publicarlo actualizado | PASS | El detalle público mostró el texto editado después de guardar y volver a abrir. |
| F39 | Pausar, consultar detalle y reactivar | PASS | Tras la pausa, el detalle mostró `PAUSADO`. El panel conservó `Reactivar` al volver a entrar y confirmó la reactivación. |
| F40 | Cancelar evento con órdenes | FAIL | `Cancelar` eliminó el evento y dejó una orden con referencia sin documento. BUG-03. |
| F41 | Crear publicación: vacía y con texto | PASS | Vacía devolvió un mensaje de validación. La publicación con texto persistió tras recargar. |
| F42 | Editar publicación y verla desde otra cuenta | PASS | El texto editado persistió y fue visible para el fan. |
| F43 | Agenda del artista | PASS | Lacrifagia mostró ausencia de fechas futuras y eventos en el historial. |
| F44 | Nombres accesibles de los filtros del catálogo | FAIL | Los cinco `select` carecen de nombre accesible. BUG-09. |
| F45 | Catálogo al ancho observado de 488 px | PASS | Ancho del contenido 488 px, sin desborde horizontal y ambas portadas cargadas. |
| F46 | Borrar publicación, adjuntos y límites de carga | NOT TESTED | Se probaron publicaciones de texto y evento sin flyer nuevo. |
| F47 | Carga de imágenes a Cloudinary | BLOCKED | Servicio sin credenciales en la instancia QA. |
| F48 | Gestión cruzada entre productores y acciones administrativas | NOT TESTED | Acceso al panel por rol verificado. Permisos sobre recursos ajenos y rol API `admin` pendientes. |
| F49 | Métricas por período y variantes de inventario | NOT TESTED | Quedaron pendientes el corte histórico por fecha, el stock concurrente y la edición de capacidad con ventas. |
| F50 | Combinaciones restantes de catálogo y navegación | NOT TESTED | Pendientes fecha, lugar, género, paginación o feed por seguimiento, mapa, tema y más tamaños y navegadores. |
| F53 | Métricas del productor ante una reserva pendiente | FAIL | El contador mensual subió de 1 a 2 y los ingresos pasaron de $0 a $6 tras reservar una entrada a $6.000 sin cobrarla. BUG-10. |
