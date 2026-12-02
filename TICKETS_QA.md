# Tickets de QA de VOY

## Orden de corrección

La [auditoría original](BUG_REPORT.md) conserva la evidencia previa a los cambios. Esta tabla sigue las regresiones de la [suite](SUITE_PRUEBAS.md). Hay 12 tickets y 13 casos, porque la selección con teclado se prueba en registro y en pago.

| Orden | Ticket | Prioridad | Evidencia | Criterios de aceptación |
| --- | --- | --- | --- | --- |
| 1 | BUG-12 · Sobreventa concurrente | P1 | REG-12 obtuvo dos HTTP 201 y dejó el stock en −1. | Una sola reserva consume la última entrada. Stock y orden se escriben juntos. Un fallo de persistencia conserva el stock. Cambiar la capacidad conserva las entradas comprometidas. |
| 2 | BUG-03 · Cancelación borra el evento | P1 | El panel enviaba DELETE y dejaba órdenes huérfanas. | El panel marca el evento como cancelado, cierra ventas y mantiene el historial. La API protege eventos con órdenes ante un borrado directo. |
| 3 | BUG-01 · Reserva, importe y QR | P1 | La UI confirmó una orden pendiente y mostró $5.500 frente a $5.000 en la base. | El servidor calcula y registra el importe con el cargo. La UI refleja el estado de la orden. La transferencia en puerta describe el pago real disponible. |
| 4 | BUG-02 · Comprobante no recuperable | P1 | Un enlace VOY válido renderizaba datos genéricos. | El titular accede con el número VOY o el ID de la orden. Un enlace ausente, inválido o de otra cuenta muestra un estado explícito. |
| 5 | BUG-04 · Teclado en registro y pago | P1 | Tab saltaba todas las tarjetas de ambos pasos. | Cada opción se enfoca y se activa con teclado. La selección de pago se anuncia. |
| 6 | BUG-10 · Ventas e ingresos inflados | P2 | Una reserva sumó tickets y el precio de $6.000 se interpretó como $6. | Los tickets del mes y los ingresos provienen de importes numéricos de órdenes acreditadas de eventos propios. |
| 7 | BUG-05 · Destino de compra perdido | P2 | Ingresar desde el checkout enviaba al inicio. | El ingreso conserva la ruta del checkout y la consulta del comprobante. |
| 8 | BUG-06 · DNI incompleto | P2 | Se aceptó y guardó un DNI de tres dígitos. | Interfaz y API exigen 7 u 8 dígitos. Se aceptan DNI escritos con puntos y se guardan como dígitos. |
| 9 | BUG-11 · Fecha incorrecta en la API | P2 | Pedir un día futuro incluyó eventos anteriores. | La API combina el día exacto con el límite de fecha vigente en Buenos Aires. |
| 10 | BUG-07 · Pantalla vacía en ruta inexistente | P2 | La aplicación dejó el DOM sin contenido. | Se muestra una página con accesos a Inicio y Eventos. |
| 11 | BUG-08 · Favorito sin estado accesible | P3 | El botón activo conservaba la misma etiqueta y carecía de estado. | El botón conserva su nombre y actualiza `aria-pressed` al guardar y quitar. |
| 12 | BUG-09 · Filtros sin nombre accesible | P3 | Cinco selectores carecían de nombre en accesibilidad. | Lugar, Fecha, Género, Precio máximo y Orden se asocian a etiquetas visibles. |

## Seguimiento

Los hallazgos de la auditoría corresponden al commit `77156fc`. Los 12 tickets de la tabla se corrigieron y pasaron sus pruebas el 2 de diciembre de 2026.

| Ticket | Cambio implementado | Verificación |
| --- | --- | --- |
| BUG-12 | La escritura de stock y orden se confirma en una transacción. La edición de capacidad resta las entradas comprometidas. Mercado Pago sandbox actualiza pago y stock juntos y preserva la primera aprobación al recibir notificaciones repetidas. | REG-12, fallo de guardado, edición de capacidad y aprobaciones concurrentes. |
| BUG-03 | El panel usa la acción de cancelación y mantiene la tarjeta. El borrado por API devuelve HTTP 409 si hay órdenes y el evento cancelado no se reactiva. | REG-03, borrado con órdenes y venta cerrada tras cancelar. |
| BUG-01 | El servidor deriva subtotal e importe del precio del evento y aplica el cargo anunciado. El checkout ofrece transferencia en puerta con instrucciones de reserva y el comprobante usa el estado persistido. | REG-01, pago gratuito, pago en puerta, transferencia y preferencia sandbox. |
| BUG-02 | El QR y el historial abren la orden desde su número VOY. La API mantiene el acceso por ID y admite números de cinco dígitos históricos, con consulta limitada al titular. | REG-02, orden ajena, enlace desde historial y número histórico. |
| BUG-04 | Registro y pago usan botones nativos con foco visible. El método elegido expone `aria-pressed`. | REG-04a y REG-04b en Electron. |
| BUG-10 | El panel usa un resumen de órdenes acreditadas. Las entradas del mes se calculan con el mes de Buenos Aires y los ingresos suman los importes acreditados de todo el historial propio. La ocupación se muestra por separado. | REG-10, datos de dos períodos y acceso de otro productor. |
| BUG-05 | El guardado del destino conserva ruta, consulta y fragmento para retomarlos después del login. El alta y el onboarding propagan el destino si fueron iniciados desde allí. | REG-05 y flujos base de login, registro y onboarding. |
| BUG-06 | El formulario y las dos rutas de compra validan DNI de 7 u 8 dígitos y normalizan los puntos. | REG-06, DNI inválido en ambas API y DNI formateado válido. |
| BUG-11 | El límite inferior combina el día solicitado con el inicio del día local. Se mantiene el límite superior del día filtrado. | REG-11 con una fecha futura y otra pasada. |
| BUG-07 | La ruta comodín presenta un mensaje de página inexistente con enlaces internos. | REG-07. |
| BUG-08 | El botón mantiene su etiqueta y actualiza `aria-pressed` en ambos sentidos. | REG-08 al guardar y quitar. |
| BUG-09 | Cada filtro tiene una etiqueta HTML asociada por un identificador único. | REG-09 en los cinco selectores. |

## Cambios operativos

- `npm run dev` configura MongoDB local como un replica set de un nodo sobre `.runtime/mongodb`. La conexión de Atlas sigue con su URI habitual. Si se usa un MongoDB independiente del script, el servidor de base de datos debe admitir transacciones.
- El cargo para órdenes nuevas es del 10 %, redondeado a pesos, y se registra dentro del importe total. Los comprobantes históricos muestran el total que se guardó originalmente. Una reserva en puerta sigue ocupando stock y deja el estado de pago pendiente.
- La referencia de las órdenes nuevas usa el ID interno y las referencias anteriores siguen funcionando. Las correcciones operan sobre datos existentes sin reescribir órdenes. Las órdenes que ya habían perdido su evento quedan como casos históricos por revisar.
- Si Mercado Pago sandbox acredita un pago y el evento está cancelado o agotado, la orden queda en revisión y el stock no baja de cero. La verificación con el proveedor se ejecutó con respuestas simuladas. El QR bancario dinámico queda como integración pendiente y el QR actual abre el comprobante. Los reembolsos en el proveedor siguen pendientes.

## Resultado de la verificación

| Comprobación | Resultado |
| --- | --- |
| `npm run test:all` | 81 aprobadas. 51 de backend, incluidas 4 de proveedores, y 30 de navegador en Electron. Las 13 regresiones quedaron activas por defecto. |
| `npm run build` | Compilación de frontend aprobada. |
| Conversión de MongoDB en una carpeta temporal | Se recuperó un registro escrito en una instancia standalone, se ejecutó una transacción y se comprobó la persistencia tras reiniciar el replica set. |
