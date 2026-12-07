# Spec Delta

## ADDED Requirements

### Requirement: Estilos exclusivo de Admin
La pestaña Configuración → Estilos y las APIs `/api/config/estilos/**` SHALL ser exclusivas de `ADMIN`. El resto de los roles SHALL ver el tema aplicado pero no la pestaña.

#### Scenario: Manager en Configuración
- **WHEN** un `MANAGER` abre `/configuracion`
- **THEN** no ve la pestaña "Estilos"

#### Scenario: Manager llama a la API de estilos
- **WHEN** un `MANAGER` llama a `PUT /api/config/estilos`
- **THEN** recibe 403 `{"error":"Sin permisos"}` y el tema no cambia

#### Scenario: Admin edita estilos
- **WHEN** un `ADMIN` abre `/configuracion`
- **THEN** ve la pestaña "Estilos" y puede guardar el tema
