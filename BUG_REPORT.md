# Defectos reproducidos en VOY Project

2 de diciembre de 2026 · `77156fc` · Chromium integrado · instancia QA aislada. Las citas son transcripciones de pantalla, consola o resultados de lectura de la API y MongoDB. Las referencias de orden identifican registros ficticios.

Los [tickets de QA](TICKETS_QA.md) registran el orden de corrección, los cambios y las pruebas que verifican el cierre.

## BUG-01 · Una orden QR pendiente confirma la compra, agota stock y difiere en importe

**Severidad:** crítica · **Prioridad:** P1.

**Pasos**

1. Crear un evento futuro de $1.000 con capacidad de 5 entradas. Ingresar con un fan, seleccionar 5 entradas y completar los datos.
2. Elegir `Pago por QR` y pulsar `CONFIRMAR COMPRA`.
3. Consultar el comprobante, volver al detalle y contrastar el resultado con la orden generada.

**Esperado.** El método entrega el QR bancario anunciado y la orden distingue reserva pendiente de pago acreditado. La disponibilidad responde a la política de reserva y el importe coincide con el presentado al comprador.

**Obtenido.** Se abrió directamente una entrada digital con un QR para mostrar en puerta. La compra quedó confirmada en pantalla, el detalle pasó a `AGOTADO` y la orden persistió pendiente sin ID de pago.

**Evidencia.** `VOY-19833`, `COMPRA CONFIRMADA`, cinco entradas y `TOTAL $ 5.500`. MongoDB registró `metodoPago: transferencia`, `estadoPago: PENDIENTE`, `total: 5000` y ausencia de `mpPaymentId`.

**Variante reproducida.** Una reserva con `Pago en Puerta` por una entrada de Avant-Garde mostró `TOTAL $ 6.600` y el registro `VOY-84740` persistió `total: 6000`. La discrepancia del cargo ocurre en ambos métodos directos probados.

## BUG-02 · El enlace del QR abre un comprobante con datos genéricos

**Severidad:** alta · **Prioridad:** P1.

**Pasos**

1. Con un fan, reservar una entrada gratuita a Festival MAP mediante `Pago en Puerta`.
2. Abrir en otra pestaña del mismo navegador el destino asociado al número del comprobante. En esta ejecución fue `/compra/confirmacion?orderId=VOY-26451`.

**Esperado.** La vista recupera la orden y muestra sus datos, o comunica que no puede verificarla.

**Obtenido.** Mostró `COMPRA CONFIRMADA • VOY-26451` y datos genéricos en una pestaña nueva con sesión activa.

**Evidencia.** La confirmación original identificó Festival MAP y al titular ficticio. La nueva pestaña mostró `Evento VOY Project` y `Fecha por confirmar`. La orden y su evento seguían en MongoDB. El componente construye el destino con el número `VOY-…` y la carga por `orderId` espera un identificador de 24 caracteres.

## BUG-03 · Cancelar borra un evento con órdenes asociadas

**Severidad:** crítica · **Prioridad:** P1.

**Pasos**

1. Crear un evento ficticio, generar una orden de prueba y comprobar que figura en `MIS ENTRADAS`.
2. Como productor titular, abrir el panel y ejecutar `Cancelar` sobre ese evento, aceptando la confirmación de la aplicación.
3. Volver a abrir el detalle y comprobar la orden.

**Esperado.** El evento conserva su historial con estado cancelado, se impide la venta y la orden conserva su asociación con el evento.

**Obtenido.** El panel informó `EVENTO ELIMINADO EXITOSAMENTE.` y retiró la tarjeta. La URL pública devolvió un estado de evento inexistente. La orden conservó una referencia al documento eliminado.

**Evidencia.** `/events/6b0faa87daa07dfd2bff96ca` mostró `Evento no encontrado` y la API devolvió 404. `VOY-19833` seguía en MongoDB y su evento ya no existía. El panel llama al borrado desde el botón `Cancelar`.

## BUG-04 · El teclado omite la selección de rol y de método de pago

**Severidad:** alta · **Prioridad:** P1.

**Pasos**

1. Abrir `/register` como visitante. Situar el foco en el logo y pulsar Tab.
2. En una sesión con checkout abierto en pago, situar el foco en `Volver atrás` de la cabecera y recorrer con Tab.

**Esperado.** Se puede enfocar y activar cada opción de ambos flujos, y la tecnología asistiva anuncia su estado.

**Obtenido.** En registro el foco saltó a `Iniciá sesión`. En pago saltó de la cabecera a `VOLVER` y luego salió de los controles sin alcanzar las opciones. `CONFIRMAR COMPRA` siguió deshabilitado.

**Evidencia.** El DOM presentó las opciones de rol como encabezados dentro de `div` sin rol ni `tabindex`, y los tres medios de pago como texto genérico. Las opciones respondieron al puntero.

## BUG-05 · El login pierde el destino de compra

**Severidad:** media · **Prioridad:** P2.

**Pasos.** Como visitante, abrir Festival MAP y pulsar `COMPRAR ENTRADA`. Completar el ingreso con una cuenta fan válida.

**Esperado.** Retomar el checkout del evento que inició el ingreso.

**Obtenido.** El navegador terminó en `/` y mostró `WELCOME TO THE POGO`. Hubo que volver a abrir el evento y pulsar comprar de nuevo.

## BUG-06 · El checkout guarda un DNI de tres dígitos

**Severidad:** media · **Prioridad:** P2.

**Pasos.** Seleccionar entradas, completar nombre, apellido y correo ficticios, ingresar `123` en DNI y pulsar `CONTINUAR AL PAGO`. Completar con la opción QR del entorno aislado.

**Esperado.** El formulario rechaza un documento incompleto y muestra una indicación para corregirlo.

**Obtenido.** Se abrió `MÉTODO DE PAGO` y la orden se generó. En MongoDB, el DNI de `VOY-19833` tenía tres caracteres.

## BUG-07 · Una ruta inexistente deja una pantalla sin salida

**Severidad:** media · **Prioridad:** P2.

**Pasos.** Abrir `/ruta-inexistente-qa` en la aplicación.

**Esperado.** Se informa que la página no existe y se ofrece volver a Inicio o al catálogo.

**Obtenido.** La ruta conservó su URL y el DOM quedó vacío. La consola registró `No routes matched location "/ruta-inexistente-qa"`.

## BUG-08 · El favorito activo se anuncia como una acción de guardado

**Severidad:** baja · **Prioridad:** P3.

**Pasos.** Guardar Festival MAP con una cuenta fan. Confirmar que aparece en `EVENTOS GUARDADOS` y volver a abrir el detalle.

**Esperado.** Se anuncia que el botón está activo o que la acción disponible es quitar el favorito.

**Obtenido.** El botón se leyó como `Guardar en favoritos` sin estado accesible, mientras el mismo evento seguía en el perfil. El estado visual se gestiona con una clase CSS.

## BUG-09 · Los filtros del catálogo carecen de nombre accesible

**Severidad:** baja · **Prioridad:** P3.

**Pasos.** Abrir `/events` e inspeccionar los nombres de los selectores Lugar, Fecha, Género, Precio máximo y Orden.

**Esperado.** Cada selector tiene un nombre accesible que coincide con su etiqueta visible.

**Obtenido.** Se observaron cinco `combobox` sin nombre. La inspección del DOM devolvió `labels: 0`, `aria-label: null` e `id` vacío en cada `select`.

## BUG-10 · Las métricas del productor contabilizan reservas pendientes como ventas

**Severidad:** alta · **Prioridad:** P2.

**Pasos.** Abrir el panel de Oskar y registrar los indicadores. Como fan, reservar una entrada en puerta de $6.000 para Avant-Garde Underground Night. Volver al panel como productor.

**Esperado.** Una reserva pendiente figura como reserva y conserva su importe correcto. Las métricas de ventas e ingresos reflejan operaciones acreditadas.

**Obtenido.** `TICKETS VENDIDOS (MES)` subió de `1` a `2` e `INGRESOS TOTALES` pasó de `$ 0` a `$ 6`. La tarjeta del evento mostró `Precio: $ 6.000`.

**Evidencia.** `VOY-84740` quedó en MongoDB con `estadoPago: PENDIENTE`, `total: 6000` y sin ID de pago. El stock pasó de `90` a `89`. El panel obtiene ambos indicadores de la diferencia entre capacidad y stock, e interpreta `6.000` como `6` al tratar el precio formateado.

## BUG-11 · El filtro de fecha incluye eventos de días anteriores

**Severidad:** media · **Prioridad:** P2.

**Pasos.** Crear eventos futuros en dos días distintos. Consultar la API de eventos con el parámetro `fecha` del segundo día.

**Esperado.** Se devuelve solamente el evento publicado para ese día.

**Obtenido.** REG-11 pidió el día de `Show Gratis QA` y también recibió `Festival QA` y `Show Agotado QA`. El límite inferior fijado al día actual sobrescribía el inicio de la fecha solicitada.

## BUG-12 · Dos reservas pueden consumir la última entrada

**Severidad:** crítica · **Prioridad:** P1.

**Pasos.** Dejar un evento de QA con una entrada en stock. Hacer que dos cuentas distintas envíen simultáneamente una reserva en puerta de una entrada.

**Esperado.** Se crea una sola orden y el stock queda en cero.

**Obtenido.** REG-12 recibió dos respuestas HTTP 201. El stock final fue −1. La comprobación de stock, la creación de la orden y el descuento se ejecutaban como operaciones independientes.
