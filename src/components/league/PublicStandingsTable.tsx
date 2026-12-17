import React, { useState, useEffect } from 'react';
import { useLeague, Standing } from '../../contexts/LeagueContext';
import { resolveStandingsLegend } from '../../services/standingsLegendService';

interface PublicStandingsTableProps {
  leagueId: string;
  zoneId: string;
  categoryId: string;
  title?: string;
}

type StandingWithNombre = Standing & { equipo_nombre?: string };


const PublicStandingsTable: React.FC<PublicStandingsTableProps> = ({ leagueId, zoneId, categoryId, title }) => {
  const { teams, zones } = useLeague();
  const [standings, setStandings] = useState<StandingWithNombre[]>([]);
  const [legend, setLegend] = useState('');
  const [cargando, setCargando] = useState(true);

  useEffect(() => {
    if (!zoneId || !categoryId) {
      setLegend('');
      return;
    }

    resolveStandingsLegend(zoneId, categoryId, zones)
      .then(setLegend)
      .catch(() => {
        const zoneLegend = zones.find((zone) => zone.id === zoneId)?.legend?.trim() || '';
        setLegend(zoneLegend);
      });
  }, [zoneId, categoryId, zones]);

  useEffect(() => {
    if (!zoneId || !categoryId) {
      setStandings([]);
      return;
    }
    // Aquí deberías usar tu función real para obtener standings
    // Simulación:
    setCargando(true);
    import('../../lib/supabase').then(({ obtenerPosicionesPorZonaYCategoria }) => {
      obtenerPosicionesPorZonaYCategoria(zoneId, categoryId)
        .then(data => {
          // Log de duplicados que llegan desde la base
          console.log('Datos duplicados detectados:', data.filter((item, index, arr) => 
            arr.findIndex(other => other.equipo_id === item.equipo_id) !== index
          ));

          // Filtrar duplicados por combinación equipo_id-zona_id-categoria_id
          const uniqueDataMap = new Map();
          for (const pos of data) {
            const key = `${pos.equipo_id}-${pos.zona_id}-${pos.categoria_id}`;
            const prev = uniqueDataMap.get(key);
            if (!prev) {
              uniqueDataMap.set(key, pos);
            } else if ((!prev.equipo_nombre || prev.equipo_nombre.trim() === '') && (pos.equipo_nombre && pos.equipo_nombre.trim() !== '')) {
              uniqueDataMap.set(key, pos);
            }
          }
          const uniqueData = Array.from(uniqueDataMap.values());

          // Filtrar standings SOLO de la zona y categoría seleccionada y por teamId único
          const teamsForZoneAndCategory = teams.filter(
            t => t.zoneId === zoneId && t.categoryId === categoryId && t.leagueId === leagueId
          );
          const teamIdsValid = new Set(teamsForZoneAndCategory.map(t => t.id));
          // Solo standings de equipos válidos
          const filteredStandings = uniqueData.filter(s => teamIdsValid.has(s.teamId));
          // Eliminar duplicados por teamId, priorizando equipo_nombre no vacío
          const uniqueStandingsMap = new Map();
          for (const s of filteredStandings) {
            if (!uniqueStandingsMap.has(s.teamId) || (s.equipo_nombre && s.equipo_nombre.trim() !== '')) {
              uniqueStandingsMap.set(s.teamId, s);
            }
          }

          console.log('Raw data from database:', uniqueData);
          console.log('Transformed standings:', uniqueData.map(pos => ({
            id: `${pos.equipo_id}-${pos.zona_id}-${pos.categoria_id}`,
            teamId: pos.equipo_id,
            leagueId,
            categoryId: String(pos.categoria_id),
            zoneId: pos.zona_id,
            puntos: Number(pos.puntos) || 0,
            pj: Number(pos.pj) || 0,
            // Cargar orden: si es número > 0, usarlo; si es 0 o null, establecer null
            orden: (typeof pos.orden === 'number' && pos.orden > 0) ? pos.orden : null,
            equipo_nombre: pos.equipo_nombre || '',
            won: 0,
            drawn: 0,
            lost: 0,
            goalsFor: 0,
            goalsAgainst: 0
          })));

          setStandings(uniqueData.map(pos => ({
            id: `${pos.equipo_id}-${pos.zona_id}-${pos.categoria_id}`,
            teamId: String(pos.equipo_id),
            leagueId,
            categoryId: String(pos.categoria_id),
            zoneId: String(pos.zona_id),
            puntos: Number(pos.puntos) || 0,
            pj: Number(pos.pj) || 0,
            goalsFor: 0,
            goalsAgainst: 0,
            orden: (typeof pos.orden === 'number' && pos.orden > 0) ? pos.orden : null,
            equipo_nombre: pos.equipo_nombre || '',
            won: 0,
            drawn: 0,
            lost: 0
          })));
        })
        .catch((err) => {
          console.error('Error al cargar tabla de posiciones:', err);
          setStandings([]);
        })
        .finally(() => setCargando(false));
    });
  }, [zoneId, categoryId, leagueId, teams, zones]);

  // Ordenar standings por el mismo criterio que el admin y la base de datos
  // Respetar el orden manual si existe, igual que en el admin
  const sortedStandings = standings.slice().sort((a, b) => {
    // Primero, verificar si existe orden manual (campo 'orden' no nulo y > 0)
    const ordenA = (typeof a.orden === 'number' && a.orden > 0) ? a.orden : 0;
    const ordenB = (typeof b.orden === 'number' && b.orden > 0) ? b.orden : 0;
    
    // Si ambos tienen orden manual válido (> 0), usar ese orden
    if (ordenA > 0 && ordenB > 0) {
      return ordenA - ordenB;
    }
    
    // Si solo uno tiene orden manual, el que tiene orden va primero
    if (ordenA > 0 && ordenB === 0) return -1;
    if (ordenA === 0 && ordenB > 0) return 1;
    
    // Si ninguno tiene orden manual (o ambos tienen 0), usar orden por puntos
    const bPuntos = Number(b.puntos) || 0;
    const aPuntos = Number(a.puntos) || 0;
    if (bPuntos !== aPuntos) return bPuntos - aPuntos;
    
    // Si tienen los mismos puntos, ordenar por diferencia de goles descendente
    const aDiff = (a.goalsFor || 0) - (a.goalsAgainst || 0);
    const bDiff = (b.goalsFor || 0) - (b.goalsAgainst || 0);
    if (bDiff !== aDiff) return bDiff - aDiff;
    
    // Si tienen la misma diferencia, ordenar por goles a favor descendente
    if ((b.goalsFor || 0) !== (a.goalsFor || 0)) return (b.goalsFor || 0) - (a.goalsFor || 0);
    
    // Si tienen los mismos goles, ordenar por partidos jugados ascendente
    const aPj = Number(a.pj) || 0;
    const bPj = Number(b.pj) || 0;
    if (aPj !== bPj) return aPj - bPj;
    
    // Como último criterio, ordenar alfabéticamente por nombre del equipo
    const nombreA = (a.equipo_nombre && a.equipo_nombre.trim() !== '' ? a.equipo_nombre : teams.find(t => t.id === a.teamId)?.name || '').toLowerCase();
    const nombreB = (b.equipo_nombre && b.equipo_nombre.trim() !== '' ? b.equipo_nombre : teams.find(t => t.id === b.teamId)?.name || '').toLowerCase();
    return nombreA.localeCompare(nombreB);
  });

  // Log para depuración
  console.log('Standings antes de filtrar:', standings);
  console.log('Standings ordenados:', sortedStandings);
  console.log('Tipos de datos - puntos:', standings.map(s => ({ teamId: s.teamId, puntos: s.puntos, tipo: typeof s.puntos })));
  console.log('Manual orden values:', standings.map(s => ({ teamId: s.teamId, orden: s.orden, puntos: s.puntos })));

  // Filtrar duplicados por teamId, priorizando la fila con equipo_nombre no vacío
  const uniqueStandingsMap = new Map();
  for (const s of sortedStandings) {
    if (!uniqueStandingsMap.has(s.teamId) || (s.equipo_nombre && s.equipo_nombre.trim() !== '')) {
      uniqueStandingsMap.set(s.teamId, s);
    }
  }
  const uniqueStandings = Array.from(uniqueStandingsMap.values());
  console.log('Standings únicos:', uniqueStandings);

  const nombreEquipo = (standing: StandingWithNombre) =>
    teams.find((t) => t.id === standing.teamId)?.name ||
    (standing.equipo_nombre && standing.equipo_nombre.trim() !== '' ? standing.equipo_nombre : standing.teamId);

  return (
    <div className="anim-fade-in bg-white rounded-2xl overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,.06),0_8px_24px_rgba(15,23,42,.06)]">
      <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 border-b border-slate-100">
        <h3 className="font-sans text-base sm:text-lg font-bold text-slate-900 tracking-normal">
          {title ? `Categoría ${title.trim()}` : 'Tabla de posiciones'}
        </h3>
        {legend && (
          <span className="text-[11px] sm:text-xs font-bold uppercase tracking-wide text-green-800 bg-green-100 px-2.5 py-1 rounded-full text-right">
            {legend}
          </span>
        )}
      </div>

      {cargando && uniqueStandings.length === 0 ? (
        <div className="p-4 space-y-3">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="h-9 rounded-lg bg-slate-100 animate-pulse" />
          ))}
        </div>
      ) : uniqueStandings.length === 0 ? (
        <p className="px-5 py-10 text-center text-slate-500 text-sm">
          Todavía no hay posiciones cargadas para esta categoría.
        </p>
      ) : (
        <table className="w-full">
          <thead>
            <tr className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              <th className="pl-4 sm:pl-5 pr-2 py-2.5 text-left w-12">#</th>
              <th className="px-2 py-2.5 text-left">Equipo</th>
              <th className="px-2 py-2.5 text-center w-12 sm:w-20">PJ</th>
              <th className="pl-2 pr-4 sm:pr-5 py-2.5 text-center w-14 sm:w-20">Pts</th>
            </tr>
          </thead>
          <tbody>
            {uniqueStandings.map((standing, index) => {
              const podio = index < 3;
              return (
                <tr
                  key={standing.id}
                  style={{ animationDelay: `${Math.min(index, 14) * 0.035}s` }}
                  className="anim-fade-up border-t border-slate-100 hover:bg-slate-50/70 transition-colors"
                >
                  <td className="pl-4 sm:pl-5 pr-2 py-3">
                    <span
                      className={
                        'inline-flex w-7 h-7 rounded-lg items-center justify-center text-[13px] font-bold ' +
                        (podio ? 'bg-green-500 text-white' : 'bg-slate-100 text-slate-600')
                      }
                    >
                      {index + 1}
                    </span>
                  </td>
                  <td className="px-2 py-3 font-semibold text-slate-900 text-[15px] leading-tight">{nombreEquipo(standing)}</td>
                  <td className="px-2 py-3 text-center text-slate-500 tabular-nums">{standing.pj}</td>
                  <td className="pl-2 pr-4 sm:pr-5 py-3 text-center font-display text-xl font-extrabold text-navy-900 tabular-nums">
                    {standing.puntos}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}

      {uniqueStandings.length > 0 && (
        <div className="flex items-center gap-4 px-4 sm:px-5 py-2.5 border-t border-slate-100 text-[11px] text-slate-500">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-[3px] bg-green-500" /> Podio
          </span>
          <span>PJ: partidos jugados</span>
        </div>
      )}
    </div>
  );
};

export default PublicStandingsTable;
