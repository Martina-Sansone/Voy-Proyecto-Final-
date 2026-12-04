# Auditoría manual de VOY Project

**Fecha:** 2 de diciembre de 2026 · **Versión:** `77156fc` · **Dictamen:** **requiere correcciones antes de la presentación integral**.

La búsqueda de eventos, el alta en los tres roles, la gestión de eventos y la interacción con artistas funcionaron en los recorridos probados. El flujo de entradas tiene bloqueantes. Una orden QR pendiente emitió un comprobante de compra y agotó el stock. El enlace del QR abrió una confirmación con datos genéricos. El panel permitió eliminar el evento y la orden quedó sin un evento asociado.

La matriz registra **53 escenarios** y **10 defectos únicos**. Un defecto puede afectar más de un escenario.

| PASS | FAIL | BLOCKED | NOT IMPLEMENTED | NOT TESTED |
| --- | --- | --- | --- | --- |
| 29 | 12 | 3 | 1 | 8 |

## Prioridades para la presentación

| Prioridad | Hallazgos | Condición de aceptación |
| --- | --- | --- |
| P1 | BUG-01 y BUG-02 | La orden, el importe, el estado de pago y la disponibilidad coinciden con el comprobante. El QR abre un comprobante verificable con los datos reales de esa orden. |
| P1 | BUG-03 | Cancelar conserva el historial del evento y de las órdenes existentes e impide nuevas ventas. |
| P1 | BUG-04 | Una persona que navega con teclado puede elegir su rol, seleccionar un método de pago y continuar. |
| P1 | Mercado Pago · BLOCKED | Completar un pago de prueba y comprobar estado de la orden, notificación del proveedor, stock y recuperación del comprobante. |
| P2 | BUG-05 a BUG-07 | El ingreso retoma la compra, el documento del comprador se valida y las rutas inexistentes ofrecen una salida. |
| P2 | BUG-10 | El panel distingue reservas pendientes de ventas acreditadas y calcula los importes con valores numéricos. |
| P3 | BUG-08 y BUG-09 | El estado de favoritos y los filtros se anuncian con nombres accesibles. |

## Alcance y método

- Repositorio integrado `Proyecto Final VOY`, con Vite en `127.0.0.1:5188`, Express en `127.0.0.1:5018` y una instancia MongoDB QA separada en `127.0.0.1:27182`. La base se inicializó con el seed local en un directorio nuevo y aislado. Las integraciones con credenciales externas quedaron fuera del entorno.
- Ejecución manual en navegador Chromium integrado, con mouse, teclado, inspección del DOM de accesibilidad y consola. El área de contenido observada era de 488 px de ancho. Se complementó con consultas HTTP de lectura y consultas MongoDB de lectura sobre las órdenes creadas en la interfaz.
- Roles recorridos: visitante, fan, productor y artista. `admin` figura como rol admitido por parte de la API y quedó sin recorrido de UI ni cuenta de prueba. Se usaron cuentas de demostración y altas con direcciones `example.invalid`.
- Las escrituras de prueba se hicieron sobre la instancia aislada. Los cuatro informes son los únicos entregables versionables de la auditoría. Se dejó el estado de prueba en `.runtime/qa-20261202/db` para conservar la evidencia.
- La cobertura es por escenario. El estado de cada variante está en la matriz. Mercado Pago, Google y Cloudinary requieren entornos de prueba habilitados. Faltan pruebas de navegadores adicionales, concurrencia, perfiles de carga y variantes identificadas en la matriz.

## Informes relacionados

- [Cobertura funcional](FUNCTIONAL_COVERAGE.md)
- [Defectos y evidencia](BUG_REPORT.md)
- [Integración, consola, seguridad, rendimiento y accesibilidad](TECHNICAL_REPORT.md)
