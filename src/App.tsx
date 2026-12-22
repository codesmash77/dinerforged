import React, { lazy, Suspense, useLayoutEffect, useRef } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { Navbar } from './components/layout/Navbar';
import { MobileNav } from './components/layout/MobileNav';
import { Footer } from './components/layout/Footer';
import { ContextNavigation } from './components/layout/ContextNavigation';
import { OfflineBanner } from './components/common/OfflineBanner';
import { RecipesPage } from './pages/RecipesPage';
import { useTheme } from './hooks/useTheme';
import { KitchenConflictBanner } from './components/pwa/KitchenConflictBanner';
import { IOSInstallPrompt } from './components/pwa/IOSInstallPrompt';
import { SmartKitchenAssistant } from './components/timers/SmartKitchenAssistant';
import './diner-motion.css';
import { DinerAtmosphere } from './components/layout/DinerAtmosphere';
import { KitchenGuideHint, KitchenGuidePage } from './components/help/KitchenGuide';

const MealPlannerPage = lazy(() => import('./pages/MealPlannerPage').then(module => ({ default: module.MealPlannerPage })));
const ShoppingListPage = lazy(() => import('./pages/ShoppingListPage').then(module => ({ default: module.ShoppingListPage })));
const FavoritesPage = lazy(() => import('./pages/FavoritesPage').then(module => ({ default: module.FavoritesPage })));
const LegalPage = lazy(() => import('./pages/LegalPage').then(module => ({ default: module.LegalPage })));
const TechniquesPage = lazy(() => import('./pages/TechniquesPage').then(module => ({ default: module.TechniquesPage })));
const AIChefPage = lazy(() => import('./pages/AIChefPage').then(module => ({ default: module.AIChefPage })));
const GlobalSearchPage = lazy(() => import('./pages/GlobalSearchPage').then(module => ({ default: module.GlobalSearchPage })));

// Only pathname changes receive a short entrance. Input, filtering, and search
// parameter changes stay in place; the header, footer, dock and timer never remount.
function DinerRoutes() {
  const { pathname } = useLocation();
  const previous = useRef(pathname);
  const changed = previous.current !== pathname;
  useLayoutEffect(() => { previous.current = pathname; }, [pathname]);
  return (
    <div key={pathname} className="df-route-stage" data-route-enter={changed || undefined}>
        <Suspense fallback={<p role="status" className="mx-auto max-w-7xl px-4 py-7 text-sm">Opening kitchen page…</p>}>
          <Routes>
            <Route path="/" element={<RecipesPage />} />
            <Route path="/explore" element={<GlobalSearchPage />} />
            <Route path="/planner" element={<MealPlannerPage />} />
            <Route path="/shopping" element={<ShoppingListPage />} />
            <Route path="/techniques" element={<TechniquesPage />} />
            <Route path="/favorites" element={<FavoritesPage />} />
            <Route path="/ai-chef" element={<AIChefPage />} />
            <Route path="/help" element={<KitchenGuidePage />} />
            <Route path="/legal" element={<LegalPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
    </div>
  );
}

export const App: React.FC = () => {
  useTheme();

  return (
    <BrowserRouter>
      <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
        <OfflineBanner />
        <KitchenConflictBanner />
        <Navbar />

        <main className="df-route-main flex-1 pb-20 md:pb-8" tabIndex={-1}>
          <DinerAtmosphere />
          <KitchenGuideHint />
          <DinerRoutes />
        </main>

        <Footer />
        <MobileNav />
        <SmartKitchenAssistant />
        <ContextNavigation />
        <IOSInstallPrompt />
      </div>
    </BrowserRouter>
  );
};

export default App;
