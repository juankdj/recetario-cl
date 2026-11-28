# Recetario CL

App web (PWA) de recetas chilenas para usar en el celular: filtros combinables, modo cocina y compras con precios reales de **Jumbo** y **Líder**.

- Modelo de datos y arquitectura: [`docs/ARQUITECTURA.md`](docs/ARQUITECTURA.md)
- Stack: React 18 + TypeScript + Tailwind v4 + Vite, IndexedDB (Dexie), PWA (vite-plugin-pwa), proxy de precios en Supabase Edge Functions.

## Correr en local

```bash
npm install
npm run dev        # http://localhost:5173 (incluye el proxy /api/super-search)
npm test           # pruebas de adaptadores, normalización, compras y filtros
npm run build && npm run preview
```

Para probar desde el celular en la misma red Wi-Fi: `npm run dev` y abre `http://IP-DE-TU-PC:5173`.

## Desplegar

**Vercel (recomendado, todo en uno):** importa el repositorio en vercel.com → *Add New → Project*. Vercel detecta Vite, publica la app y la función `api/super-search.ts` (Edge, región São Paulo) en el mismo dominio, así que no hay que configurar nada. Cada push a `main` vuelve a publicar.

**Alternativa con Supabase para el proxy de precios:**

   ```bash
   npm run sync:edge                       # copia shared/supermarkets a supabase/functions/_shared
   supabase functions deploy super-search --no-verify-jwt
   ```
   Luego define `VITE_PRICE_API=https://TU-PROYECTO.supabase.co/functions/v1/super-search` al compilar, o pégala en *Ajustes → URL del servidor de precios*.
**Base de datos (opcional, sincronización)**: `supabase db push` aplica `supabase/migrations/0001_init.sql`.

## Estructura

```
shared/supermarkets/   adaptadores Jumbo/Líder (sin dependencias, corren en Node y Deno)
supabase/              Edge Function + migración SQL
src/domain/            etiquetas, ingredientes (normalización, precios referenciales), unidades, recetas
src/data/seed.ts       33 recetas iniciales
src/lib/               filtros, compras (cuánto comprar, comparación), caché de precios, costos
src/pages/             Inicio, Ficha, Modo cocina, Editor, Listas, Despensa, Asistente, Ajustes
```

## Cómo se obtienen los precios

| Sitio | Fuente | Datos |
|---|---|---|
| Jumbo | `jumbo.cl/busqueda?ft=` (Next.js, payload RSC + JSON-LD) | precio, precio normal (oferta), precio por kg/L, unidad, granel, stock, foto, link |
| Líder | `lider.cl/search?q=` (`__NEXT_DATA__`) | precio, precio anterior, precio por kg/L/un, granel, stock, foto, link |

**Estado en producción (Vercel):** Jumbo funciona. Líder bloquea las consultas automáticas desde servidores en la nube (responde 444), así que en la app aparece "Sin datos" y un link directo a la búsqueda en lider.cl por cada ingrediente; tras un bloqueo no se reintenta por 6 horas. Decisión: se deja así, sin intentar evadir el bloqueo.

Los endpoints VTEX clásicos de Jumbo (`/api/catalog_system/...`) ya no responden (404). Si un sitio cambia o bloquea, la app muestra el link directo de búsqueda en ese supermercado.
Límites: caché local de 24 h, caché del servidor de 6 h, máximo 1 petición/segundo por supermercado y 2 simultáneas desde el celular.
