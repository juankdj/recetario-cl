import { NavLink, Route, Routes, useLocation } from 'react-router-dom';
import { BookOpen, ShoppingCart, Archive, Settings as Cog, Sparkles } from 'lucide-react';
import { Home } from './pages/Home.tsx';
import { RecipeDetail } from './pages/RecipeDetail.tsx';
import { CookMode } from './pages/CookMode.tsx';
import { RecipeEdit } from './pages/RecipeEdit.tsx';
import { Lists } from './pages/Lists.tsx';
import { ListDetail } from './pages/ListDetail.tsx';
import { Pantry } from './pages/Pantry.tsx';
import { Settings } from './pages/Settings.tsx';
import { AiHub } from './pages/AiHub.tsx';

const NAV = [
  { to: '/', label: 'Recetas', icon: BookOpen, end: true },
  { to: '/compras', label: 'Compras', icon: ShoppingCart },
  { to: '/ia', label: 'Asistente', icon: Sparkles },
  { to: '/despensa', label: 'Despensa', icon: Archive },
  { to: '/ajustes', label: 'Ajustes', icon: Cog },
];

export function App() {
  const loc = useLocation();
  const immersive = loc.pathname.endsWith('/cocinar');
  return (
    <div className="mx-auto min-h-dvh max-w-3xl">
      <main className={immersive ? '' : 'pb-24'}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/receta/nueva" element={<RecipeEdit />} />
          <Route path="/receta/:id" element={<RecipeDetail />} />
          <Route path="/receta/:id/editar" element={<RecipeEdit />} />
          <Route path="/receta/:id/cocinar" element={<CookMode />} />
          <Route path="/compras" element={<Lists />} />
          <Route path="/compras/:id" element={<ListDetail />} />
          <Route path="/despensa" element={<Pantry />} />
          <Route path="/ia" element={<AiHub />} />
          <Route path="/ajustes" element={<Settings />} />
          <Route path="*" element={<div className="p-8 text-center">Página no encontrada</div>} />
        </Routes>
      </main>
      {!immersive && (
        <nav className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-stone-200 bg-white/90 backdrop-blur dark:border-stone-800 dark:bg-stone-950/90">
          <div className="mx-auto grid max-w-3xl grid-cols-5">
            {NAV.map(({ to, label, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  `flex flex-col items-center gap-0.5 pt-2 text-[11px] font-medium ${isActive ? 'text-brand-700 dark:text-brand-400' : 'text-stone-500'}`
                }
              >
                <Icon size={22} strokeWidth={2} />
                {label}
              </NavLink>
            ))}
          </div>
        </nav>
      )}
    </div>
  );
}
