import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { useLeague, Fixture } from '../contexts/LeagueContext';
import { getLeaguePathId, resolveLeagueIdFromSlug } from '../utils/leagueSlug';
import { Trophy, Newspaper, ArrowLeft, ChevronDown, ChevronRight, CalendarDays } from 'lucide-react';
import { cn } from '../utils/cn';
import PublicStandingsTable from '../components/league/PublicStandingsTable';
import { formatShortDate } from '../utils/dateUtils';
import { isLigaParticipando, getLeagueDefaultLogo } from '../utils/leagueUtils';

const LeaguePage: React.FC = () => {
  const { leagueId: routeLeagueId } = useParams<{ leagueId: string }>();
  const navigate = useNavigate();
  const {
    leagues,
    getLeague,
    zones,
    fixtures: globalFixtures,
    categories: allCategories,
    teams,
    getCategoriesByZone,
  } = useLeague();

  const leagueId = useMemo(
    () => resolveLeagueIdFromSlug(routeLeagueId || '', leagues),
    [routeLeagueId, leagues]
  );

  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [selectedZoneId, setSelectedZoneId] = useState<string | null>(null);
  const [searchParams] = useSearchParams();
  const [viewMode, setViewMode] = useState<'init' | 'fixture' | 'standings'>(
    searchParams.get('ver') === 'posiciones' ? 'standings' : 'init'
  );
  const [sortedFixtures, setSortedFixtures] = useState<Fixture[]>([]);

  // Función de ordenamiento robusta
  const getFixtureOrder = useCallback((fixture: Fixture) => {
    const dateNumbers = fixture.date?.match(/\d+/g)?.map(Number) || [9999];
    return {
      primary: Math.min(...dateNumbers),
      secondary: fixture.date || '',
      zone: Number(zones.find(z => z.id === fixture.zoneId)?.name?.match(/\d+/)?.[0] || 9999)
    };
  }, [zones]);

  // Ordenamiento principal
  const sortFixtures = useCallback((fixturesToSort: Fixture[]) => {
    return [...fixturesToSort].sort((a, b) => {
      const orderA = getFixtureOrder(a);
      const orderB = getFixtureOrder(b);
      if (orderA.primary !== orderB.primary) return orderA.primary - orderB.primary;
      if (orderA.secondary !== orderB.secondary) return orderA.secondary.localeCompare(orderB.secondary);
      return orderA.zone - orderB.zone;
    });
  }, [getFixtureOrder]);

  // Cargar y ordenar fixtures
  useEffect(() => {
    const leagueFixtures = globalFixtures.filter(f => f.leagueId === leagueId);
    setSortedFixtures(sortFixtures(leagueFixtures));
  }, [globalFixtures, leagueId, sortFixtures, zones, getFixtureOrder]);

  // Get league data
  const league = getLeague(leagueId || '');
  const ligaParticipando = isLigaParticipando(leagueId, league?.name);

  // Redirigir a la URL canónica si el nombre del torneo cambió
  useEffect(() => {
    if (!league || !routeLeagueId) return;

    const canonicalSlug = getLeaguePathId(league);
    if (routeLeagueId !== canonicalSlug) {
      navigate(`/league/${canonicalSlug}`, { replace: true });
    }
  }, [league, routeLeagueId, navigate]);

  // Get categories for this league
  const categories = useMemo(() => allCategories.filter(cat => cat.leagueId === leagueId), [allCategories, leagueId]);
  
  // Filtrar y ordenar zonas por liga
  const sortedZones = useMemo(() => {
    const leagueZones = zones.filter(z => z.leagueId === leagueId);
    return [...leagueZones].sort((a, b) => {
      const nA = extractFirstZoneNumber(a.name);
      const nB = extractFirstZoneNumber(b.name);
      if (nA !== nB) return nA - nB;
      return a.name.localeCompare(b.name);
    });
  }, [zones, leagueId]);
  
  // Set initial selected category for ligas que usan categoría → zona
  React.useEffect(() => {
    if (ligaParticipando) return;
    if (!selectedCategoryId && categories.length > 0) {
      setSelectedCategoryId(categories[0].id);
    }
  }, [categories, selectedCategoryId, ligaParticipando]);

  // Liga Participando: auto-seleccionar zona y categoría (zona → categoría)
  useEffect(() => {
    if (!ligaParticipando || !leagueId) return;

    const leagueZones = zones.filter((zone) => String(zone.leagueId) === String(leagueId));

    if (!selectedZoneId && leagueZones.length > 0) {
      setSelectedZoneId(leagueZones[0].id);
      return;
    }

    if (selectedZoneId && !selectedCategoryId) {
      const zoneCategories = getCategoriesByZone(selectedZoneId);
      if (zoneCategories.length > 0) {
        setSelectedCategoryId(zoneCategories[0].id);
      }
    }
  }, [
    ligaParticipando,
    leagueId,
    zones,
    selectedZoneId,
    selectedCategoryId,
    getCategoriesByZone,
  ]);

  // Auto-seleccionar una zona válida para la categoría elegida (resto de ligas)
  useEffect(() => {
    if (!selectedCategoryId || ligaParticipando) return;

    const categoryZones = zones.filter(
      (zone) => String(zone.categoryId) === String(selectedCategoryId) && String(zone.leagueId) === String(leagueId)
    );

    if (categoryZones.length === 0) {
      setSelectedZoneId(null);
      return;
    }

    const zoneStillValid = selectedZoneId && categoryZones.some((zone) => zone.id === selectedZoneId);
    if (!zoneStillValid) {
      setSelectedZoneId(categoryZones[0].id);
    }
  }, [selectedCategoryId, selectedZoneId, zones, leagueId]);
  
  // NUEVO: Si es mundialito, ir directo a la tabla de posiciones
  useEffect(() => {
    if (league && (league.id === 'mundialito' || league.id === '3')) {
      setViewMode('standings');
    }
  }, [league]);
  
  if (!league) {
    return <div className="text-center py-12">Liga no encontrada</div>;
  }
  
  // Sort categories based on league
  const sortedCategories = [...categories].sort((a, b) => {
    const getCatYear = (name: string) => {
      const match = name.match(/\d+/);
      return match ? parseInt(match[0], 10) : 0;
    };
    const yearA = getCatYear(a.name);
    const yearB = getCatYear(b.name);
    
    if (yearA !== yearB) {
      return yearA - yearB; // Orden creciente
    }
    return a.name.localeCompare(b.name);
  });
  
  const leagueLogo = (league as { logo?: string }).logo || getLeagueDefaultLogo(league.id, league.name);
  const esMundialito = league.id === 'mundialito' || league.id === '3';
  const sinFixture = (league.name || '').toLowerCase().includes('lobitos');

  const volver = () => {
    setViewMode('init');
    window.scrollTo({ top: 0 });
  };

  const LogoLiga = ({ size }: { size: string }) => (
    <div className={cn(size, 'rounded-full bg-white ring-2 ring-white overflow-hidden flex items-center justify-center flex-shrink-0')}>
      {leagueLogo ? (
        <img src={leagueLogo} alt="" className="w-full h-full object-cover" />
      ) : (
        <Trophy className="text-amber-500 w-1/2 h-1/2" />
      )}
    </div>
  );

  // Banda superior oscura de cada vista
  const Banda = ({ titulo, children }: { titulo: string; children?: React.ReactNode }) => (
    <div className="-mt-4 sm:mt-0 bg-navy-900 text-white sm:rounded-2xl px-4 sm:px-6 pt-4 pb-5 sm:py-6">
      {!esMundialito && (
        <button onClick={volver} className="inline-flex items-center gap-1 text-sm text-navy-300 hover:text-white -ml-1 px-1 py-1">
          <ArrowLeft size={16} /> Volver
        </button>
      )}
      <div className="flex items-center gap-3 mt-2 anim-fade-up">
        <LogoLiga size="w-11 h-11 sm:w-12 sm:h-12" />
        <div className="min-w-0">
          <h1 className="font-display text-[28px] sm:text-4xl font-extrabold uppercase text-white leading-none tracking-wide">{titulo}</h1>
          <p className="text-navy-300 text-sm mt-1 truncate">{league.name}</p>
        </div>
      </div>
      {children}
    </div>
  );

  // Portada de la liga: elegir qué ver
  if (viewMode === 'init' && !esMundialito) {
    const opciones = [
      ...(!sinFixture
        ? [{ key: 'fixture' as const, icon: CalendarDays, titulo: 'Fixture', texto: 'Partidos de cada fecha' }]
        : []),
      { key: 'standings' as const, icon: Trophy, titulo: 'Tabla de posiciones', texto: 'Todas las zonas y categorías' },
    ];
    return (
      <div className="max-w-3xl mx-auto min-h-[65vh]">
        <div className="-mt-4 sm:mt-0 bg-gradient-to-br from-navy-900 to-navy-800 text-white sm:rounded-2xl px-5 pt-8 pb-16 text-center relative overflow-hidden">
          <div className="pointer-events-none absolute -right-20 -bottom-20 w-64 h-64 rounded-full border-[3px] border-white/[0.06]" />
          <div className="flex justify-center anim-pop">
            <LogoLiga size="w-24 h-24" />
          </div>
          <h1 style={{ animationDelay: '.1s' }} className="anim-fade-up font-display text-4xl sm:text-5xl font-extrabold uppercase text-white leading-none mt-4 tracking-wide">
            {league.name}
          </h1>
          <p style={{ animationDelay: '.18s' }} className="anim-fade-up text-navy-300 mt-2">¿Qué querés ver?</p>
        </div>
        <div className="px-4 sm:px-6 -mt-10 relative grid gap-3 sm:grid-cols-2">
          {opciones.map(({ key, icon: Icon, titulo, texto }, i) => (
            <button
              key={key}
              onClick={() => setViewMode(key)}
              style={{ animationDelay: `${0.25 + i * 0.08}s` }}
              className="anim-fade-up lift group flex items-center gap-4 bg-white rounded-2xl p-4 text-left shadow-[0_1px_2px_rgba(15,23,42,.06),0_8px_24px_rgba(15,23,42,.08)] hover:shadow-[0_1px_2px_rgba(15,23,42,.08),0_12px_32px_rgba(15,23,42,.14)] active:scale-[0.99] transition"
            >
              <div className={cn('w-12 h-12 rounded-xl flex items-center justify-center flex-shrink-0', key === 'standings' ? 'bg-green-500 text-green-950' : 'bg-navy-900 text-white')}>
                <Icon size={22} />
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-bold text-slate-900 text-lg leading-tight">{titulo}</p>
                <p className="text-sm text-slate-500">{texto}</p>
              </div>
              <ChevronRight className="text-slate-300 group-hover:text-navy-700" size={20} />
            </button>
          ))}
        </div>
      </div>
    );
  }

  // Fixture de la liga
  if (viewMode === 'fixture') {
    const leagueFixtures = sortedFixtures.filter(f => f.leagueId === leagueId);
    const uniqueDates = Array.from(new Set(leagueFixtures.map(f => f.matchDate)))
      .sort((a, b) => new Date(a).getTime() - new Date(b).getTime());
    const nombreEquipo = (id: string) => teams.find(t => t.id === id)?.name || 'Equipo ' + id;

    return (
      <div className="max-w-3xl mx-auto min-h-[65vh]">
        <Banda titulo="Fixture" />
        <div className="px-3 sm:px-0 mt-4 sm:mt-6">
          {leagueFixtures.length === 0 ? (
            <div className="text-center py-14 px-4 text-slate-500 bg-white rounded-2xl border border-slate-200/70">
              <CalendarDays className="mx-auto mb-3 w-10 h-10 text-slate-300" />
              Todavía no hay fixtures cargados para esta liga.
            </div>
          ) : (
            <div className="space-y-8">
              {uniqueDates.map(dateKey => {
                const fixturesForDate = leagueFixtures
                  .filter(f => f.matchDate === dateKey)
                  .sort((a, b) => extractFirstZoneNumber(a.texto_central || '') - extractFirstZoneNumber(b.texto_central || ''));
                return (
                  <section key={dateKey} data-reveal>
                    <div className="flex items-baseline justify-between px-1 mb-3">
                      <h2 className="font-display text-2xl font-extrabold uppercase text-navy-900 tracking-wide">
                        {fixturesForDate[0]?.date || 'Fecha'}
                      </h2>
                      <span className="text-sm text-slate-500">{formatShortDate(dateKey)}</span>
                    </div>
                    <div className="space-y-3">
                      {fixturesForDate.map((fixture) => (
                        <div key={fixture.id} className="bg-white rounded-2xl overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,.06),0_8px_24px_rgba(15,23,42,.05)]">
                          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-slate-100">
                            <h3 className="font-sans font-bold text-slate-900 text-base tracking-normal">{fixture.texto_central || 'Zona'}</h3>
                            {fixture.leyenda && (
                              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-navy-700 bg-navy-50 px-2.5 py-1 rounded-full">
                                <Newspaper size={13} /> {fixture.leyenda}
                              </span>
                            )}
                          </div>
                          {fixture.matches.length === 0 ? (
                            <p className="text-center py-6 text-slate-400 text-sm">No hay partidos para este fixture.</p>
                          ) : (
                            <ul className="divide-y divide-slate-100">
                              {fixture.matches.map((match, idx) => (
                                <li key={match.id || idx} className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 px-4 py-3 text-sm">
                                  <span className="font-semibold text-slate-900 truncate">{nombreEquipo(match.homeTeamId)}</span>
                                  <span className="text-[11px] font-bold text-slate-400 bg-slate-100 rounded-md px-2 py-0.5">VS</span>
                                  <span className="font-semibold text-slate-900 truncate text-right">{nombreEquipo(match.awayTeamId)}</span>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      ))}
                    </div>
                  </section>
                );
              })}
              <p className="text-center text-xs text-slate-400 pb-2">
                Los horarios pueden cambiar. Consultá siempre la información oficial de tu escuela.
              </p>
            </div>
          )}
        </div>
      </div>
    );
  }

  // Tabla de posiciones
  const chipCls = (activo: boolean) =>
    cn(
      'px-4 py-2 rounded-full text-sm font-semibold whitespace-nowrap transition-colors flex-shrink-0',
      activo ? 'bg-navy-900 text-white sm:border sm:border-navy-900' : 'bg-slate-100 text-slate-700 hover:bg-slate-200 sm:bg-white sm:border sm:border-slate-200 sm:hover:border-slate-300'
    );
  const porId = (a: { id: string }, b: { id: string }) => Number(a.id) - Number(b.id);

  const categoriasDeZona = selectedZoneId ? [...getCategoriesByZone(selectedZoneId)].sort(porId) : [];
  const zonasDeCategoria = selectedCategoryId
    ? zones.filter(z => String(z.categoryId) === String(selectedCategoryId) && String(z.leagueId) === String(leagueId))
    : [];
  const categoriaActual = allCategories.find(c => c.id === selectedCategoryId);

  const elegirZona = (zoneId: string) => {
    setSelectedZoneId(zoneId);
    const cats = [...getCategoriesByZone(zoneId)].sort(porId);
    setSelectedCategoryId(cats[0]?.id || null);
  };

  return (
    <div className="max-w-3xl mx-auto">
      <Banda titulo="Posiciones">
        {ligaParticipando && sortedZones.length > 0 && (
          <label className="relative block mt-4">
            <span className="absolute left-4 top-2 text-[10px] font-bold uppercase tracking-widest text-navy-300 pointer-events-none">Zona</span>
            <select
              value={selectedZoneId || ''}
              onChange={(e) => elegirZona(e.target.value)}
              className="w-full appearance-none bg-white/10 hover:bg-white/[0.14] border border-white/20 rounded-xl pl-4 pr-10 pt-6 pb-2.5 text-base font-semibold text-white focus:outline-none focus:ring-2 focus:ring-green-400"
            >
              {sortedZones.map(z => (
                <option key={z.id} value={z.id} className="text-slate-900">{z.name}</option>
              ))}
            </select>
            <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 text-white pointer-events-none" size={20} />
          </label>
        )}
      </Banda>

      {/* Chips de categoría (y de zona si la categoría tiene varias) */}
      <div className="bg-white sm:bg-transparent border-b border-slate-200 sm:border-0">
        <div className="chips-scroll flex gap-2 px-4 sm:px-0 py-3 sm:pt-5 sm:flex-wrap [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {(ligaParticipando ? categoriasDeZona : sortedCategories).map(cat => (
            <button key={cat.id} onClick={() => setSelectedCategoryId(cat.id)} className={chipCls(cat.id === selectedCategoryId)}>
              {cat.name.trim()}
            </button>
          ))}
        </div>
        {!ligaParticipando && zonasDeCategoria.length > 1 && (
          <div className="chips-scroll flex gap-2 px-4 sm:px-0 pb-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {zonasDeCategoria.map(z => (
              <button
                key={z.id}
                onClick={() => setSelectedZoneId(z.id)}
                className={cn(
                  'px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap border transition-colors',
                  z.id === selectedZoneId ? 'border-navy-900 text-navy-900 bg-navy-50' : 'border-slate-200 text-slate-600'
                )}
              >
                {z.name}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="px-3 sm:px-0 mt-3 sm:mt-2">
        {selectedCategoryId && selectedZoneId ? (
          <PublicStandingsTable
            key={`${selectedZoneId}-${selectedCategoryId}`}
            leagueId={league.id}
            zoneId={selectedZoneId}
            categoryId={selectedCategoryId}
            title={categoriaActual?.name}
          />
        ) : (
          <div className="text-center py-12 text-slate-500 bg-white rounded-2xl">
            {sortedZones.length === 0 && categories.length === 0
              ? 'Todavía no hay posiciones cargadas para esta liga.'
              : 'Elegí una categoría para ver la tabla.'}
          </div>
        )}
        <p className="text-center text-xs text-slate-400 mt-4 mb-2">Las posiciones se actualizan después de cada fecha.</p>
      </div>
    </div>
  );
};

export default LeaguePage;

// No necesitamos modificar más este archivo ya que el botón de exportar CSV
// está incluido directamente en el componente StandingsTable

// Utilidad para extraer el primer número de un string (nombre de zona)
function extractFirstZoneNumber(zoneName: string): number {
  if (!zoneName) return 9999;
  // Caso 1: Formato "Zona X-Y"
  const rangeMatch = zoneName.match(/Zona\s*(\d+)\s*-\s*(\d+)/i);
  if (rangeMatch) return parseInt(rangeMatch[1]);
  // Caso 2: Formato "Zona X"
  const singleMatch = zoneName.match(/Zona\s*(\d+)/i);
  if (singleMatch) return parseInt(singleMatch[1]);
  // Caso 3: Solo números "X-Y"
  const simpleRange = zoneName.match(/(\d+)\s*-\s*(\d+)/);
  if (simpleRange) return parseInt(simpleRange[1]);
  // Caso 4: Solo número
  const simpleNumber = zoneName.match(/\d+/);
  if (simpleNumber) return parseInt(simpleNumber[0]);
  // Default para zonas sin número
  return 9999;
}
