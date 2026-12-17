import { useEffect } from 'react';

/** Muestra con una animación suave los elementos con [data-reveal] cuando entran en pantalla. */
const RevealObserver: React.FC = () => {
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return;
    const root = document.documentElement;
    root.classList.add('reveal-on');

    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add('is-visible');
            io.unobserve(e.target);
          }
        });
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.05 }
    );

    const observar = () =>
      document.querySelectorAll('[data-reveal]:not(.is-visible):not([data-observed])').forEach((el) => {
        el.setAttribute('data-observed', '');
        io.observe(el);
      });
    observar();
    const mo = new MutationObserver(observar);
    mo.observe(document.body, { childList: true, subtree: true });

    return () => {
      mo.disconnect();
      io.disconnect();
      root.classList.remove('reveal-on');
    };
  }, []);
  return null;
};

export default RevealObserver;
