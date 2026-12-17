import React from 'react';
import { Link } from 'react-router-dom';

const NotFoundPage: React.FC = () => (
  <div className="flex flex-col items-center justify-center text-center py-20 px-4 min-h-[60vh]">
    <p className="font-display text-8xl font-extrabold text-navy-900 leading-none">404</p>
    <h1 className="font-sans text-xl font-bold text-slate-900 mt-4 tracking-normal">Página no encontrada</h1>
    <p className="text-slate-500 mt-2 max-w-sm">La página que buscás no existe o cambió de dirección.</p>
    <Link to="/" className="mt-8 px-6 py-3 rounded-xl bg-navy-900 hover:bg-navy-800 text-white font-semibold transition-colors">
      Volver al inicio
    </Link>
  </div>
);

export default NotFoundPage;
