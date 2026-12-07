## MODIFIED Requirements

### Requirement: Empleado básico limitado a consulta
El rol `EMPLEADO_BASICO` SHALL acceder solo a Existencias, Promociones vigentes y Contactos.

#### Scenario: Navegación de empleado básico
- **WHEN** un `EMPLEADO_BASICO` abre la app
- **THEN** el menú muestra solo "Existencias", "Promociones" y "Contactos"

#### Scenario: Empleado básico pide otra sección
- **WHEN** un `EMPLEADO_BASICO` pide una página fuera de `/existencias`, `/promociones-vigentes` o `/contactos`
- **THEN** el proxy lo redirige a `/existencias`

#### Scenario: Empleado básico llama a otra API
- **WHEN** un `EMPLEADO_BASICO` llama a una API fuera de `/api/existencias`, `/api/config/vigentes`, `/api/search-history`, `/api/contactos` y `/api/auth/*`
- **THEN** el sistema responde 403 `{"error":"Sin permisos"}`

## ADDED Requirements

### Requirement: Acceso a Contactos
Contactos (`/contactos/**` y `/api/contactos/**`) SHALL estar disponible para todos los roles, incluido `TESORERO`, que además de Tesorería ve Contactos. Modificar límite o etiquetas de un contacto y la configuración de Contactos SHALL ser exclusivo de `ADMIN`.

#### Scenario: Tesorero abre Contactos
- **WHEN** un `TESORERO` pide `/contactos`
- **THEN** el proxy lo deja pasar y el menú muestra "Tesorería" y "Contactos"

#### Scenario: Manager intenta cambiar un límite
- **WHEN** un `MANAGER` llama a la API de modificación de límite
- **THEN** recibe 403 `{"error":"Sin permisos"}`

#### Scenario: Configuración de Contactos
- **WHEN** un `MANAGER` abre Configuración
- **THEN** no ve la pestaña "Contactos", que solo ve `ADMIN`
