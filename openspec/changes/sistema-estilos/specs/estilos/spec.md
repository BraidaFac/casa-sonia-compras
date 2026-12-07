# Spec Delta

## Purpose

Tema visual global y configurable: todo el aspecto de la app sale de tokens centralizados que el admin edita desde Configuración → Estilos, y un cambio de token se refleja de forma consistente en todas las pantallas.

## ADDED Requirements

### Requirement: Tokens semánticos del tema
El tema SHALL definir tokens por rol (no por color): fondo, superficies (3 niveles), bordes (2), texto principal, secundario y atenuado, color y fuente de título, de subtítulo y de texto, fuente de números, acento, éxito, error, advertencia, info, radios (chico, mediano, grande) y escala de tamaños de fuente (título de página, título de sección, subtítulo, texto, texto chico, etiqueta).

#### Scenario: Cambio de color de título
- **WHEN** el admin cambia el color de título y guarda
- **THEN** todos los títulos de página y de sección que usan los componentes base muestran el color nuevo

#### Scenario: Cambio de fuente de texto
- **WHEN** el admin cambia la fuente de texto y guarda
- **THEN** el texto de los componentes de Mantine y del cuerpo de todas las pantallas usa la fuente nueva

### Requirement: Tokens por componente principal
El tema SHALL definir tokens para botones (radio, peso de fuente, color primario), cards (fondo, borde, radio, sombra), tablas (fondo y color de encabezado, borde, fondo de fila al pasar el mouse), inputs (fondo, borde, radio), sidebar (fondo, color de ítem activo) y badges (radio). Cada token de componente sin valor propio SHALL heredar del token semántico correspondiente.

#### Scenario: Radio de botones
- **WHEN** el admin cambia el radio de botones y guarda
- **THEN** todos los botones de Mantine de la app usan el radio nuevo, sin cambiar el de cards ni inputs

#### Scenario: Token de componente heredado
- **GIVEN** el fondo de cards no tiene valor propio
- **WHEN** el admin cambia el token de superficie
- **THEN** las cards toman el nuevo color de superficie

### Requirement: Ningún color fijo en la interfaz
Todo color de la interfaz SHALL salir de un token del tema, en todas las pantallas y componentes, incluidos los colores de estado de Mantine (error, éxito, advertencia, info) y las notificaciones. Quedan exceptuados los colores que son datos (color de un artículo) y los HTML de impresión.

#### Scenario: Cambio del color de error
- **WHEN** el admin cambia el token de error y guarda
- **THEN** los botones, badges, alertas, textos y notificaciones de error de todos los módulos usan el color nuevo

#### Scenario: Cambio de superficie en módulo no migrado
- **WHEN** el admin cambia el token de superficie y guarda
- **THEN** las pantallas de todos los módulos, migrados o no a la etapa 2, muestran la superficie nueva

### Requirement: Tema global único
El sistema SHALL guardar un único tema para toda la app. Todos los usuarios, de cualquier rol, y la pantalla de login SHALL ver el mismo tema.

#### Scenario: Tema visto por otro rol
- **WHEN** el admin guarda un tema y luego un `EMPLEADO_BASICO` abre Existencias
- **THEN** ve el tema guardado por el admin

#### Scenario: Login con tema
- **WHEN** un usuario sin sesión abre `/login`
- **THEN** la pantalla se muestra con el tema guardado

### Requirement: Valores por defecto
Si no hay tema guardado, o falta un token en el guardado, el sistema SHALL usar el valor por defecto de ese token. Los valores por defecto SHALL reproducir el aspecto actual (oscuro, acento ámbar, Syne / DM Sans / DM Mono).

#### Scenario: Instalación sin tema
- **WHEN** la app arranca sin tema guardado
- **THEN** se ve igual que antes de este cambio

#### Scenario: Restaurar valores por defecto
- **WHEN** el admin elige "Restaurar valores por defecto" y confirma
- **THEN** se borra el tema guardado y toda la app vuelve a los valores por defecto

### Requirement: Aplicación sin parpadeo
El tema guardado SHALL venir aplicado en el HTML que entrega el servidor, de modo que la primera pintura de cualquier página ya use los tokens guardados.

#### Scenario: Recarga de página
- **WHEN** un usuario recarga cualquier página con un tema guardado que cambia el fondo
- **THEN** la página no muestra primero el fondo por defecto

### Requirement: Edición con vista previa
La pestaña Estilos SHALL mostrar los tokens agrupados (Colores, Letras, Tamaños y esquinas, Partes de la pantalla), cada uno con un nombre en lenguaje común que diga qué parte de la app cambia (p. ej. "Color de los botones", "Fondo de la app"), sin términos técnicos como token, superficie o radio, y aplicar cada cambio en vivo sobre la app en la sesión del admin antes de guardar. "Descartar" SHALL volver al tema guardado sin persistir nada.

#### Scenario: Vista previa
- **WHEN** el admin cambia el color de acento sin guardar
- **THEN** la app en su pestaña muestra el acento nuevo y los demás usuarios siguen viendo el anterior

#### Scenario: Nombres comprensibles
- **WHEN** el admin abre la pestaña Estilos
- **THEN** cada campo nombra la parte de la app que cambia (p. ej. "Fondo del menú lateral", "Redondeo de los campos") y, si hereda, dice "Si no lo cambiás, usa: …"

#### Scenario: Descartar cambios
- **WHEN** el admin tiene cambios sin guardar y elige "Descartar"
- **THEN** la app vuelve a mostrar el tema guardado

#### Scenario: Salir con cambios sin guardar
- **WHEN** el admin tiene cambios sin guardar y cambia de pestaña o de sección
- **THEN** se descartan los cambios de vista previa y se restaura el tema guardado

### Requirement: Validación de valores
El sistema SHALL rechazar al guardar colores que no sean CSS válidos, tamaños o radios fuera de rango (tamaños de fuente 8–64 px, radios 0–32 px) y fuentes que no existan en el catálogo, con 400 `{"error": "..."}` que indique el token inválido.

#### Scenario: Color inválido
- **WHEN** se envía un tema con el color de título `"azulito"`
- **THEN** la API responde 400 indicando el token del color de título y no guarda nada

### Requirement: Aviso de contraste
La pestaña Estilos SHALL avisar cuando el contraste entre texto principal y fondo, o entre texto y superficie, sea menor a 4.5:1. El aviso no SHALL impedir guardar.

#### Scenario: Contraste bajo
- **WHEN** el admin elige texto gris oscuro sobre fondo negro
- **THEN** ve un aviso de contraste insuficiente junto a esos tokens y puede guardar igual

### Requirement: Catálogo de fuentes precargadas
El sistema SHALL ofrecer un catálogo fijo de fuentes precargadas, que incluye al menos Syne, DM Sans y DM Mono. El admin SHALL asignar una fuente del catálogo, o una subida, a cada rol tipográfico (título, subtítulo, texto, números).

#### Scenario: Elegir fuente precargada
- **WHEN** el admin asigna una fuente del catálogo al rol subtítulo y guarda
- **THEN** todos los subtítulos de la app usan esa fuente

### Requirement: Subida de fuente propia
El admin SHALL poder subir archivos de fuente woff2, woff, ttf u otf de hasta 2 MB, con un nombre visible. El sistema SHALL validar el tipo por el contenido del archivo (no por la extensión), guardarlo en el servidor con un nombre generado y agregarlo al catálogo.

#### Scenario: Subida válida
- **WHEN** el admin sube un `.woff2` válido de 80 KB con nombre "Marca"
- **THEN** "Marca" aparece en el catálogo y se puede asignar a cualquier rol tipográfico

#### Scenario: Archivo que no es fuente
- **WHEN** el admin sube un archivo `.ttf` cuyo contenido no es una fuente
- **THEN** la API responde 400 y no guarda nada

#### Scenario: Archivo demasiado grande
- **WHEN** el admin sube una fuente de más de 2 MB
- **THEN** la API responde 400 indicando el tamaño máximo

### Requirement: Borrado de fuente subida
El admin SHALL poder borrar una fuente subida solo si ningún rol tipográfico del tema guardado la usa. Al borrarla SHALL eliminarse el archivo del servidor.

#### Scenario: Fuente en uso
- **WHEN** el admin intenta borrar una fuente asignada al rol título
- **THEN** la API responde 409 indicando que está en uso y no la borra

#### Scenario: Fuente sin uso
- **WHEN** el admin borra una fuente que ningún rol usa
- **THEN** desaparece del catálogo y su archivo se elimina del servidor

### Requirement: Breakpoints únicos
La app SHALL usar dos breakpoints de layout: móvil hasta 639 px y tablet hasta 1023 px. Todo comportamiento responsive (CSS y lógica de componentes) SHALL cortar en esos valores.

#### Scenario: Ancho 640 px
- **WHEN** la app se ve con 640 px de ancho
- **THEN** todos los componentes usan su variante tablet, ninguno su variante móvil
