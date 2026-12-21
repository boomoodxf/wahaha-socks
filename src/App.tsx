import { HashRouter, Routes, Route, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, MotionConfig } from 'framer-motion';
import Home from './pages/Home';
import AddProduct from './pages/AddProduct';
import ProductDetail from './pages/ProductDetail';
import { Toaster } from './components/Toaster';
import { ConfirmHost } from './components/ConfirmHost';
import { App as CapacitorApp } from '@capacitor/app';
import { useEffect, useRef } from 'react';
import type { PageDirection } from './lib/pageTransition';
import { closeTopOverlay } from './lib/overlay';

function AnimatedRoutes() {
  const location = useLocation();
  const navigate = useNavigate();
  const prevLocationRef = useRef(location.pathname);

  const getPageLevel = (path: string) => {
    if (path === '/') return 0;
    if (path.startsWith('/product/')) return 1;
    if (path.startsWith('/edit/') || path === '/add') return 2;
    return 0;
  };

  const prevPath = prevLocationRef.current;
  const currentPath = location.pathname;
  const isHome = currentPath === '/';
  const direction: PageDirection = getPageLevel(currentPath) > getPageLevel(prevPath)
    ? 'forward'
    : 'backward';

  useEffect(() => {
    prevLocationRef.current = location.pathname;
  }, [location.pathname]);

  useEffect(() => {
    const listener = CapacitorApp.addListener('backButton', () => {
      // Close an open sheet / image viewer first, then fall back to page navigation.
      if (closeTopOverlay()) return;
      if (location.pathname !== '/') {
        navigate(-1);
      } else {
        void CapacitorApp.exitApp();
      }
    });

    return () => {
      void listener.then((handle) => handle.remove());
    };
  }, [navigate, location.pathname]);

  return (
    <div className="app-viewport">
      {/* Home stays mounted as the bottom layer. Navigating to a detail/edit page only
          slides it aside, so returning keeps the exact scroll position and list state. */}
      <Home active={isHome} />
      <AnimatePresence initial={false} mode="sync" custom={direction}>
        {!isHome && (
          <Routes location={location} key={location.pathname}>
            <Route path="/add" element={<AddProduct direction={direction} />} />
            <Route path="/edit/:id" element={<AddProduct direction={direction} />} />
            <Route path="/product/:id" element={<ProductDetail direction={direction} />} />
          </Routes>
        )}
      </AnimatePresence>
    </div>
  );
}

function App() {
  return (
    <MotionConfig
      reducedMotion="user"
      transition={{ type: 'tween', duration: 0.22, ease: [0.22, 0.61, 0.36, 1] }}
    >
      <HashRouter>
        <AnimatedRoutes />
        <Toaster />
        <ConfirmHost />
      </HashRouter>
    </MotionConfig>
  );
}

export default App;
