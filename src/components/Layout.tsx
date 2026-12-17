import React, { useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Header from './Header';
import Footer from './Footer';
import RevealObserver from './RevealObserver';

const Layout: React.FC = () => {
  const { pathname } = useLocation();
  // El inicio tiene portada a todo el ancho
  const fullWidth = pathname === '/';

  // Al cambiar de página, arrancar desde arriba
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [pathname]);

  return (
    <div className="flex flex-col min-h-screen">
      <RevealObserver />
      <Header />
      <main className={fullWidth ? 'flex-grow w-full' : 'flex-grow w-full p-0 sm:container sm:mx-auto sm:px-4 py-4 sm:py-8'}>
        {/* Transición suave entre páginas */}
        <div key={pathname} className="anim-fade-in">
          <Outlet />
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default Layout;
