import React from 'react';
import { Link } from 'react-router-dom';
import { useLeague } from '../contexts/LeagueContext';
import { Trophy, Users, ClipboardList, ArrowRight } from 'lucide-react';
import FlyerCarousel from '../components/FlyerCarousel';

import { getLeagueDefaultLogo } from '../utils/leagueUtils';
import { getLeaguePathId } from '../utils/leagueSlug';

const HomePage: React.FC = () => {
  const { leagues } = useLeague();
  
  // Ordenar: primero las conocidas, luego el resto por id ascendente
  const knownOrder = ['1', '2', '3', 'liga_masculina', 'lifufe', 'mundialito'];
  const orderedLeagues = [
    ...knownOrder.map(id => leagues.find(l => l.id === id)).filter(Boolean),
    ...leagues.filter(l => !knownOrder.includes(l.id)).sort((a, b) => {
      const idA = isNaN(Number(a.id)) ? 999 : Number(a.id);
      const idB = isNaN(Number(b.id)) ? 999 : Number(b.id);
      return idA - idB;
    })
  ];

  // Función para obtener la imagen de la liga
  const getLeagueLogo = (league: any) => {
    return league.logo || getLeagueDefaultLogo(league.id, league.name);
  };
  
  const features = [
    { icon: ClipboardList, title: 'Fixtures', text: 'Todos los partidos organizados por fecha.', color: 'from-primary-500 to-primary-600' },
    { icon: Trophy, title: 'Posiciones', text: 'Tablas actualizadas de cada zona y categoría.', color: 'from-accent-500 to-accent-600' },
    { icon: Users, title: 'Equipos', text: 'Información de los equipos de cada liga.', color: 'from-green-500 to-green-600' },
  ];

  return (
    <div className="space-y-10 sm:space-y-12 px-4 sm:px-0">
      {/* Carrusel de Flyers */}
      <section className="animate-fade-in max-w-5xl mx-auto">
        <FlyerCarousel />
      </section>

      {/* Ligas */}
      <section className="animate-fade-in max-w-5xl mx-auto">
        <div className="text-center mb-6 sm:mb-10">
          <h2 className="text-3xl md:text-5xl font-bold mb-2 sm:mb-4 gradient-text leading-[1.35] pb-1 sm:pb-3">
            Nuestras Ligas
          </h2>
          <p className="text-base sm:text-xl text-slate-600 max-w-2xl mx-auto">
            Elegí una liga para ver fixture y posiciones
          </p>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-6">
          {orderedLeagues.map((league, index) => {
            if (!league) return null;
            const logoSrc = getLeagueLogo(league);

            return (
              <Link
                key={league.id}
                to={`/league/${getLeaguePathId(league)}`}
                className="card group animate-slide-up flex flex-col items-center text-center p-4 sm:p-6 active:scale-[0.98]"
                style={{ animationDelay: `${index * 0.1}s` }}
              >
                <div className="relative mb-3 sm:mb-4">
                  <div className="absolute inset-0 bg-gradient-to-r from-primary-400 to-accent-400 rounded-full blur-lg opacity-40 group-hover:opacity-70 transition-opacity duration-300"></div>
                  <div className="relative w-20 h-20 sm:w-24 sm:h-24 bg-gradient-to-br from-gray-100 to-gray-200 rounded-full flex items-center justify-center overflow-hidden border-2 border-white shadow">
                    {logoSrc ? (
                      <img
                        src={logoSrc}
                        alt={league.name}
                        className="w-full h-full object-cover scale-110 group-hover:scale-125 transition-transform duration-300"
                      />
                    ) : (
                      <Trophy className="text-gray-400" size={40} />
                    )}
                  </div>
                </div>

                <h3 className="text-sm sm:text-lg font-bold leading-tight mb-2 group-hover:text-primary-600 transition-colors duration-300 flex-grow flex items-center">
                  {league.name}
                </h3>

                {league.description && (
                  <p className="hidden sm:block text-slate-600 text-sm mb-3 leading-relaxed">
                    {league.description}
                  </p>
                )}

                <span className="inline-flex items-center text-xs sm:text-sm font-semibold text-primary-700">
                  Ver liga
                  <ArrowRight size={16} className="ml-1 group-hover:translate-x-1 transition-transform duration-300" />
                </span>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Lo que ofrecemos */}
      <section className="relative max-w-5xl mx-auto bg-gradient-to-br from-slate-50 to-blue-50 px-4 py-6 sm:p-12 rounded-3xl shadow-md">
        <div className="absolute inset-0 bg-gradient-to-r from-primary-500/5 to-accent-500/5 rounded-3xl"></div>

        <div className="relative z-10">
          <div className="text-center mb-6 sm:mb-10">
            <h2 className="text-2xl md:text-5xl font-bold mb-2 sm:mb-4 gradient-text leading-[1.35]">
              Lo que ofrecemos
            </h2>
            <p className="text-sm sm:text-xl text-slate-600 max-w-2xl mx-auto">
              Toda la información que necesitás de tu liga
            </p>
          </div>

          <div className="grid grid-cols-3 gap-3 sm:gap-8">
            {features.map(({ icon: Icon, title, text, color }) => (
              <div key={title} className="text-center">
                <div className={`mx-auto w-12 h-12 sm:w-20 sm:h-20 mb-2 sm:mb-5 bg-gradient-to-br ${color} rounded-2xl flex items-center justify-center shadow-lg`}>
                  <Icon className="text-white w-6 h-6 sm:w-8 sm:h-8" />
                </div>
                <h3 className="font-bold text-sm sm:text-xl mb-1 sm:mb-3 text-slate-800">{title}</h3>
                <p className="text-slate-600 text-xs sm:text-base leading-snug sm:leading-relaxed">{text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
};

export default HomePage;
