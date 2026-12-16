import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useLeague, Fixture } from '../contexts/LeagueContext';
import { getLeaguePathId, resolveLeagueIdFromSlug } from '../utils/leagueSlug';
import CategoryPanel from '../components/league/CategoryPanel';
import FixtureList from '../components/league/FixtureList';
import StandingsTable from '../components/league/StandingsTable';
import TeamList from '../components/league/TeamList';
import { Trophy, Users, ClipboardList, Newspaper, ArrowLeft } from 'lucide-react';
import { cn } from '../utils/cn';
import ZonePanel from '../components/league/ZonePanel';
import PublicStandingsTable from '../components/league/PublicStandingsTable';
import { formatShortDate } from '../utils/dateUtils';
import { isLigaParticipando, getLeagueDefaultLogo } from '../utils/leagueUtils';

type Tab = 'fixtures' | 'results' | 'standings' | 'teams';

const LeaguePage: React.FC = () => {
  const { leagueId: routeLeagueId } = useParams<{ leagueId: string }>();
  const navigate = useNavigate();
  const {
    leagues,
    getLeague,
    refreshFixtures,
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

  const [activeTab, setActiveTab] = useState<Tab>('fixtures');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [selectedZoneId, setSelectedZoneId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [viewMode, setViewMode] = useState<'init' | 'fixture' | 'standings'>('init');
  const [sortedFixtures, setSortedFixtures] = useState<Fixture[]>([]);
  const standingsRef = useRef<HTMLDivElement>(null);
  const pendingScrollRef = useRef(false);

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
    // Debug
    console.log('Fixtures ordenados:', sortFixtures(leagueFixtures).map(f => ({
      date: f.date,
      order: getFixtureOrder(f),
      zone: zones.find(z => z.id === f.zoneId)?.name
    })));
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
  
  // Scroll automático a la tabla de posiciones cuando se selecciona categoría y zona
  useEffect(() => {
    if (!pendingScrollRef.current || !selectedCategoryId || !selectedZoneId) return;
    pendingScrollRef.current = false;
    const t = window.setTimeout(() => {
      standingsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 120);
    return () => window.clearTimeout(t);
  }, [selectedCategoryId, selectedZoneId]);
  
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
  
  // Mover getLeagueIcon antes de cualquier uso
  const getLeagueIcon = () => {
    if (ligaParticipando) {
      return <Trophy size={32} className="text-primary-600" />;
    }
    switch (league.id) {
      case 'lifufe':
        return <Users size={32} className="text-accent-600" />;
      case 'mundialito':
        return <ClipboardList size={32} className="text-secondary-600" />;
      default:
        return <Trophy size={32} className="text-primary-600" />;
    }
  };
  
  const leagueLogo = (league as { logo?: string }).logo || getLeagueDefaultLogo(league.id, league.name);

  // NUEVO: Mostrar selector visual inicial SOLO si no es mundialito
  if (viewMode === 'init' && league.id !== 'mundialito') {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] px-4 py-8">
        <div className="relative mb-4">
          <div className="absolute inset-0 bg-gradient-to-r from-primary-400 to-accent-400 rounded-full blur-lg opacity-40"></div>
          <div className="relative w-24 h-24 rounded-full bg-white border-2 border-white shadow-lg overflow-hidden flex items-center justify-center">
            {leagueLogo ? (
              <img src={leagueLogo} alt={league.name} className="w-full h-full object-cover scale-110" />
            ) : (
              <Trophy size={40} className="text-primary-500" />
            )}
          </div>
        </div>
        <h1 className="text-2xl sm:text-3xl font-bold text-center mb-1">{league.name}</h1>
        <p className="text-slate-500 text-center mb-8">¿Qué querés ver?</p>
        <div className="flex flex-col md:flex-row gap-4 w-full max-w-sm md:max-w-xl">
          {/* En Copa Lobitos ocultamos el botón de Fixture y dejamos solo Tabla de Posiciones */}
          {!(league.name && league.name.toLowerCase().includes('lobitos')) && (
            <button
              className="flex-1 flex items-center justify-center gap-3 px-6 py-5 rounded-2xl bg-gradient-to-r from-blue-500 to-indigo-600 text-white text-lg font-semibold shadow-lg hover:scale-105 active:scale-[0.98] transition-all"
              onClick={() => setViewMode('fixture')}
            >
              <ClipboardList size={22} />
              Fixture
            </button>
          )}
          <button
            className="flex-1 flex items-center justify-center gap-3 px-6 py-5 rounded-2xl bg-gradient-to-r from-green-500 to-emerald-600 text-white text-lg font-semibold shadow-lg hover:scale-105 active:scale-[0.98] transition-all"
            onClick={() => setViewMode('standings')}
          >
            <Trophy size={22} />
            Tabla de posiciones
          </button>
        </div>
      </div>
    );
  }

  // NUEVO: Botón para volver al selector (oculto en mundialito)
  const SelectorBackButton = () => (
    league.id !== 'mundialito' ? (
      <div className="mb-4">
        <button
          className="inline-flex items-center gap-1 px-4 py-2 rounded-full bg-white/90 hover:bg-white text-slate-700 text-sm font-semibold shadow border border-slate-200 active:scale-95 transition"
          onClick={() => { setViewMode('init'); window.scrollTo({ top: 0 }); }}
        >
          <ArrowLeft size={16} /> Volver
        </button>
      </div>
    ) : null
  );

  // NUEVO: Vista de todos los fixtures de la liga
  if (viewMode === 'fixture') {
    // Usar sortedFixtures para la vista pública
    const leagueFixtures = sortedFixtures.filter(f => f.leagueId === leagueId);

    // Obtener todas las fechas únicas y ordenarlas
    const uniqueDates = Array.from(new Set(leagueFixtures.map(f => f.matchDate)))
      .sort((a, b) => new Date(a).getTime() - new Date(b).getTime());

    return (
      <div className="min-h-[60vh] px-4 sm:px-0 py-2 sm:py-6">
        <div className="w-full max-w-2xl mx-auto">
          <SelectorBackButton />
          <h2 className="text-2xl sm:text-3xl font-bold mb-6 text-center text-primary-800">Fixture · {league.name}</h2>
          {leagueFixtures.length === 0 ? (
            <div className="text-center py-12 px-4 text-gray-500 bg-white rounded-2xl shadow">
              <ClipboardList className="mx-auto mb-3 w-10 h-10 text-gray-300" />
              Todavía no hay fixtures cargados para esta liga.
            </div>
          ) : (
            <div className="space-y-12">
              {uniqueDates.map(dateKey => {
                // Para cada fecha, obtener los fixtures y ordenarlos por zona de menor a mayor
                const fixturesForDate = leagueFixtures
                  .filter(f => f.matchDate === dateKey)
                  .sort((a, b) => {
                    const textA = a.texto_central || '';
                    const textB = b.texto_central || '';
                    return extractFirstZoneNumber(textA) - extractFirstZoneNumber(textB);
                  });

                return (
                  <div key={dateKey} className="space-y-6">
                    {/* Header de fecha */}
                    <div className="text-center">
                      <h3 className="text-2xl font-bold text-gray-800 mb-2">
                        {fixturesForDate[0]?.date || 'Fecha'}
                      </h3>
                      <p className="text-lg text-gray-600">
                        {formatShortDate(dateKey)}
                      </p>
                    </div>
                    {/* Fixtures de esta fecha, ordenados por zona */}
                    <div className="space-y-6">
                      {fixturesForDate.map((fixture) => (
                        <div key={fixture.id} className="bg-white rounded-2xl shadow-xl border border-gray-100 overflow-hidden">
                          {/* Header con zona */}
                          <div className="bg-gradient-to-r from-indigo-600 to-blue-500 p-3 rounded-t-2xl flex flex-col items-center justify-center sm:flex-row sm:items-center sm:justify-between text-center sm:text-left">
                            <div className="flex flex-col items-center sm:items-start w-full">
                              <div className="flex items-center justify-center mb-1 sm:mb-0">
                                <svg className="w-5 h-5 text-blue-100 mr-2" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="18" rx="4"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>
                                <h4 className="font-heading text-lg font-bold text-white text-center sm:text-left inline-block align-middle">
                                  {fixture.texto_central || 'Zona'}
                                </h4>
                              </div>
                            </div>
                            {fixture.leyenda && (
                              <div className="mt-2 sm:mt-0 px-3 py-1 bg-white/20 rounded-full border border-white/30 flex items-center justify-center space-x-2 shadow mx-auto sm:mx-0">
                                <Newspaper className="w-4 h-4 text-white" />
                                <span className="text-white text-xs font-semibold text-center">{fixture.leyenda}</span>
                              </div>
                            )}
                          </div>
                          
                          {/* Partidos */}
                          <div className="p-3 bg-white">
                            {fixture.matches.length === 0 ? (
                              <div className="text-center py-6 text-blue-400 text-base font-semibold bg-blue-50 rounded-xl shadow-inner">
                                <ClipboardList className="mx-auto mb-2 w-7 h-7 text-blue-300" />
                                No hay partidos para este fixture.
                              </div>
                            ) : (
                              <div className="grid gap-2">
                                {fixture.matches.map((match, idx) => (
                                  <div key={match.id || idx} className="bg-gradient-to-r from-indigo-50 to-blue-50 rounded-xl shadow hover:shadow-lg transition-shadow p-2 group">
                                    <div className="grid grid-cols-12 items-center w-full">
                                      <div className="flex items-center justify-center col-span-1">
                                        <div className="flex items-center justify-center w-7 h-7 rounded-full bg-indigo-200 text-indigo-700 font-bold text-xs shadow-inner">
                                          {idx + 1}
                                        </div>
                                      </div>
                                      <span className="font-medium text-gray-800 text-sm text-left col-span-4 truncate">
                                        {(teams.find(t => t.id === match.homeTeamId)?.name) || 'Equipo ' + match.homeTeamId}
                                      </span>
                                      <span className="col-span-2 text-indigo-500 font-bold text-base text-center group-hover:scale-110 transition-transform">VS</span>
                                      <span className="font-medium text-gray-800 text-sm text-right col-span-5 truncate">
                                        {(teams.find(t => t.id === match.awayTeamId)?.name) || 'Equipo ' + match.awayTeamId}
                                      </span>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}
                            {/* Footer informativo */}
                            <div className="mt-4 text-center text-xs text-gray-400 border-t pt-2">
                              Los horarios de los partidos pueden estar sujetos a cambios. Consulta siempre la información oficial.
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    );
  }

  // NUEVO: Vista de tabla de posiciones (igual que antes, pero con botón de volver)
  if (viewMode === 'standings') {
    const standingsBlock = selectedCategoryId && selectedZoneId ? (
      <div ref={standingsRef} className="md:col-span-3 scroll-mt-4">
        <PublicStandingsTable
          leagueId={league.id}
          zoneId={selectedZoneId}
          categoryId={selectedCategoryId}
        />
      </div>
    ) : null;

    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-0 py-2 sm:py-6">
        <SelectorBackButton />
        {/* League header */}
        <header className="flex items-center gap-3 pb-4 border-b border-slate-200">
          <div className="w-12 h-12 flex-shrink-0 rounded-full bg-white shadow overflow-hidden flex items-center justify-center">
            {leagueLogo ? (
              <img src={leagueLogo} alt={league.name} className="w-full h-full object-cover scale-110" />
            ) : (
              getLeagueIcon()
            )}
          </div>
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-bold leading-tight">{league.name}</h1>
            <p className="text-slate-500 text-sm">
              {league.description || (ligaParticipando ? 'Elegí una zona y una categoría' : 'Elegí una categoría')}
            </p>
          </div>
        </header>
        {/* Zonas / categorías. La tabla aparece justo debajo de la elegida */}
        <div
          className="grid grid-cols-1 md:grid-cols-3 gap-3 sm:gap-4 my-4 sm:my-6"
          onClickCapture={(e) => {
            if ((e.target as HTMLElement).closest('[data-pick]')) pendingScrollRef.current = true;
          }}
        >
          {ligaParticipando
            ? sortedZones.map((zone) => (
                <React.Fragment key={zone.id}>
                  <ZonePanel
                    zone={zone}
                    isSelected={zone.id === selectedZoneId}
                    onSelect={(zoneId, categoryId) => {
                      setSelectedZoneId(zoneId);
                      setSelectedCategoryId(categoryId);
                    }}
                  />
                  {zone.id === selectedZoneId && standingsBlock}
                </React.Fragment>
              ))
            : sortedCategories.map((category) => (
                <React.Fragment key={category.id}>
                  <CategoryPanel
                    category={category}
                    isSelected={category.id === selectedCategoryId}
                    onSelect={(categoryId, zoneId) => {
                      setSelectedCategoryId(categoryId);
                      setSelectedZoneId(zoneId);
                    }}
                  />
                  {category.id === selectedCategoryId && standingsBlock}
                </React.Fragment>
              ))}
        </div>
        {!selectedCategoryId || !selectedZoneId ? (
          <div className="text-center py-12 text-gray-500">
            {ligaParticipando
              ? 'Seleccioná una zona y categoría para ver la información'
              : 'Seleccioná una categoría y zona para ver la información'}
          </div>
        ) : null}
      </div>
    );
  }
  
  return (
    <div className="space-y-6">
      {/* League header */}
      <header className="flex items-center space-x-4 pb-4 border-b">
        <div className="w-12 h-12 rounded-full bg-white shadow flex items-center justify-center">
          {getLeagueIcon()}
        </div>
        <div>
          <h1 className="text-2xl font-bold">{league.name}</h1>
          <p className="text-gray-600">{league.description}</p>
        </div>
      </header>

      {/* Categories/Zones */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {ligaParticipando ? (
          sortedZones.map((zone) => (
            <ZonePanel
              key={zone.id}
              zone={zone}
              isSelected={zone.id === selectedZoneId}
              onSelect={(zoneId, categoryId) => {
                setSelectedZoneId(zoneId);
                setSelectedCategoryId(categoryId);
              }}
            />
          ))
        ) : (
          // Para otras ligas: mostrar CategoryPanels (lógica existente)
          sortedCategories.map((category) => (
            <CategoryPanel
              key={category.id}
              category={category}
              isSelected={category.id === selectedCategoryId}
              onSelect={(categoryId, zoneId) => {
                setSelectedCategoryId(categoryId);
                setSelectedZoneId(zoneId);
              }}
            />
          ))
        )}
      </div>
      
      {/* Tabs */}
      <div className="border-b">
        <nav className="flex overflow-x-auto scrollbar-hide">
          <button
            className={cn(
              "py-3 px-4 sm:px-6 font-medium text-xs sm:text-sm focus:outline-none whitespace-nowrap flex items-center space-x-1 sm:space-x-2 min-w-0 flex-shrink-0",
              activeTab === 'fixtures'
                ? "border-b-2 border-primary-600 text-primary-700"
                : "text-gray-500 hover:text-gray-700"
            )}
            onClick={() => setActiveTab('fixtures')}
          >
            <ClipboardList size={16} className="sm:w-[18px] sm:h-[18px]" />
            <span className="hidden sm:inline">Fixture</span>
            <span className="sm:hidden">Fix</span>
          </button>
          
          <button
            className={cn(
              "py-3 px-4 sm:px-6 font-medium text-xs sm:text-sm focus:outline-none whitespace-nowrap flex items-center space-x-1 sm:space-x-2 min-w-0 flex-shrink-0",
              activeTab === 'standings'
                ? "border-b-2 border-primary-600 text-primary-700"
                : "text-gray-500 hover:text-gray-700"
            )}
            onClick={() => setActiveTab('standings')}
          >
            <Trophy size={16} className="sm:w-[18px] sm:h-[18px]" />
            <span className="hidden sm:inline">Tabla de Posiciones</span>
            <span className="sm:hidden">Pos</span>
          </button>
        </nav>
      </div>
      
      {/* Content */}
      <div className="bg-white shadow rounded-lg p-6">
        {/* Eliminar cualquier referencia a renderContent (ya no se usa) */}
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
