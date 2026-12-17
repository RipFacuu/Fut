import React from 'react';
import { Facebook, Instagram, Phone } from 'lucide-react';

const Footer: React.FC = () => {
  const currentYear = new Date().getFullYear();

  const redes = [
    { href: 'https://www.facebook.com/liga.participando', label: 'Facebook Liga Participando', icon: Facebook },
    { href: 'https://www.instagram.com/liga_participando/', label: 'Instagram Liga Participando', icon: Instagram },
    { href: 'https://www.instagram.com/li.fu.fe_ligafem?igsh=MXUzeDhoMjRkb2xwYQ==', label: 'Instagram LIFUFE', icon: Instagram },
  ];

  return (
    <footer className="bg-navy-950 text-navy-200">
      <div className="container mx-auto px-4 py-8">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-5">
          <div>
            <h3 className="text-xs font-bold uppercase tracking-widest text-navy-400 mb-2">Contacto</h3>
            <a href="https://wa.me/543514594519" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 text-sm hover:text-white">
              <Phone size={16} /> (+54) 351 459-4519
            </a>
            </div>
          <div className="flex gap-2">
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

        <div className="border-t border-white/5 mt-6 pt-5 flex flex-col sm:flex-row justify-between gap-2 text-xs text-navy-400">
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
