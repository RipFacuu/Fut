import React, { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { Menu, X, LogOut, LayoutDashboard } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { cn } from '../utils/cn';
import { useLeague } from '../contexts/LeagueContext';
import { getLeaguePathId } from '../utils/leagueSlug';

const shortName = (name: string) =>
  name
    .replace(/de verano \d{4}/i, '')
    .replace(/["“”]/g, '')
    .replace(/^torneo\s+/i, '')
    .trim();

const Header: React.FC = () => {
  const { isAuthenticated, logout } = useAuth();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const { leagues } = useLeague();
  const ordered = [...leagues].sort((a, b) => Number(a.id) - Number(b.id));

  useEffect(() => setIsMenuOpen(false), [location.pathname]);

  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  const linkCls = ({ isActive }: { isActive: boolean }) =>
    cn(
      'px-3 py-2 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap',
      isActive ? 'bg-white/10 text-white' : 'text-navy-200 hover:text-white hover:bg-white/5'
    );
  const mobileCls = ({ isActive }: { isActive: boolean }) =>
    cn(
      'px-4 py-3 rounded-xl text-base font-semibold transition-colors',
      isActive ? 'bg-white/10 text-white' : 'text-navy-100 active:bg-white/10'
    );

  return (
    <header className={cn('sticky top-0 z-40 bg-navy-900/95 backdrop-blur text-white border-b border-white/5 transition-shadow duration-300', scrolled && 'shadow-[0_6px_24px_rgba(7,18,43,.35)]')}>
      <div className="container mx-auto px-4">
        <div className="flex items-center justify-between h-16 lg:h-[72px] gap-4">
          <Link to="/" className="flex items-center gap-3 min-w-0">
            <img
              src="/liga_participando.jpeg"
              alt="Liga Participando"
              className="w-10 h-10 lg:w-11 lg:h-11 rounded-full object-cover ring-2 ring-white flex-shrink-0"
            />
            <div className="leading-none min-w-0">
              <span className="block font-display text-xl lg:text-2xl font-extrabold uppercase tracking-wide">
                Liga Participando
              </span>
              <span className="block text-[11px] lg:text-xs text-navy-300 font-medium mt-0.5">
                Escuelas de fútbol infantil
              </span>
            </div>
          </Link>

          {/* Escritorio */}
          <nav className="hidden lg:flex items-center gap-1">
            <NavLink to="/" className={linkCls} end>
              Inicio
            </NavLink>
            {ordered.map((league) => (
              <NavLink key={league.id} to={`/league/${getLeaguePathId(league)}`} className={linkCls}>
                {shortName(league.name)}
              </NavLink>
            ))}
            <NavLink
              to="/escuela"
              className={({ isActive }) =>
                cn(
                  'ml-2 px-4 py-2 rounded-lg text-sm font-bold border transition-colors whitespace-nowrap',
                  isActive ? 'bg-white text-navy-900 border-white' : 'border-white/30 text-white hover:bg-white/10'
                )
              }
            >
              Ingreso escuelas / clubes
            </NavLink>
            <NavLink
              to="/inscripcion"
              className={({ isActive }) =>
                cn(
                  'ml-2 px-4 py-2 rounded-lg text-sm font-bold transition-colors',
                  isActive ? 'bg-green-400 text-green-950' : 'bg-green-500 text-green-950 hover:bg-green-400'
                )
              }
            >
              Inscribir jugador
            </NavLink>
            {isAuthenticated ? (
              <>
                <Link to="/admin" className="ml-1 p-2 rounded-lg text-navy-200 hover:text-white hover:bg-white/5" title="Panel admin">
                  <LayoutDashboard size={18} />
                </Link>
                <button onClick={handleLogout} className="p-2 rounded-lg text-navy-200 hover:text-white hover:bg-white/5" title="Salir">
                  <LogOut size={18} />
                </button>
              </>
            ) : null}
          </nav>

          <button
            className="lg:hidden p-2 -mr-2 rounded-lg text-white active:bg-white/10"
            onClick={() => setIsMenuOpen((v) => !v)}
            aria-label={isMenuOpen ? 'Cerrar menú' : 'Abrir menú'}
          >
            {isMenuOpen ? <X size={26} /> : <Menu size={26} />}
          </button>
        </div>
      </div>

      {/* Celular */}
      {isMenuOpen && (
        <div className="lg:hidden border-t border-white/10 bg-navy-900 pb-4 anim-slide-down">
          <nav className="container mx-auto px-4 pt-3 flex flex-col gap-1">
            <NavLink to="/" className={mobileCls} end>
              Inicio
            </NavLink>
            {ordered.map((league) => (
              <NavLink key={league.id} to={`/league/${getLeaguePathId(league)}`} className={mobileCls}>
                {league.name}
              </NavLink>
            ))}
            <NavLink
              to="/inscripcion"
              className="mt-2 px-4 py-3 rounded-xl text-base font-bold bg-green-500 text-green-950 text-center"
            >
              Inscribir jugador
            </NavLink>
            <NavLink
              to="/escuela"
              className="mt-2 px-4 py-3 rounded-xl text-base font-bold border border-white/30 text-white text-center"
            >
              Ingreso escuelas / clubes
            </NavLink>
            {isAuthenticated && (
            <div className="flex gap-2 mt-3 pt-3 border-t border-white/10">
                <>
                  <Link to="/admin" className="flex-1 text-center px-4 py-2.5 rounded-xl text-sm font-semibold text-navy-100 bg-white/5">
                    Panel admin
                  </Link>
                  <button onClick={handleLogout} className="px-4 py-2.5 rounded-xl text-sm font-semibold text-red-300 bg-white/5">
                    Salir
                  </button>
                </>
            </div>
            )}
          </nav>
        </div>
      )}
    </header>
  );
};

export default Header;
