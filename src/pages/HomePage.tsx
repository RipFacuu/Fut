import React from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Trophy, UserPlus } from 'lucide-react';
import { useLeague } from '../contexts/LeagueContext';
import FlyerCarousel from '../components/FlyerCarousel';
import { getLeagueDefaultLogo } from '../utils/leagueUtils';
import { getLeaguePathId } from '../utils/leagueSlug';

const descripcionLiga = (name: string) => {
  const n = name.toLowerCase();
  if (n.includes('participando')) return 'Super Liga, Participando y Proyección';
  if (n.includes('lifufe')) return 'Liga de fútbol femenino';
  if (n.includes('mundialito')) return 'Torneo de verano';
  if (n.includes('cup')) return 'Torneo';
  return 'Fixture y posiciones';
};

const HomePage: React.FC = () => {
  const { leagues } = useLeague();
  const ordered = [...leagues].sort((a, b) => {
    const idA = isNaN(Number(a.id)) ? 999 : Number(a.id);
    const idB = isNaN(Number(b.id)) ? 999 : Number(b.id);
    return idA - idB;
  });

  return (
    <div className="pb-12">
      {/* Portada */}
      <section className="relative overflow-hidden bg-gradient-to-br from-navy-900 via-navy-800 to-[#0f3d2a] text-white">
        <div className="pointer-events-none absolute -right-24 -bottom-24 w-[420px] h-[420px] rounded-full border-[3px] border-white/[0.06]" />
        <div className="pointer-events-none absolute -right-8 -bottom-8 w-[200px] h-[200px] rounded-full border-[3px] border-white/[0.06]" />
        <div className="container mx-auto px-4 pt-10 pb-24 sm:pt-16 sm:pb-32 relative lg:flex lg:items-center lg:justify-between">
          <img
            src="/liga_participando.jpeg"
            alt=""
            style={{ animationDelay: '.15s' }}
            className="anim-pop hidden lg:block order-2 w-72 h-72 xl:w-80 xl:h-80 rounded-full ring-8 ring-white/10 shadow-2xl object-cover"
          />
          <div className="max-w-2xl">
            <span className="anim-fade-up inline-block text-[11px] sm:text-xs font-bold tracking-[0.18em] uppercase text-green-400 bg-green-400/10 px-3 py-1.5 rounded-full">
              Temporada {new Date().getFullYear()}
            </span>
            <h1 style={{ animationDelay: '.08s' }} className="anim-fade-up font-display font-extrabold uppercase text-white text-[44px] leading-[0.95] sm:text-7xl mt-4 mb-4 tracking-tight">
              Toda la liga,
              <br />
              en un solo lugar
            </h1>
            <p style={{ animationDelay: '.16s' }} className="anim-fade-up text-navy-200 text-base sm:text-lg max-w-lg">
              Posiciones actualizadas, fixture e inscripción de jugadores de las escuelas de fútbol infantil.
            </p>
            <div style={{ animationDelay: '.24s' }} className="anim-fade-up flex flex-col sm:flex-row gap-3 mt-7 sm:max-w-xs">
              <Link
                to="/inscripcion"
                className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl bg-green-500 hover:bg-green-400 active:scale-[0.98] text-green-950 font-bold transition"
              >
                <UserPlus size={18} /> Inscribir jugador
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Torneos */}
      <section className="container mx-auto px-4 -mt-14 sm:-mt-20 relative">
        <div className="grid gap-3 sm:gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {ordered.map((league, i) => {
            const logo = (league as { logo?: string }).logo || getLeagueDefaultLogo(league.id, league.name);
            return (
              <Link
                key={league.id}
                to={`/league/${getLeaguePathId(league)}`}
                style={{ animationDelay: `${0.3 + i * 0.07}s` }}
                className="anim-fade-up lift group flex items-center gap-4 bg-white rounded-2xl p-3.5 sm:p-4 shadow-[0_1px_2px_rgba(15,23,42,.06),0_8px_24px_rgba(15,23,42,.06)] hover:shadow-[0_1px_2px_rgba(15,23,42,.08),0_12px_32px_rgba(15,23,42,.12)] transition-shadow"
              >
                <div className="w-14 h-14 rounded-full border border-slate-200 overflow-hidden flex-shrink-0 bg-amber-50 flex items-center justify-center">
                  {logo ? (
                    <img src={logo} alt="" className="w-full h-full object-cover" />
                  ) : (
                    <Trophy className="text-amber-500" size={26} />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-slate-900 leading-tight">{league.name}</p>
                  <p className="text-sm text-slate-500 mt-0.5 leading-snug">{descripcionLiga(league.name)}</p>
                </div>
                <ChevronRight className="text-slate-300 group-hover:text-navy-700 group-hover:translate-x-0.5 transition flex-shrink-0" size={20} />
              </Link>
            );
          })}
        </div>
      </section>

      {/* Flyers (si hay cargados) */}
      <section className="container mx-auto px-4 mt-8 max-w-5xl empty:hidden">
        <FlyerCarousel />
      </section>

    </div>
  );
};

export default HomePage;
