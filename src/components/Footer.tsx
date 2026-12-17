import React from 'react';
import { Link } from 'react-router-dom';
import { Facebook, Instagram, Phone } from 'lucide-react';
import { useLeague } from '../contexts/LeagueContext';
import { getLeaguePathId } from '../utils/leagueSlug';

const Footer: React.FC = () => {
  const currentYear = new Date().getFullYear();
  const { leagues } = useLeague();
  const sortedLeagues = [...leagues].sort((a, b) => Number(a.id) - Number(b.id));

  const redes = [
    { href: 'https://www.facebook.com/liga.participando', label: 'Facebook Liga Participando', icon: Facebook },
    { href: 'https://www.instagram.com/liga_participando/', label: 'Instagram Liga Participando', icon: Instagram },
    { href: 'https://www.instagram.com/li.fu.fe_ligafem?igsh=MXUzeDhoMjRkb2xwYQ==', label: 'Instagram LIFUFE', icon: Instagram },
  ];

  return (
    <footer className="bg-navy-950 text-navy-200">
      <div className="container mx-auto px-4 py-10">
        <div className="grid gap-8 sm:grid-cols-3">
          <div>
            <div className="flex items-center gap-3">
              <img src="/liga_participando.jpeg" alt="" className="w-10 h-10 rounded-full ring-2 ring-white/80" />
              <span className="font-display text-xl font-extrabold uppercase tracking-wide text-white">
                Liga Participando
              </span>
            </div>
            <p className="text-sm text-navy-300 mt-3 max-w-xs">
              Escuelas de fútbol infantil. Fixture, posiciones e inscripción de jugadores.
            </p>
          </div>

          <div>
            <h3 className="text-xs font-bold uppercase tracking-widest text-navy-400 mb-3">Torneos</h3>
            <ul className="space-y-2 text-sm">
              {sortedLeagues.map((l) => (
                <li key={l.id}>
                  <Link to={`/league/${getLeaguePathId(l)}`} className="hover:text-white transition-colors">
                    {l.name}
                  </Link>
                </li>
              ))}
              <li>
                <Link to="/inscripcion" className="hover:text-white transition-colors">Lista de buena fe</Link>
              </li>
              <li>
                <Link to="/escuela" className="hover:text-white transition-colors">Acceso escuelas</Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-bold uppercase tracking-widest text-navy-400 mb-3">Contacto</h3>
            <a href="https://wa.me/543514594519" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 text-sm hover:text-white">
              <Phone size={16} /> (+54) 351 459-4519
            </a>
            <div className="flex gap-2 mt-4">
              {redes.map(({ href, label, icon: Icon }) => (
                <a
                  key={href}
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={label}
                  aria-label={label}
                  className="w-10 h-10 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center text-navy-100 hover:text-white transition-colors"
                >
                  <Icon size={18} />
                </a>
              ))}
            </div>
          </div>
        </div>

        <div className="border-t border-white/5 mt-8 pt-6 flex flex-col sm:flex-row justify-between gap-2 text-xs text-navy-400">
          <p>&copy; {currentYear} Liga Participando. Todos los derechos reservados.</p>
          <p>
            Desarrollado por{' '}
            <a href="https://github.com/RipFacuu" target="_blank" rel="noopener noreferrer" className="text-navy-200 hover:text-white">
              Facundo Aguirre
            </a>
          </p>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
