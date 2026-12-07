# Spec Delta

## Purpose

Listar los contactos de Odoo con su estado de cuenta corriente para encontrarlos rápido, ordenarlos y filtrarlos por riesgo y deuda.

## ADDED Requirements

### Requirement: Grilla de contactos
La sección Contactos SHALL mostrar una grilla de contactos de Odoo con las columnas Nombre, CUIT/DNI, Teléfono, Cuenta (Habilitada / Cerrada / Sin cuenta / Lista negra), Score, Límite, Deuda y Vencido. "Habilitada" (verde) significa límite mayor a 1; "Sin cuenta" (gris), límite 0 o 1 con la etiqueta configurada como "sin cuenta" (la que pone el alta cuando no califica: la cuenta nunca se abrió); "Cerrada" (rojo), límite 0 o 1 sin esa etiqueta; "Lista negra", etiqueta "9: Lista negra - No fiar".

#### Scenario: Abrir Contactos
- **WHEN** un usuario de cualquier rol abre `/contactos`
- **THEN** ve la grilla con las columnas indicadas, ordenada por nombre

#### Scenario: Contacto en lista negra con límite
- **WHEN** un contacto tiene la etiqueta de lista negra y límite mayor a 1
- **THEN** la columna Cuenta muestra "Lista negra"

### Requirement: Búsqueda y filtros
La grilla SHALL permitir buscar por nombre, CUIT, DNI o teléfono y filtrar por estado de cuenta, etiqueta, tramo de score y "con deuda vencida". La búsqueda por documento SHALL encontrar el contacto aunque esté cargado como DNI y se busque por CUIT, o al revés.

#### Scenario: Buscar por CUIT un contacto cargado con DNI
- **WHEN** se busca "20-30111222-0" y existe un contacto con documento "30111222"
- **THEN** ese contacto aparece en el resultado

#### Scenario: Filtrar deuda vencida
- **WHEN** se activa "con deuda vencida"
- **THEN** solo se muestran contactos con vencido mayor a 0

### Requirement: Proveedores ocultos por defecto
La grilla SHALL ocultar por defecto los contactos con etiqueta "Proveedores" o "Proveedores Financieros" y SHALL ofrecer el filtro "Mostrar proveedores" para incluirlos.

#### Scenario: Ver proveedores
- **WHEN** se activa "Mostrar proveedores"
- **THEN** la grilla incluye los contactos con esas etiquetas

### Requirement: Orden por columna
Cada columna SHALL poder ordenarse ascendente o descendente con clic en su encabezado, incluidas Deuda y Vencido. El orden SHALL aplicarse sobre todos los contactos filtrados, no solo la página visible.

#### Scenario: Ordenar por vencido
- **WHEN** se hace clic en "Vencido" y luego otra vez
- **THEN** la grilla se ordena por vencido ascendente y después descendente, considerando todos los contactos

### Requirement: Deuda y vencido actualizados
Deuda SHALL ser el saldo pendiente de cuentas a cobrar del contacto y Vencido la parte con vencimiento anterior a hoy. Los valores SHALL tener como máximo 5 minutos de antigüedad y SHALL actualizarse al crear o modificar un contacto desde la app.

#### Scenario: Cambio desde la app
- **WHEN** un admin modifica el límite de un contacto
- **THEN** al volver a la grilla los datos de ese contacto están actualizados

### Requirement: Paginado
La grilla SHALL paginar con los números de página y un selector de ítems por página ubicados en la esquina inferior derecha, sin texto de "N contactos de M".

#### Scenario: Cambiar ítems por página
- **WHEN** se elige 50 ítems por página
- **THEN** la grilla muestra hasta 50 contactos y vuelve a la página 1
