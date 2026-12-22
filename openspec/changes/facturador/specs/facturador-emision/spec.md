# Spec Delta

## Purpose

Emisión de facturas electrónicas C a consumidor final ante ARCA por cada cobro del POS de Odoo hecho con un método asociado a un emisor, de forma manual o automática, sin duplicar comprobantes y dejando constancia en Odoo.

## ADDED Requirements

### Requirement: Pagos facturables
Un pago del POS de Odoo SHALL ser facturable cuando su método está asociado a un emisor, su monto es mayor a cero, no es un pago de cambio y su fecha es igual o posterior a la fecha de inicio configurada. Cada pago facturable SHALL facturarse por su propio monto, aunque la orden tenga otros pagos con otros métodos.

#### Scenario: Pago combinado
- **GIVEN** una orden de $100.000 pagada con $60.000 por "MP Vale - Ruta" (asociado a Vale) y $40.000 en efectivo (sin emisor)
- **WHEN** se factura la orden
- **THEN** se emite una sola factura de $60.000 con el CUIT de Vale

#### Scenario: Devolución
- **WHEN** un pago tiene monto negativo
- **THEN** no es facturable y no aparece en el Facturador

#### Scenario: Pago de cambio
- **WHEN** un pago está marcado en Odoo como cambio (`is_change`)
- **THEN** no es facturable

### Requirement: Estados de un pago facturable
Cada pago facturable SHALL tener uno de estos estados: Pendiente, Supera el tope (tope activo y monto mayor al tope), Debajo de la base (base activa y monto menor a la base), En proceso, Emitida, Error o Facturación omitida (el patrón decidió no facturarlo). Facturación omitida es distinto de Pendiente: el proceso automático no SHALL volver a tomarlo.

#### Scenario: Pago sobre el tope
- **GIVEN** el tope está activo en 500.000
- **WHEN** un pago facturable es de $650.000
- **THEN** su estado es "Supera el tope" y no se factura ni manual ni automáticamente

#### Scenario: Pago en el tope
- **WHEN** un pago facturable es exactamente de $500.000
- **THEN** es facturable (no supera el tope)

#### Scenario: Pago debajo de la base
- **GIVEN** la base está activa en 500.000
- **WHEN** un pago facturable es de $120.000
- **THEN** su estado es "Debajo de la base", el automático no lo factura y se puede facturar a mano

#### Scenario: Pago en la base
- **GIVEN** la base está activa en 500.000
- **WHEN** un pago facturable es exactamente de $500.000
- **THEN** el automático lo puede facturar

### Requirement: Contenido de la Factura C
La factura SHALL emitirse como Factura C (código 11), concepto Productos, a consumidor final sin identificar (documento tipo 99, número 0, condición frente al IVA consumidor final), en pesos, con importe total igual al monto del pago y sin IVA discriminado. La fecha del comprobante SHALL ser la que indique la configuración (fecha de emisión o fecha de la venta), salvo que la facturación manual elija otra.

#### Scenario: Factura emitida
- **WHEN** se emite la factura de un pago de $25.000
- **THEN** ARCA devuelve un CAE para una Factura C de $25.000 con el CUIT y el punto de venta del emisor del método

### Requirement: Un comprobante por pago
El sistema SHALL garantizar que un pago no se facture más de una vez, aunque se pida su facturación en simultáneo desde la pantalla y desde el proceso automático, o se pida de nuevo después de emitida.

#### Scenario: Doble pedido simultáneo
- **WHEN** el botón Facturar y el proceso automático intentan facturar el mismo pago a la vez
- **THEN** se emite una sola factura y el segundo intento termina sin emitir

#### Scenario: Pago ya emitido
- **WHEN** se pide facturar un pago en estado Emitida
- **THEN** el sistema responde que ya está facturado y no llama a ARCA

### Requirement: Numeración correlativa por emisor
El número de comprobante SHALL ser el último autorizado por ARCA para el CUIT, punto de venta y tipo, más uno. Las emisiones de un mismo emisor SHALL hacerse de a una, para que dos facturas no compitan por el mismo número.

#### Scenario: Dos pagos del mismo emisor
- **WHEN** se facturan dos pagos del mismo emisor en la misma corrida
- **THEN** reciben números consecutivos y ambos obtienen CAE

### Requirement: Recuperación ante fallas de emisión
Si la emisión se interrumpe después de pedir el CAE (corte de red, error al guardar), el sistema SHALL consultar a ARCA el comprobante antes de reintentar y, si fue autorizado, registrarlo sin emitir otro.

#### Scenario: CAE obtenido pero no guardado
- **GIVEN** ARCA autorizó la factura pero la app no llegó a guardar el resultado
- **WHEN** el pago se vuelve a procesar
- **THEN** el sistema encuentra el comprobante en ARCA, lo registra como Emitida y no emite una factura nueva

### Requirement: Rechazo de ARCA
Cuando ARCA rechaza la factura o responde con error, el pago SHALL quedar en estado Error con el código y el mensaje de ARCA visibles, y SHALL poder reintentarse.

#### Scenario: Factura rechazada
- **WHEN** ARCA responde con resultado rechazado y observaciones
- **THEN** el pago queda en Error mostrando los códigos y mensajes, y el botón Facturar permite reintentar

### Requirement: Datos del comprobante emitido
Por cada factura emitida el sistema SHALL guardar emisor, tipo, punto de venta, número, CAE, vencimiento del CAE informado por ARCA, fecha del comprobante, importe, pago y orden de Odoo, y quién la emitió (empleado o proceso automático).

#### Scenario: Consultar una factura emitida
- **WHEN** se consulta un pago en estado Emitida
- **THEN** se ven el número completo (punto de venta y número), el CAE y su vencimiento

### Requirement: Constancia en Odoo
Al emitir una factura, el sistema SHALL agregar a la nota interna de la orden del POS una línea con tipo, número, CAE y monto, sin borrar el contenido existente. Si escribir en Odoo falla, la factura SHALL quedar Emitida igual y el sistema SHALL reintentar la escritura más tarde.

#### Scenario: Nota agregada
- **WHEN** se emite la factura del pago de una orden
- **THEN** la nota interna de la orden suma una línea como "Factura C 0003-00000125 · CAE 75123456789012 · $25.000,00"

#### Scenario: Odoo no disponible al emitir
- **WHEN** la factura obtiene CAE pero Odoo no responde al escribir la nota
- **THEN** el pago queda Emitida y la nota se escribe en una corrida posterior

### Requirement: Facturación manual
Un `ADMIN` SHALL poder facturar un pago individual desde el Facturador, sin esperar las horas configuradas y aunque la facturación automática esté pausada, siempre que el pago esté Pendiente, en Error o en Facturación omitida y su emisor esté activo.

#### Scenario: Facturar antes de las 72 horas
- **WHEN** el `ADMIN` pulsa Facturar en un pago Pendiente cobrado hace 2 horas
- **THEN** se emite la factura y se muestra la notificación verde con el número

#### Scenario: Facturar un pago omitido
- **WHEN** el `ADMIN` pulsa Facturar en un pago en "Facturación omitida"
- **THEN** se emite la factura como en cualquier facturación manual

#### Scenario: Facturar con otra fecha
- **WHEN** el `ADMIN` elige el 19/12 en el diálogo de confirmación y confirma
- **THEN** la factura sale con fecha 19/12, sin importar la configuración

#### Scenario: Fecha rechazada por ARCA
- **WHEN** ARCA rechaza la fecha elegida (por ejemplo, fuera de la ventana permitida o anterior a la última factura del punto de venta)
- **THEN** se muestra la notificación roja con el mensaje de ARCA, el pago queda en Error y se puede reintentar con otra fecha

#### Scenario: Error al facturar manualmente
- **WHEN** ARCA rechaza la factura pedida con el botón
- **THEN** se muestra la notificación roja con el mensaje de ARCA y el pago queda en Error

### Requirement: Facturación automática
Un proceso periódico SHALL tomar los pagos Pendientes de los monotributistas con la facturación automática activa, con más de las horas de espera, del más antiguo al más nuevo, y facturarlos u omitirlos según el patrón. Los pagos en Error u omitidos no SHALL reintentarse solos. El proceso SHALL correr dentro de la app, sin exponer un endpoint, con una frecuencia configurable que por defecto SHALL ser cada 12 horas.

#### Scenario: Pago cumple el plazo
- **GIVEN** la facturación automática está activa con 72 horas
- **WHEN** corre el proceso y hay un pago Pendiente cobrado hace 73 horas
- **THEN** el proceso emite su factura

#### Scenario: Pago omitido por el patrón
- **GIVEN** un pago quedó en "Facturación omitida" en una corrida
- **WHEN** corre el proceso de nuevo
- **THEN** ese pago no se factura ni ocupa un lugar del ciclo

#### Scenario: Pago dentro del plazo
- **WHEN** corre el proceso y el pago se cobró hace 70 horas
- **THEN** no se factura en esa corrida

#### Scenario: Frecuencia por defecto
- **WHEN** la tarea programada está habilitada y no se configuró otra frecuencia
- **THEN** el proceso corre a las 0:00 y a las 12:00, hora argentina

### Requirement: Autenticación con ARCA por emisor
Cada emisor SHALL autenticarse ante ARCA con su propio certificado y en el entorno configurado. El ticket de acceso SHALL reutilizarse mientras esté vigente.

#### Scenario: Dos emisores
- **WHEN** se facturan pagos de Vale y de Maxi en la misma corrida
- **THEN** cada factura se firma con el certificado de su emisor y se emite con su CUIT

#### Scenario: Certificado vencido
- **WHEN** el certificado del emisor está vencido o ARCA rechaza la autenticación
- **THEN** sus pagos quedan en Error con el motivo, y los de otros emisores se siguen facturando
