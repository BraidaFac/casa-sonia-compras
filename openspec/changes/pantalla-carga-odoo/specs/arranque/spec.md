# Spec Delta

## Purpose

Define cómo arranca la app autenticada: qué datos de referencia de Odoo se precargan, cómo se informa el progreso al usuario y cuándo se le da paso a la sección que pidió.

## ADDED Requirements

### Requirement: Precarga de datos de referencia en etapas
Al montar la app autenticada, el sistema SHALL precargar los datos de referencia de Odoo (categorías, categorías planas, tipos de producto, marcas, atributos de color, colores base, talles, todos los atributos, opciones de filtro, proveedores, compradora, almacenes, ubicaciones y configuración vigente) agrupados en seis etapas visibles: Colección, Paleta, Talles, Telas y cortes, Proveedores y Depósitos. Una etapa SHALL considerarse completa cuando todas sus queries resolvieron con éxito.

#### Scenario: Etapa completa
- **WHEN** resuelven todas las queries de la etapa Paleta
- **THEN** la etapa Paleta queda marcada como completa con la cantidad real de colores

#### Scenario: Etapa parcial
- **WHEN** resolvió la query de atributos de color pero no la de colores base
- **THEN** la etapa Paleta sigue en curso

### Requirement: Pantalla de carga neutral a la ruta
Mientras la precarga no termina, el sistema SHALL mostrar una pantalla de carga a pantalla completa que no reproduce el contenido de ningún módulo. La pantalla SHALL ser la misma para cualquier ruta de entrada.

#### Scenario: Entrada por otra sección
- **WHEN** un Admin recarga la página en `/tesoreria` con el caché vacío
- **THEN** ve la pantalla de carga y no un skeleton de Existencias

### Requirement: Precarga según rol
El sistema SHALL precargar los datos de referencia y mostrar la pantalla de carga solo a los roles con acceso a esos datos: ADMIN, MANAGER y EMPLEADO. Los roles TESORERO y EMPLEADO_BASICO SHALL entrar directo a su sección, sin precarga ni pantalla de carga.

#### Scenario: Tesorero
- **WHEN** un Tesorero recarga la página en `/tesoreria`
- **THEN** ve Tesorería directamente y no se piden las APIs de referencia

#### Scenario: Encargado
- **WHEN** un Encargado recarga la página en `/orders` con el caché vacío
- **THEN** ve la pantalla de carga hasta que sus etapas terminan

### Requirement: Progreso real por etapa
La pantalla SHALL mostrar el estado de cada etapa (pendiente, en curso, completa, con error) y un porcentaje de avance, derivados del estado real de las queries. Al completarse una etapa, la pantalla SHALL mostrar datos reales de esa etapa: nombres de categorías, colores base con su color, talles, valores de corte, material o diseño, cantidad de proveedores y nombres de depósitos. El sistema SHALL NOT avanzar el progreso con un temporizador independiente de las queries.

#### Scenario: Muestra de colores reales
- **WHEN** se completa la etapa Paleta
- **THEN** la vitrina muestra muestras con los colores base y sus hex obtenidos de Odoo

#### Scenario: Progreso sin datos
- **WHEN** ninguna query resolvió todavía
- **THEN** el avance es 0 % y la primera etapa figura en curso

### Requirement: Duración mínima por escena
En la experiencia completa, el sistema SHALL mostrar las etapas en orden y SHALL mantener cada escena en pantalla al menos lo que dura su animación, aunque las etapas siguientes ya estén listas. Si la etapa siguiente no está lista al cumplirse ese mínimo, la pantalla SHALL esperarla.

#### Scenario: Carga rápida
- **WHEN** todas las queries resuelven en menos de un segundo
- **THEN** cada escena, incluida la de Depósitos, completa su animación antes de pasar a la siguiente

#### Scenario: Carga lenta
- **WHEN** la escena de Paleta terminó su animación y las queries de Talles siguen pendientes
- **THEN** la pantalla sigue en Paleta, con Talles en curso, hasta que resuelvan

### Requirement: Experiencia según el contexto de entrada
Después de iniciar sesión, el sistema SHALL mostrar la experiencia completa desde el primer momento. En cualquier otra carga (por ejemplo, una recarga), el sistema SHALL esperar un umbral de 600 ms sin mostrar contenido de carga: si en ese tiempo resolvieron todas las etapas, SHALL entrar directo a la sección.

#### Scenario: Después del login
- **WHEN** el usuario inicia sesión y llega a la app
- **THEN** ve la experiencia completa con la etiqueta y la vitrina desde el primer render

#### Scenario: Recarga instantánea
- **WHEN** el usuario recarga la página y todas las queries resuelven en 400 ms
- **THEN** entra directo a la sección, sin ver la pantalla de carga

### Requirement: Modo compacto
Si al vencer el umbral alguna etapa no resolvió, el sistema SHALL mostrar el modo compacto: solo la etiqueta, con los renglones tildándose a medida que sus etapas resuelven (mínimo 0,2 s por renglón), y al completarse el escaneo y el sello antes de entrar (≈1 s). Fuera del login, la carga SHALL quedarse en modo compacto aunque tarde: la experiencia completa es exclusiva del primer ingreso.

#### Scenario: Recarga rápida
- **WHEN** el usuario recarga y las queries terminan de resolver a los 1,2 s
- **THEN** ve el modo compacto y entra a la sección en unos 2 s

#### Scenario: Recarga lenta
- **WHEN** el usuario recarga y a los 8 s la etapa Talles sigue pendiente
- **THEN** sigue viendo el modo compacto, con Talles en curso, y entra a la sección cuando todas las etapas resuelven

### Requirement: Salida de la pantalla de carga
Al terminar la escena de la última etapa, el sistema SHALL mostrar el cierre ("Todo listo" con el nombre de la sección de destino) y después dar paso a la sección pedida. Si al montar todas las queries ya estaban en caché, el sistema SHALL NOT mostrar la pantalla.

#### Scenario: Caché caliente
- **WHEN** el usuario navega dentro de la app y el layout no se vuelve a montar, o todas las queries ya tienen datos al montar
- **THEN** la sección se muestra directamente, sin pantalla de carga

#### Scenario: Destino nombrado
- **WHEN** la carga termina y la ruta pedida es `/orders`
- **THEN** el cierre usa la etiqueta de esa sección en el menú lateral ("Entrando a Órdenes")

### Requirement: Error en una etapa
Si alguna query de una etapa falla, el sistema SHALL marcar esa etapa con error y ofrecer "Reintentar", que vuelve a pedir solo las queries fallidas, y "Entrar igual", que da paso a la sección pedida sin esperar.

#### Scenario: Reintento exitoso
- **WHEN** la etapa Proveedores falla y el usuario toca "Reintentar" y la query responde
- **THEN** la etapa pasa a completa y la carga continúa

#### Scenario: Entrar igual
- **WHEN** una etapa está con error y el usuario toca "Entrar igual"
- **THEN** la pantalla se cierra y se muestra la sección pedida

### Requirement: Movimiento reducido y accesibilidad
Con `prefers-reduced-motion: reduce`, la pantalla SHALL mostrar la misma información reemplazando balanceos, rebotes y giros por fundidos. La pantalla SHALL exponer el avance a tecnologías asistivas (rol de progreso con valor actual) y SHALL anunciar cada etapa completa.

#### Scenario: Usuario con movimiento reducido
- **WHEN** el sistema operativo pide reducir el movimiento
- **THEN** la etiqueta no se balancea y las escenas aparecen con fundido

### Requirement: Estilo según el tema
Todos los colores, fuentes y radios de la pantalla de carga SHALL salir de tokens `--cs-*` del tema configurable, incluidos tokens de componente propios (cartón de la etiqueta, tinta, sello y fuente editorial) editables desde Configuración → Estilos.

#### Scenario: Cambio de acento
- **WHEN** el admin cambia el color de acento del tema
- **THEN** la costura de progreso, los pines y el contador de la pantalla de carga usan el nuevo acento
