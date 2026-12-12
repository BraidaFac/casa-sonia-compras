## ADDED Requirements

### Requirement: Acceso al Facturador
El Facturador (`/facturador/**` y `/api/facturador/**`) y su configuración (pestaña Facturación de Configuración y `/api/config/facturacion/**`) SHALL ser exclusivos de `ADMIN`. Es una excepción a que `MANAGER` acceda a todas las secciones. El endpoint del proceso automático SHALL autenticarse con su propia credencial, sin sesión.

#### Scenario: Admin abre la app
- **WHEN** un `ADMIN` abre la app
- **THEN** el menú muestra "Facturador"

#### Scenario: Otro rol pide el Facturador
- **WHEN** un `MANAGER`, `EMPLEADO`, `EMPLEADO_BASICO` o `TESORERO` pide `/facturador`
- **THEN** el proxy lo redirige a su página de inicio y el menú no muestra "Facturador"

#### Scenario: Otro rol llama a la API
- **WHEN** un rol distinto de `ADMIN` llama a `/api/facturador/**` o `/api/config/facturacion/**`
- **THEN** recibe 403 `{"error":"Sin permisos"}`
