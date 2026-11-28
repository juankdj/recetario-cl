import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Download, Upload, Trash2, Moon, Sun, Monitor, RotateCcw } from 'lucide-react';
import { db, ensureSeed } from '../db.ts';
import { useCustomTags, useTheme } from '../lib/hooks.ts';
import { apiBase } from '../lib/prices.ts';
import { PageHeader } from '../components/ui.tsx';
import { AccountSync } from '../components/AccountSync.tsx';

export function Settings() {
  const [theme, setTheme] = useTheme();
  const custom = useCustomTags();
  const cacheCount = useLiveQuery(() => db.priceCache.count(), []) ?? 0;
  const prefCount = useLiveQuery(() => db.preferred.count(), []) ?? 0;
  const [api, setApi] = useState(() => { try { return localStorage.getItem('priceApi') ?? ''; } catch { return ''; } });
  const [aiUrl, setAiUrl] = useState(() => { try { return localStorage.getItem('aiApi') ?? ''; } catch { return ''; } });

  const exportData = async () => {
    const data = {
      version: 1, exportedAt: new Date().toISOString(),
      recipes: await db.recipes.toArray(), userRecipes: await db.userRecipes.toArray(), customTags: await db.customTags.toArray(),
      pantry: await db.pantry.toArray(), preferred: await db.preferred.toArray(), lists: await db.lists.toArray(),
    };
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
    a.download = `recetario-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
  };
  const importData = async (f: File) => {
    try {
      const d = JSON.parse(await f.text());
      await db.transaction('rw', [db.recipes, db.userRecipes, db.customTags, db.pantry, db.preferred, db.lists], async () => {
        if (d.recipes) await db.recipes.bulkPut(d.recipes);
        if (d.userRecipes) await db.userRecipes.bulkPut(d.userRecipes);
        if (d.customTags) await db.customTags.bulkPut(d.customTags);
        if (d.pantry) await db.pantry.bulkPut(d.pantry);
        if (d.preferred) await db.preferred.bulkPut(d.preferred);
        if (d.lists) await db.lists.bulkPut(d.lists);
      });
      alert('Respaldo importado');
    } catch (e) {
      alert('No se pudo leer el archivo: ' + (e as Error).message);
    }
  };
  const saveUrl = (key: string, v: string) => { try { if (v.trim()) localStorage.setItem(key, v.trim()); else localStorage.removeItem(key); } catch { /* */ } };

  return (
    <div>
      <PageHeader title="Ajustes" />
      <div className="space-y-6 px-4 pb-8">
        <AccountSync />
        <section>
          <h2 className="label">Apariencia</h2>
          <div className="grid grid-cols-3 gap-2">
            {([['light', 'Claro', Sun], ['dark', 'Oscuro', Moon], ['system', 'Sistema', Monitor]] as const).map(([v, l, Icon]) => (
              <button key={v} onClick={() => setTheme(v)} className={`card flex flex-col items-center gap-1 py-3 text-sm ${theme === v ? 'ring-2 ring-brand-600' : ''}`}><Icon size={20} />{l}</button>
            ))}
          </div>
        </section>

        <section className="card space-y-3 p-4">
          <h2 className="font-display font-bold">Precios de supermercados</h2>
          <p className="text-sm text-stone-500">{cacheCount} búsquedas guardadas en caché · {prefCount} productos preferidos.</p>
          <div>
            <label className="label" htmlFor="api">URL del servidor de precios</label>
            <input id="api" className="input text-sm" placeholder={apiBase()} value={api} onChange={(e) => setApi(e.target.value)} onBlur={() => saveUrl('priceApi', api)} />
            <p className="mt-1 text-xs text-stone-500">Vacío = el de esta app. Con Supabase: https://TU-PROYECTO.supabase.co/functions/v1/super-search</p>
          </div>
          <button className="btn-ghost text-rose-600" onClick={() => confirm('¿Borrar precios guardados? Tus productos preferidos se mantienen.') && db.priceCache.clear()}><Trash2 size={16} />Borrar caché de precios</button>
        </section>

        <section className="card space-y-3 p-4">
          <h2 className="font-display font-bold">Asistente de IA</h2>
          <label className="label" htmlFor="ai">URL de la función de IA</label>
          <input id="ai" className="input text-sm" placeholder="/api/ai" value={aiUrl} onChange={(e) => setAiUrl(e.target.value)} onBlur={() => saveUrl('aiApi', aiUrl)} />
          <p className="text-xs text-stone-500">La clave de la API vive en el servidor (variable ANTHROPIC_API_KEY), nunca en el celular.</p>
        </section>

        <section className="card space-y-2 p-4">
          <h2 className="font-display font-bold">Mis etiquetas</h2>
          {!custom.length && <p className="text-sm text-stone-500">Crea etiquetas propias desde el editor de recetas.</p>}
          {custom.map((c) => (
            <div key={c.id} className="flex items-center gap-2">
              <input className="input !py-2" defaultValue={c.label} onBlur={(e) => e.target.value.trim() && db.customTags.put({ ...c, label: e.target.value.trim() })} aria-label="Nombre de etiqueta" />
              <button className="btn-ghost !p-2" aria-label="Eliminar etiqueta" onClick={async () => {
                if (!confirm(`¿Eliminar la etiqueta “${c.label}”?`)) return;
                await db.customTags.delete(c.id);
                const rs = await db.recipes.where('tags').equals(`propia:${c.id}`).toArray();
                await db.recipes.bulkPut(rs.map((r) => ({ ...r, tags: r.tags.filter((t) => t !== `propia:${c.id}`) })));
              }}><Trash2 size={16} /></button>
            </div>
          ))}
        </section>

        <section className="card space-y-2 p-4">
          <h2 className="font-display font-bold">Respaldo</h2>
          <p className="text-sm text-stone-500">Descarga un archivo con todas tus recetas, notas y listas (útil aunque uses la sincronización).</p>
          <div className="flex flex-wrap gap-2">
            <button className="btn-soft" onClick={exportData}><Download size={16} />Exportar</button>
            <label className="btn-soft cursor-pointer"><Upload size={16} />Importar<input type="file" accept="application/json" className="sr-only" onChange={(e) => e.target.files?.[0] && importData(e.target.files[0])} /></label>
            <button className="btn-ghost" onClick={async () => { await db.meta.delete('seededIds'); await ensureSeed(); alert('Recetas de ejemplo restauradas'); }}><RotateCcw size={16} />Restaurar recetas de ejemplo</button>
          </div>
        </section>
        <p className="text-center text-xs text-stone-400">Recetario CL · precios referenciales, verifica en el sitio antes de comprar.</p>
      </div>
    </div>
  );
}
