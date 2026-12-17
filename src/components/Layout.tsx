import React from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Header from './Header';
import Footer from './Footer';

const Layout: React.FC = () => {
  const { pathname } = useLocation();
  // El inicio tiene portada a todo el ancho
  const fullWidth = pathname === '/';
  return (
    <div className="flex flex-col min-h-screen">
      <Header />
      <main className={fullWidth ? 'flex-grow w-full' : 'flex-grow w-full p-0 sm:container sm:mx-auto sm:px-4 py-4 sm:py-8'}>
        <Outlet />
      </main>
      <Footer />
    </div>
  );
};

export default Layout;