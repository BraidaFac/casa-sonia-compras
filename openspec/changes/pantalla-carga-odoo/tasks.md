# Tasks

## 1. Estado de arranque

- [x] 1.1 Crear `src/lib/arranque.ts` con las 6 etapas, sus queries y funciones de resumen y datos de vitrina (D1)
- [x] 1.2 Crear `src/hooks/useArranque.ts` que llama los hooks de precarga y devuelve `etapas`, `avance`, `todoListo`, `habiaCache`, `datos` y `reintentar` por etapa
- [x] 1.3 Eliminar `src/components/layout/WarmupTierA.tsx` y su uso en `src/app/(app)/layout.tsx`

## 2. Tema

- [x] 2.1 Agregar Instrument Serif al catálogo de `src/lib/estilosFuentes.ts`
- [x] 2.2 Registrar tokens `arranqueCarton`, `arranqueTinta`, `arranqueSello` y `arranqueFuenteEditorial` en `src/lib/estilosTema.ts` (sección "Pantalla de carga")
- [x] 2.3 Documentar los tokens nuevos en `docs/diseno.md`

## 3. Pantalla de carga

- [x] 3.1 `PantallaCarga.tsx` + `PantallaCarga.module.css`: layout a pantalla completa, AnimatePresence de escenas, región aria-live y progressbar
- [x] 3.2 `Etiqueta.tsx`: cartón kraft con textura, ojal, hilo, costura, vaivén, renglones con tilde y sello de tinta, avance tipo precio, código de barras con escaneo y sello "LISTO"
- [x] 3.3 `Costura.tsx`: progreso con puntadas y aguja
- [x] 3.4 Escenas Intro, Colección, Paleta (abanico), Talles (etiquetas tejidas), Telas (texturas), Proveedores (contador rodante), Depósitos (mini-mapa) y Cierre, con datos reales y `next/dynamic`
- [x] 3.5 Estado de error por etapa con "Reintentar" y "Entrar igual"
- [x] 3.6 Movimiento reducido (`useReducedMotion` + media query) y layout con `MQ_TABLET`/`MQ_MOVIL`

## 4. Gate

- [x] 4.1 Reescribir `AppInitGate.tsx`: salida directa con caché caliente, cabezal de reproducción con tiempo mínimo y acelerado (D2), cierre y montaje de `children`
- [x] 4.3 Precargar solo para ADMIN, MANAGER y EMPLEADO; Tesorero y Empleado básico entran directo
- [x] 4.4 Importar `PantallaCarga` sin `next/dynamic` para que se pinte desde el HTML del servidor
- [x] 4.5 Duración mínima por escena según su animación, sin aceleración; la última escena se ve antes del cierre
- [x] 4.6 Cookie `cs_bienvenida` en el login; el layout la pasa al gate y el gate la borra
- [x] 4.7 Modos espera (umbral 600 ms), compacta (renglones de 200 ms, cierre 1,1 s) y completa (solo después del login; las recargas lentas siguen en compacta)
- [x] 4.8 Vista compacta en `PantallaCarga`: etiqueta centrada sin vitrina y aparición de la vitrina al pasar a completa
- [x] 4.2 Exportar las etiquetas de navegación desde `Sidebar.tsx` y usarlas para "Entrando a <sección>"

## 5. Cierre

- [x] 5.1 Actualizar `docs/arquitectura.md` con el flujo de arranque
- [ ] 5.2 Correr `pnpm lint`, `pnpm build` y `pnpm estilos:check`
- [ ] 5.3 Probar en el navegador: entrada por `/existencias`, `/tesoreria` y `/orders`; recarga con caché caliente; red lenta; query fallida; movimiento reducido; ancho de celular
