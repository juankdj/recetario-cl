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
## Sincronización entre dispositivos (Supabase)

La app sigue funcionando sin conexión; si inicias sesión, cada cambio se sube a Supabase y se baja en tus otros dispositivos (gana el cambio más reciente).

1. **SQL Editor** → pega `supabase/migrations/0001_init.sql` → *Run* (crea la tabla `sync_docs` con RLS y la función `sync_push`).
2. **Authentication → URL Configuration**: *Site URL* = la dirección de la app en Vercel; agrégala también en *Redirect URLs*.
3. Inicio de sesión: correo + contraseña (no requiere editar plantillas de correo). Supabase envía el correo de confirmación de cuenta y el de recuperación de contraseña con sus plantillas por defecto.
4. Configura `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` (archivo `.env.production` o variables de entorno en Vercel). La *anon key* es pública; la seguridad la dan las políticas RLS.

Qué se sincroniza: recetas (las de ejemplo solo si las modificas o borras), favoritos, notas, calificaciones, historial, etiquetas propias, despensa, productos preferidos y listas. La caché de precios no.

## Asistente con IA (Claude)

Función `api/ai.ts` (Vercel, Node, máx. 60 s) con el modelo Claude Opus 5.5 y salidas estructuradas (zod). Tareas: importar receta (link / texto / foto), clasificar etiquetas, sustitutos y menú semanal (elige entre tus recetas y crea la lista de compras).

- Solo responde a usuarios con sesión de Supabase (verifica el token en `/auth/v1/user`).
- Variables de entorno en Vercel: `ANTHROPIC_API_KEY` (obligatoria) y `AI_ALLOWED_EMAILS` (recomendada: tu correo; separa varios con comas).
- Fallback ante rechazos: `fallbacks: "default"` (beta `server-side-fallback-2026-07-01`).
- Los links se leen en el servidor (prefiere el JSON-LD `Recipe` de la página; no abre direcciones internas).

## Estructura

```
shared/supermarkets/   adaptadores Jumbo/Líder (sin dependencias, corren en Node y Deno)
shared/ai/             tareas de IA (prompts, esquemas) y endpoint
api/                   funciones de Vercel: super-search (precios) y ai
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
