import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useLeague } from '../../contexts/LeagueContext';
import { useForm } from 'react-hook-form';
import { useAuth } from '../../contexts/AuthContext';
import { obtenerPosicionesPorZonaYCategoria } from '../../lib/supabase';


interface NewTeamFormData {
  teamName: string;
  pj: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  puntos: number;
}



const StandingsTable: React.FC<{ zoneId: string; leagueId: string; categoryId: string }> = ({ 
  zoneId, 
  leagueId, 
  categoryId 
}) => {
  const { teams } = useLeague();
  const [standings, setStandings] = useState<any[]>([]);
  useEffect(() => {
    if (!zoneId || !categoryId) {
      setStandings([]);
      return;
    }
    obtenerPosicionesPorZonaYCategoria(zoneId, categoryId).then(data => {
      // Eliminar duplicados por equipo_id-zona_id-categoria_id, priorizando equipo_nombre no vacío
      const uniqueDataMap = new Map();
      for (const pos of data || []) {
        const key = `${pos.equipo_id}-${pos.zona_id}-${pos.categoria_id}`;
        const prev = uniqueDataMap.get(key);
        if (!prev) {
          uniqueDataMap.set(key, pos);
        } else if ((!prev.equipo_nombre || prev.equipo_nombre.trim() === '') && (pos.equipo_nombre && pos.equipo_nombre.trim() !== '')) {
          uniqueDataMap.set(key, pos);
        }
      }
      setStandings(Array.from(uniqueDataMap.values()));
    });
  }, [zoneId, categoryId]);
  useAuth();
  
  // Elimina todas las referencias y llamadas a addTeam, createStanding, updateTeam, updateStanding y refreshStandings.
  // Deja solo la lógica de visualización y orden, igual que la tabla pública.
  // 1. Estado unificado para standings y control de orden
  const [hasManualOrder, setHasManualOrder] = useState(false);
  const [, setOrderDirty] = useState(false);
  const [] = useState(false);
  const [] = useState<string | null>(null);

  // 2. Cargar standings desde la base y aplicar orden manual si existe
  const loadStandingsData = useCallback(async () => {
      if (!zoneId || !categoryId) return;
      // setIsLoading(true); // Eliminado
      try {
        // Trae standings solo de la zona y categoría seleccionada
        const posiciones = await obtenerPosicionesPorZonaYCategoria(zoneId, categoryId);
        const orderedStandings = (posiciones as any[])
          .map((pos: any) => ({
            id: String(pos.id),
            teamId: String(pos.equipo_id),
            leagueId: String(pos.liga_id),
            categoryId: String(pos.categoria_id),
            zoneId: String(pos.zona_id),
            puntos: Number(pos.puntos) || 0,
            pj: Number(pos.pj) || 0,
            orden: typeof pos.orden === 'number' ? pos.orden : null,
            equipo_nombre: pos.equipo_nombre || '',
            won: 0,
            drawn: 0,
            lost: 0,
            goalsFor: 0,
            goalsAgainst: 0
          }))
          .sort((a, b) => {
            // Si ambos tienen orden, usar ese orden
            if (a.orden && b.orden) return a.orden - b.orden;
            // Si solo uno tiene orden, el que tiene orden va primero
            if (a.orden && !b.orden) return -1;
            if (!a.orden && b.orden) return 1;
            // Si ninguno tiene orden, mantener el orden original
            return 0;
          });
        setStandings(orderedStandings.map(s => ({ ...s, id: String(s.id) })));
        setHasManualOrder(orderedStandings.some(s => s.orden && s.orden > 0));
        setOrderDirty(false);
      } catch (error) {
        console.error('Error loading standings:', error);
      } finally {
        // setIsLoading(false); // Eliminado
      }
  }, [zoneId, categoryId]);

  useEffect(() => {
    loadStandingsData();
  }, [loadStandingsData]);

  // 4. Guardar el orden manual en la base

  // 1. Obtener todos los equipos de la zona y categoría seleccionada (aunque no tengan posición)
  const teamsForZoneAndCategory = useMemo(() => {
    return teams.filter(
      t => t.zoneId === zoneId && t.categoryId === categoryId && t.leagueId === leagueId
    );
  }, [teams, zoneId, categoryId, leagueId]);

  // 2. Unir standings existentes con equipos que no tengan posición, y ordenar correctamente
  const allRows = useMemo(() => {
    // Standings existentes, ordenados por el mismo criterio que el público
    // TEMPORAL: Ignorar orden manual para forzar orden por puntos
    const standingsRows = standings
      .map(s => ({ ...s, isDraft: false }))
      .sort((a, b) => {
        // Ordenar por puntos descendente (ignorando orden manual temporalmente)
        const bPuntos = Number(b.puntos) || 0;
        const aPuntos = Number(a.puntos) || 0;
        if (bPuntos !== aPuntos) return bPuntos - aPuntos;
        
        // Si tienen los mismos puntos, ordenar por partidos jugados ascendente
        const aPj = Number(a.pj) || 0;
        const bPj = Number(b.pj) || 0;
        if (aPj !== bPj) return aPj - bPj;
        
        // Como último criterio, ordenar alfabéticamente por nombre del equipo
        const teamA = teams.find(t => t.id === a.teamId)?.name || '';
        const teamB = teams.find(t => t.id === b.teamId)?.name || '';
        return teamA.localeCompare(teamB);
      });
    // Equipos sin posición, ordenados alfabéticamente
    const teamIdsWithStanding = new Set(standingsRows.map(s => s.teamId));
    const missingTeams = teamsForZoneAndCategory.filter(t => !teamIdsWithStanding.has(t.id));
    const missingRows = missingTeams
      .map(team => ({
        id: `missing_${team.id}`,
        teamId: team.id,
        leagueId: team.leagueId,
        categoryId: team.categoryId,
        zoneId: team.zoneId,
        pj: 0, won: 0, drawn: 0, lost: 0, goalsFor: 0, goalsAgainst: 0, puntos: 0,
        isDraft: false
      }))
      .sort((a, b) => {
        const teamA = teams.find(t => t.id === a.teamId)?.name || '';
        const teamB = teams.find(t => t.id === b.teamId)?.name || '';
        return teamA.localeCompare(teamB);
      });
    // Unir y eliminar duplicados por teamId
    const all = [...standingsRows, ...missingRows];
    const uniqueByTeamId = all.filter((row, idx, arr) =>
      arr.findIndex(r => r.teamId === row.teamId) === idx
    );
    return uniqueByTeamId;
  }, [standings, teamsForZoneAndCategory, teams]);

  // useEffect para forzar rerender visual cuando draftTeams cambia
  useEffect(() => {
    // setRefreshKey(k => k + 1); // Eliminado
  }, [standings.length]); // Cambiado a standings.length

  // 3. Log de depuración
  useEffect(() => {
    console.log('MUNDIALITO DEBUG:', {
      zoneId, leagueId, categoryId,
      teamsForZoneAndCategory,
      allRows,
      standings,
      allTeams: teams
    });
  }, [zoneId, leagueId, categoryId, teamsForZoneAndCategory, allRows, standings, teams]);
  
  // 2. DATOS DE PRUEBA SOLO EN DESARROLLO
  useEffect(() => {
    if (process.env.NODE_ENV !== 'development') return;
    const createTestData = async () => {
      // Solo para testing - crear datos de prueba si no existen
      if (standings.length === 0 && zoneId && leagueId && categoryId) {
        console.log('Creando datos de prueba...');
        
        // Crear equipos de prueba
        
        // Crear standings de prueba
        
        // Agregar a tu contexto (esto depende de cómo manejes el estado)
        // testTeams.forEach(team => addTeam(team)); // Eliminado
        // if (createStanding) { // Eliminado
        //   for (const standing of testStandings) { // Eliminado
        //     await createStanding(standing); // Eliminado
        //   } // Eliminado
        // } // Eliminado
      };
    };
    
    createTestData();
  }, [zoneId, leagueId, categoryId, standings.length]); // Eliminado addTeam, createStanding
  
  useForm<NewTeamFormData>({
defaultValues: {
teamName: '',
pj: 0,
won: 0,
drawn: 0,
lost: 0,
goalsFor: 0,
goalsAgainst: 0,
puntos: 0
}
});

  // Observar valores para calcular diferencia de goles automáticamente

  // 8. VALIDACIÓN DE DATOS EN onSubmitNewTeam


  // Forzar blur de inputs de la fila antes de guardar

  // 7. MEJORAR MANEJO DE ASYNC/AWAIT Y LOADING EN handleSaveRow

  // Forzar blur de todos los inputs editables antes de guardar todo


  // 6. ACCESIBILIDAD EN INPUTS
  // Ejemplo para un input:
  // <div className="form-group">
  //   <label htmlFor="pj" className="sr-only">Partidos Jugados</label>
  //   <input id="pj" ... aria-label="Partidos Jugados" />
  // </div>
  // Aplica esto a todos los inputs del formulario y tabla.
  // 9. VALIDACIÓN DE PERMISOS EN handleDeleteTeam con confirmación de seguridad mejorada

  // Handler para eliminar posición/standing (draft o real)




  // Obtener la zona actual
  // Elimina la línea que usa currentZone y cualquier referencia a t.zone, ya que ya no se usa en el render limpio de la tabla por liga.
  useEffect(() => {
    // setLegendValue(currentZone?.legend || ''); // Eliminado
  }, []);

  // Cargar leyenda al cambiar zona/categoría
  useEffect(() => {
    if (!zoneId || !categoryId) return;
    // setLegendLoading(true); // Eliminado
    // standingsLegendService.getLegend(zoneId, categoryId) // Eliminado
    //   .then(data => setLegend(data?.leyenda || '')) // Eliminado
    //   .finally(() => setLegendLoading(false)); // Eliminado
    // setLegendDirty(false); // Eliminado
  }, [zoneId, categoryId]);

  // Guardar leyenda

  // ============ SECCIÓN 1: Estado para ordenamiento manual ============
  // const [manualOrder, setManualOrder] = useState<(Standing & { orden?: number })[]>([]); // Eliminado
  // const [hasManualOrder, setHasManualOrder] = useState(false); // Eliminado

  // ============ SECCIÓN 2: Sincronización mejorada ============
  // useEffect(() => { // Eliminado
  //   // Detectar si hay orden manual en los datos // Eliminado
  //   const realStandings = sortedStandings.filter(s =>  // Eliminado
  //     !String(s.id).startsWith('missing_') &&  // Eliminado
  //     !String(s.id).startsWith('draft_') // Eliminado
  //   ); // Eliminado
  //   const hasOrderValues = realStandings.some(s =>  // Eliminado
  //     typeof s.orden === 'number' && s.orden > 0 // Eliminado
  //   ); // Eliminado
  //   if (hasOrderValues) { // Eliminado
  //     // Hay orden manual en los datos // Eliminado
  //     const orderedStandings = [...realStandings].sort((a, b) => { // Eliminado
  //       if (typeof a.orden === 'number' && typeof b.orden === 'number') { // Eliminado
  //         return a.orden - b.orden; // Eliminado
  //       } // Eliminado
  //       return 0; // Eliminado
  //     }); // Eliminado
  //     setManualOrder(orderedStandings.map(s => ({ ...s, id: String(s.id) }))); // Eliminado
  //     setHasManualOrder(true); // Eliminado
  //   } else { // Eliminado
  //     // No hay orden manual, usar orden automático // Eliminado
  //     setManualOrder(realStandings.map(s => ({ ...s, id: String(s.id) }))); // Eliminado
  //     setHasManualOrder(false); // Eliminado
  //   } // Eliminado
  // }, [sortedStandings]); // Eliminado

  // ============ SECCIÓN 3: Función moveStanding corregida ============
  // 6. DEBUGGING: función para logs
  // 1. Estado para feedback visual
  // const [movingTeamId, setMovingTeamId] = useState<string | null>(null); // Eliminado

  // Mueve la declaración de displayStandings antes de moveStanding
  // const displayStandings = useMemo(() => { // Eliminado
  //   if (hasManualOrder) { // Eliminado
  //     return manualOrder.map(s => ({ ...s, id: String(s.id) })); // Eliminado
  //   } // Eliminado
  //   return sortedStandings // Eliminado
  //     .filter(standing =>  // Eliminado
  //       !String(standing.id).startsWith('missing_') &&  // Eliminado
  //       !String(standing.id).startsWith('draft_') // Eliminado
  //     ) // Eliminado
  //     .map(s => ({ ...s, id: String(s.id) })); // Eliminado
  // }, [hasManualOrder, manualOrder, sortedStandings]); // Eliminado

  // Determina si hay orden manual
  // const hasManualOrderInData = displayStandings.some(s => typeof s.orden === 'number' && s.orden > 0); // Eliminado

  // Ordena por orden manual si existe, si no por puntos
  // const orderedStandings = useMemo(() => { // Eliminado
  //   if (hasManualOrderInData) { // Eliminado
  //     return [...displayStandings].sort((a, b) => (a.orden ?? 9999) - (b.orden ?? 9999)); // Eliminado
  //   } // Eliminado
  //   // Orden automático por puntos, diferencia de gol, etc. // Eliminado
  //   return [...displayStandings].sort((a, b) => { // Eliminado
  //     if (b.puntos !== a.puntos) return b.puntos - a.puntos; // Eliminado
  //     const aDiff = (a.goalsFor || 0) - (a.goalsAgainst || 0); // Eliminado
  //     const bDiff = (b.goalsFor || 0) - (b.goalsAgainst || 0); // Eliminado
  //     if (bDiff !== aDiff) return bDiff - aDiff; // Eliminado
  //     if ((b.goalsFor || 0) !== (a.goalsFor || 0)) return (b.goalsFor || 0) - (a.goalsFor || 0); // Eliminado
  //     return (a.pj || 0) - (b.pj || 0); // Eliminado
  //   }); // Eliminado
  // }, [displayStandings, hasManualOrderInData]); // Eliminado

  // 2. moveStanding robusto y con feedback visual
  // const moveStanding = useCallback(async (index: number, direction: 'up' | 'down') => { // Eliminado
  //   if (!isAuthenticated) { // Eliminado
  //     alert('Debes iniciar sesión para realizar esta acción'); // Eliminado
  //     return; // Eliminado
  //   } // Eliminado
  //   if ((direction === 'up' && index === 0) || (direction === 'down' && index === displayStandings.length - 1)) { // Eliminado
  //     return; // Eliminado
  //   } // Eliminado
  //   setIsLoading(true); // Eliminado
  //   setMovingTeamId(displayStandings[index].teamId); // Eliminado
  //   try { // Eliminado
  //     const newOrder = [...displayStandings]; // Eliminado
  //     const swapIndex = direction === 'up' ? index - 1 : index + 1; // Eliminado
  //     [newOrder[index], newOrder[swapIndex]] = [newOrder[swapIndex], newOrder[index]]; // Eliminado
  //     const orderedStandings = newOrder.map((standing, idx) => ({ // Eliminado
  //       ...standing, // Eliminado
  //       orden: idx + 1 // Eliminado
  //     })); // Eliminado
  //     setManualOrder(orderedStandings); // Eliminado
  //     setHasManualOrder(true); // Eliminado
  //     const updates = orderedStandings.map((standing, idx) => ({ // Eliminado
  //       equipo_id: Number(standing.teamId), // Eliminado
  //       zona_id: Number(standing.zoneId), // Eliminado
  //       categoria_id: Number(standing.categoryId), // Eliminado
  //       orden: idx + 1 // Eliminado
  //     })); // Eliminado
  //     await updateEditablePositionsOrder(updates); // Eliminado
  //     await refreshStandings(); // Eliminado
  //   } catch (error: any) { // Eliminado
  //     console.error('Error al mover equipo:', error); // Eliminado
  //     setManualOrder([...displayStandings]); // Eliminado
  //     alert(`Error al actualizar el orden: ${error.message || error}`); // Eliminado
  //   } finally { // Eliminado
  //     setIsLoading(false); // Eliminado
  //     setMovingTeamId(null); // Eliminado
  //   } // Eliminado
  // }, [displayStandings, isAuthenticated, refreshStandings]); // Eliminado

  // ============ SECCIÓN 4: Función para resetear orden manual ============
  // 4. resetManualOrder robusto

  // ============ SECCIÓN 5: Detectar si hay orden manual en los datos ============
  // 5. Detectar si hay orden manual en los datos
  useEffect(() => {
    // Solo verificar en standings reales
    const realStandings = standings.filter(s => 
      !String(s.id).startsWith('missing_') && 
      !String(s.id).startsWith('draft_')
    );
    const hasOrderValues = realStandings.some(s => 
      typeof s.orden === 'number' && s.orden > 0
    );
    if (hasOrderValues && !hasManualOrder) {
      setHasManualOrder(true);
      setStandings(realStandings.map(s => ({ ...s, id: String(s.id), orden: s.orden || 0 })));
      setOrderDirty(true);
    }
  }, [standings, hasManualOrder]);

  // ============ SECCIÓN 6: Agregar botón de reseteo en la UI ============
  // En la sección de botones:
  // {hasManualOrder && ( // Eliminado
  //   <button // Eliminado
  //     onClick={resetManualOrder} // Eliminado
  //     className="btn btn-sm btn-outline flex items-center space-x-1" // Eliminado
  //     disabled={isLoading} // Eliminado
  //     title="Resetear orden manual y volver al automático" // Eliminado
  //   > // Eliminado
  //     <RefreshCw size={16} /> // Eliminado
  //     <span>Orden Auto</span> // Eliminado
  //   </button> // Eliminado
  // )} // Eliminado

  // ============ SECCIÓN 7: Usar los datos correctos en el render ============
  // 1. displayStandings con useMemo y solo standings reales
  // const displayStandings = useMemo(() => { // Eliminado
  //   if (hasManualOrder) { // Eliminado
  //     return manualOrder.map(s => ({ ...s, id: String(s.id) })); // Eliminado
  //   } // Eliminado
  //   // Usar solo standings reales ordenados automáticamente // Eliminado
  //   return sortedStandings // Eliminado
  //     .filter(standing =>  // Eliminado
  //       !String(standing.id).startsWith('missing_') &&  // Eliminado
  //       !String(standing.id).startsWith('draft_') // Eliminado
  //     ) // Eliminado
  //     .map(s => ({ ...s, id: String(s.id) })); // Eliminado
  // }, [hasManualOrder, manualOrder, sortedStandings]); // Eliminado

  // Ordena standings por orden manual si existe, si no por puntos
  // Lógica igual a la tabla pública:
  // Cambia el filtrado de standings para que solo filtre por leagueId
  // Ordenar standings respetando el orden manual si existe
  const sortedStandings = useMemo(() => {
    return standings.slice().sort((a: any, b: any) => {
      // Primero, verificar si existe orden manual (campo 'orden' no nulo)
      const ordenA = Number(a.orden);
      const ordenB = Number(b.orden);
      
      // Si ambos tienen orden manual, usar ese orden
      if (ordenA && ordenB && !isNaN(ordenA) && !isNaN(ordenB)) {
        return ordenA - ordenB;
      }
      
      // Si solo uno tiene orden manual, el que tiene orden va primero
      if (ordenA && !isNaN(ordenA)) return -1;
      if (ordenB && !isNaN(ordenB)) return 1;
      
      // Si ninguno tiene orden manual, usar orden por puntos
      if (b.puntos !== a.puntos) return b.puntos - a.puntos;
      const aDiff = (a.goalsFor || 0) - (a.goalsAgainst || 0);
      const bDiff = (b.goalsFor || 0) - (b.goalsAgainst || 0);
      if (bDiff !== aDiff) return bDiff - aDiff;
      if ((b.goalsFor || 0) !== (a.goalsFor || 0)) return (b.goalsFor || 0) - (a.goalsFor || 0);
      if ((a.pj || 0) !== (b.pj || 0)) return (a.pj || 0) - (b.pj || 0);
      const teamA = teams.find(t => t.id === a.equipo_id || t.id === a.teamId)?.name || '';
      const teamB = teams.find(t => t.id === b.equipo_id || t.id === b.teamId)?.name || '';
      return teamA.localeCompare(teamB);
    });
  }, [standings, teams]);

  // Deduplicar por teamId priorizando equipo_nombre no vacío
  const uniqueStandingsMap = new Map();
  for (const s of sortedStandings) {
    if (!uniqueStandingsMap.has(s.teamId) || ((s as any).equipo_nombre && (s as any).equipo_nombre.trim() !== '')) {
      uniqueStandingsMap.set(s.teamId, s);
    }
  }

  // Busca el nombre del equipo siempre desde el array global de equipos

  // Si usás useMemo para standings ordenados, agrega teams como dependencia
  // const sortedStandings = useMemo(() => { // Eliminado
  //   return filteredStandings // Eliminado
  //     .slice() // Eliminado
  //     .sort((a, b) => (a.orden ?? 9999) - (b.orden ?? 9999)); // Eliminado
  // }, [filteredStandings, teams]); // Eliminado

  // 2. Redefine moveStanding para usar displayStandings

  // Ordenar standings igual que la pública
  // const sortedStandings = useMemo(() => { // Eliminado
  //   return standings.slice().sort((a: any, b: any) => { // Eliminado
  //     if (b.puntos !== a.puntos) return b.puntos - a.puntos; // Eliminado
  //     const aDiff = (a.goalsFor || 0) - (a.goalsAgainst || 0); // Eliminado
  //     const bDiff = (b.goalsFor || 0) - (b.goalsAgainst || 0); // Eliminado
  //     if (bDiff !== aDiff) return bDiff - aDiff; // Eliminado
  //     if ((b.goalsFor || 0) !== (a.goalsFor || 0)) return (b.goalsFor || 0) - (a.goalsFor || 0); // Eliminado
  //     if ((a.pj || 0) !== (b.pj || 0)) return (a.pj || 0) - (b.pj || 0); // Eliminado
  //     const teamA = teams.find(t => t.id === a.equipo_id || t.id === a.teamId)?.name || ''; // Eliminado
  //     const teamB = teams.find(t => t.id === b.equipo_id || t.id === b.teamId)?.name || ''; // Eliminado
  //     return teamA.localeCompare(teamB); // Eliminado
  //   }); // Eliminado
  // }, [standings, teams]); // Eliminado

  if (!zoneId || !categoryId) {
    return <div className="text-center py-8 text-gray-500">Selecciona una zona y una categoría para ver la tabla de posiciones.</div>;
  }

  return (
    <div className="bg-white shadow overflow-hidden sm:rounded-lg">
      <div className="p-4">
        <h3 className="text-lg font-medium text-gray-900 mb-4">Tabla de Posiciones</h3>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">#</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Equipo</th>
                <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">PJ</th>
                <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">PTS</th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {sortedStandings.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-6 py-8 text-center text-gray-500">
                    No hay equipos en esta zona/categoría.
                  </td>
                </tr>
              ) : (
                sortedStandings.map((standing: any, index: number) => {
                  const team = teams.find(t => t.id === standing.equipo_id || t.id === standing.teamId);
                  return (
                    <tr key={standing.id}>
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-500">{index + 1}</td>
                      <td className="px-6 py-4 whitespace-nowrap">{team?.name || standing.equipo_nombre || 'Equipo desconocido'}</td>
                      <td className="px-6 py-4 whitespace-nowrap text-center">{standing.pj}</td>
                      <td className="px-6 py-4 whitespace-nowrap text-center">{standing.puntos}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default StandingsTable;