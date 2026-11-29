# Recetario CL — Arquitectura y modelo de datos

## 1. Decisiones de stack

| Capa | Elección | Por qué |
|---|---|---|
| UI | React 18 + TypeScript + Tailwind v4 + Vite | Lo pedido. Vite da build rápido y PWA vía `vite-plugin-pwa`. |
| Datos en el dispositivo | IndexedDB con Dexie | **Local-first**: las recetas, la despensa y las listas viven en el celular, así la app funciona sin conexión (requisito PWA) y sin cuenta. |
| Nube (opcional) | Supabase (Postgres + Auth + Edge Functions) | Sincronizar entre dispositivos y alojar el proxy de supermercados. El esquema está en `supabase/migrations/0001_init.sql`. |
| Proxy de precios | Supabase Edge Function `super-search` (Deno) | Las búsquedas no pueden ir desde el navegador (CORS). El mismo código de adaptadores corre en local como middleware de Vite (`/api/super-search`). |
| IA | Edge Function `ai` → API de Claude | La clave nunca llega al navegador. (Etapa 5.) |

```
┌──────────── Celular (PWA) ─────────────┐        ┌──────── Supabase ────────┐
│ React UI ── Dexie (IndexedDB)          │        │ Edge Fn super-search     │──► jumbo.cl /busqueda
│   recetas · despensa · listas · caché  │──HTTP─►│   adaptadores + caché    │──► lider.cl /search
│ Service Worker (app shell offline)     │        │ Edge Fn ai (Claude)      │
└────────────────────────────────────────┘        │ Postgres (sync, opcional)│
                                                  └──────────────────────────┘
```

## 2. Modelo de datos

### Recetas
```ts
Recipe {
  id: string            // uuid
  name, description
  image?: string        // URL o dataURL comprimido (fotos propias)
  servings: number      // porciones base
  prepMin, cookMin      // tiempos → "tiempo total" se calcula
  difficulty: 'facil' | 'media' | 'dificil'
  tags: TagId[]         // "proteina:pollo", "estacion:invierno", "propia:<id>" …
  ingredients: RecipeIngredient[]
  steps: { text: string; timerMin?: number }[]
  source?: string
  isSeed: boolean; createdAt; updatedAt
}

RecipeIngredient {
  key?: string          // id del catálogo de ingredientes (ej. "ajo")
  name: string          // como se muestra: "dientes de ajo picados"
  qty?: number; unit: Unit   // g kg ml l un cda cdta taza diente pizca al_gusto …
  note?: string; group?: string // "Para el pino"
}
```

### Datos personales por receta
```ts
UserRecipe { recipeId, favorite, rating 0-5, notes, cooked: { date, servings }[] }
```

### Etiquetas
`TagId = "<dimensión>:<valor>"`. Dimensiones fijas: proteina, estacion, tipo, postre, cocina, ocasion, dieta, metodo, extra (sugeridas: congelable, una sola olla, para la lonchera, aprovecha sobras, rinde mucho). **Tiempo total** y **presupuesto** no se guardan: se calculan. Etiquetas propias: `CustomTag { id, label }` → `"propia:<id>"`.

Filtro: dentro de una dimensión = O; entre dimensiones = Y ("pollo + invierno + <30 min").

### Catálogo de ingredientes (normalización)
```ts
IngredientInfo {
  key, label, aliases[], searchTerm   // "pechuga de pollo deshuesada" → "pechuga pollo"
  section: 'verduleria'|'carniceria'|'pescaderia'|'lacteos'|'panaderia'|'abarrotes'|'congelados'|'bebidas'|'otros'
  gramsPerUnit?  // 1 diente de ajo ≈ 5 g, 1 cebolla ≈ 150 g
  density?       // g/ml para tazas y cucharadas
  refPricePerKg? // precio referencial CLP si no hay precio en vivo
  pantry?        // sugerido como básico de despensa
}
```

### Productos y precios
```ts
Product {           // normalizado, igual para todos los supermercados
  store: 'jumbo' | 'lider' | …   ; sku; name; brand; url; image
  price: number         // CLP por envase
  listPrice?: number    // precio normal si está en oferta
  onSale: boolean
  unitPrice?: number; unitPriceUnit?: 'kg'|'l'|'un'
  pack?: { amount: number; unit: 'g'|'ml'|'un' }  // "1 kg" → 1000 g
  soldByWeight: boolean // granel: se paga lo que se lleva
  inStock: boolean
}
PriceCache   { id: "store|término", store, term, products[], fetchedAt, error? }
PreferredProduct { id: "ingrediente|store", ingredientKey, store, product, savedAt }
PantryItem   { key, label }
```

### Listas de compras
```ts
ShoppingList {
  id, name, createdAt
  recipes: { recipeId, servings }[]
  extras: { name, qty?, unit }[]
  checked: Record<lineId, boolean>
  storeMode: 'cheapest' | 'jumbo' | 'lider'
}
```
Las líneas se calculan: se suman los ingredientes iguales (misma `key`, unidades convertibles a g/ml/un), se quitan los de la despensa y se agrupan por supermercado y sección.

## 3. Adaptadores de supermercado
```ts
interface StoreAdapter {
  id: StoreId; name: string
  searchUrl(term): string                 // link de respaldo (fallback)
  search(term, fetch): Promise<Product[]> // → productos normalizados
}
```
- **Jumbo** (`jumbo.cl/busqueda?ft=`): Next.js. Se leen los objetos de producto del payload RSC (`price`, `listPrice`, `ppumPrice`, `measurementUnit`) y, como respaldo, el JSON-LD `ItemList` de schema.org.
- **Líder** (`lider.cl/search?q=`): Next.js. Se lee `__NEXT_DATA__ → searchResult.itemStacks[].items[]` (`priceInfo.linePrice`, `unitPrice`, `wasPrice`).
- Santa Isabel usa la misma plataforma Cencosud que Jumbo → adaptador casi gratis. Unimarc / Tottus: por investigar.

Límites: caché en el dispositivo (24 h por defecto, botón "actualizar") + caché en el servidor (6 h) + cola con máximo 2 peticiones simultáneas.

## 4. Cálculo de compra
1. Cantidad necesaria en unidad base (g / ml / un) usando `gramsPerUnit` y `density`.
2. Envase: `pack` (del nombre "500 g", "3 un.", o de los datos del sitio).
3. `envases = ceil(necesario / envase)`; costo real = envases × precio; costo proporcional = necesario × precio unitario.
4. Granel (`soldByWeight`): costo real ≈ proporcional.
5. Presupuesto por porción: económico < $1.500, medio $1.500–3.500, alto > $3.500.

## 5. Sincronización (Supabase)
- Tabla única `sync_docs (user_id, coll, id, data jsonb, deleted, updated_at, server_updated_at)` con RLS por usuario.
- En el dispositivo, hooks de Dexie anotan cada cambio en la tabla local `changes`; las escrituras de datos de ejemplo y las bajadas de la nube no se anotan.
- Ciclo: bajar lo nuevo desde el cursor `server_updated_at` → aplicar salvo que haya un cambio local más nuevo → subir pendientes con `sync_push`, que solo reemplaza si el entrante es igual o más nuevo.
- Se sincroniza al abrir la app, al volver la conexión, 3 s después de cada cambio y cada 5 min.
- Inicio de sesión con correo + contraseña (confirmación de cuenta y recuperación por correo con las plantillas por defecto de Supabase).
