# Spec Delta

## Purpose

Comportamiento común de las tablas de listado de la app: orden por columna, indicador de orden, alineación de números, estado vacío y aspecto según el tema, para que todas las pantallas que las adoptan se usen igual.

## ADDED Requirements

### Requirement: Orden por cualquier columna
En una tabla de listado, el usuario SHALL poder ordenar por cualquier columna haciendo click en su encabezado. Las únicas columnas no ordenables SHALL ser las de casillas de selección y las de botones de acción.

#### Scenario: Ordenar por una columna
- **WHEN** el usuario hace click en el encabezado "Monto"
- **THEN** las filas quedan ordenadas por monto de menor a mayor

#### Scenario: Invertir el orden
- **GIVEN** la tabla está ordenada por "Monto" de menor a mayor
- **WHEN** el usuario vuelve a hacer click en "Monto"
- **THEN** las filas quedan ordenadas de mayor a menor

#### Scenario: Cambiar de columna
- **GIVEN** la tabla está ordenada por "Monto" de mayor a menor
- **WHEN** el usuario hace click en "Cliente"
- **THEN** las filas quedan ordenadas por cliente de la A a la Z

#### Scenario: Columna de acciones
- **WHEN** el usuario hace click en el encabezado de la columna del botón Facturar
- **THEN** el orden no cambia y el encabezado no se muestra como ordenable

### Requirement: Indicador de orden
El encabezado de la columna por la que está ordenada la tabla SHALL mostrarse destacado y con una flecha que indique el sentido. Las tecnologías de asistencia SHALL recibir el sentido del orden del encabezado.

#### Scenario: Columna activa
- **WHEN** la tabla está ordenada por "Fecha" de mayor a menor
- **THEN** el encabezado "Fecha" se ve destacado con una flecha hacia abajo y anuncia el orden descendente

### Requirement: Comparación de valores al ordenar
El orden SHALL comparar los números como números, las fechas como fechas y los textos sin distinguir mayúsculas ni acentos, según el idioma español. Las celdas vacías SHALL quedar al final en cualquiera de los dos sentidos.

#### Scenario: Números
- **WHEN** se ordena por monto de menor a mayor una lista con 9.000, 80.000 y 500
- **THEN** el orden es 500, 9.000, 80.000

#### Scenario: Textos con acentos y mayúsculas
- **WHEN** se ordena por nombre una lista con "Ávila", "alvarez" y "Benítez"
- **THEN** el orden es "alvarez", "Ávila", "Benítez"

#### Scenario: Celdas vacías
- **WHEN** se ordena por cliente una lista donde algunos pagos no tienen cliente
- **THEN** los pagos sin cliente quedan al final, tanto en orden ascendente como descendente

### Requirement: Orden de listados paginados
En un listado paginado, el orden SHALL aplicarse sobre todos los resultados del filtro y no solo sobre la página visible. Cambiar el orden SHALL volver a la primera página.

#### Scenario: Ordenar con varias páginas
- **GIVEN** el filtro devuelve 120 pagos en 3 páginas
- **WHEN** el usuario ordena por monto de mayor a menor
- **THEN** la primera página muestra los pagos de mayor monto de los 120, no solo los de la página que estaba viendo

#### Scenario: Volver a la primera página
- **GIVEN** el usuario está en la página 3
- **WHEN** cambia el orden
- **THEN** pasa a la página 1

### Requirement: Presentación común
Las tablas de listado SHALL compartir el mismo aspecto, que sale del tema configurado en Configuración → Estilos. Los números SHALL alinearse a la derecha con la fuente de números, las filas SHALL resaltarse al pasar el mouse y, si la tabla no entra en el ancho de la pantalla, SHALL desplazarse horizontalmente sin desarmar la página.

#### Scenario: Cambio de tema
- **WHEN** el admin cambia el color del texto atenuado en Configuración → Estilos
- **THEN** cambian los encabezados de todas las tablas de listado que adoptan este comportamiento

#### Scenario: Pantalla angosta
- **WHEN** el Facturador se abre en un celular de 390 px de ancho
- **THEN** la tabla se desplaza horizontalmente y el resto de la página no se ensancha

### Requirement: Estado vacío
Cuando un listado no tiene filas para mostrar, SHALL mostrar un mensaje propio de la pantalla en lugar de una tabla vacía.

#### Scenario: Filtro sin resultados
- **WHEN** los filtros del Facturador no devuelven pagos
- **THEN** se muestra "No hay pagos para estos filtros" en lugar de la tabla

### Requirement: Orden del Facturador
Las dos tablas del Facturador SHALL ordenarse por cualquier columna: la de pagos por fecha, método, caja, orden, cliente, monto y estado ARCA; la de períodos por período, cantidad, emitido, no emitido y supera el tope. Sin orden elegido, los pagos SHALL listarse por fecha de más nueva a más vieja y los períodos de más viejo a más nuevo.

#### Scenario: Orden inicial de pagos
- **WHEN** el `ADMIN` abre el Facturador
- **THEN** los pagos se listan del más nuevo al más viejo y el encabezado "Fecha" se ve activo

#### Scenario: Ordenar pagos por estado
- **WHEN** el `ADMIN` ordena por "Estado ARCA"
- **THEN** los pagos quedan agrupados por estado, en el orden Pendiente, Supera el tope, En proceso, Error y Emitida

#### Scenario: Los totales no dependen del orden
- **WHEN** el `ADMIN` cambia el orden de la tabla
- **THEN** los totales del pie no cambian

### Requirement: Orden de Contactos
El listado de Contactos, la grilla de Créditos, el resumen de cuenta y la selección de contactos SHALL permitir ordenar por cualquier columna, salvo las de casillas y acciones, y SHALL conservar el orden inicial que tienen hoy.

#### Scenario: Columna que antes no era ordenable
- **WHEN** el usuario hace click en un encabezado del resumen de cuenta que antes no permitía ordenar
- **THEN** las filas quedan ordenadas por esa columna

#### Scenario: Orden inicial sin cambios
- **WHEN** el usuario abre el listado de Contactos
- **THEN** los contactos se listan en el mismo orden inicial que antes de este cambio
