import React, { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import ErrorDeCarga from './components/ErrorDeCarga';
import { AuthProvider } from './contexts/AuthContext';
import { LeagueProvider } from './contexts/LeagueContext';
import Layout from './components/Layout';
import HomePage from './pages/HomePage';
import LeaguePage from './pages/LeaguePage';
import ProtectedRoute from './components/ProtectedRoute';
import NotFoundPage from './pages/NotFoundPage';
import { clearAllCache } from './hooks/useDataLoader';

// Se descargan solo cuando alguien entra a esas secciones
const InscripcionPage = lazy(() => import('./pages/InscripcionPage'));
const EscuelaPage = lazy(() => import('./pages/EscuelaPage'));
const EscuelasPage = lazy(() => import('./pages/admin/EscuelasPage'));
const JugadoresPage = lazy(() => import('./pages/admin/JugadoresPage'));
const CargarResultadosPage = lazy(() => import('./pages/admin/CargarResultadosPage'));
const AsistenteResultadosPage = lazy(() => import('./pages/admin/AsistenteResultadosPage'));
const TeamsPage = lazy(() => import('./pages/admin/TeamsPage'));
const FixturesPage = lazy(() => import('./pages/admin/FixturesPage'));
const ResultsPage = lazy(() => import('./pages/admin/ResultsPage'));
const StandingsPage = lazy(() => import('./pages/admin/StandingsPage'));
const CategoriesPage = lazy(() => import('./pages/admin/CategoriesPage'));
const ZonesPage = lazy(() => import('./pages/admin/ZonesPage'));
const FlyersPage = lazy(() => import('./pages/admin/FlyersPage'));
const LeaguesPage = lazy(() => import('./pages/admin/LeaguesPage'));
const AdminDashboard = lazy(() => import('./pages/AdminDashboard'));
const AdminLogin = lazy(() => import('./pages/AdminLogin'));

const Cargando: React.FC = () => (
  <div className="flex justify-center py-16">
    <div className="w-8 h-8 border-4 border-primary-200 border-t-primary-600 rounded-full animate-spin" />
  </div>
);

const App: React.FC = () => {
  useEffect(() => {
    clearAllCache();
  }, []);

  return (
    <AuthProvider>
      <LeagueProvider>
          <Router future={{ v7_relativeSplatPath: true }}>
            <ErrorDeCarga>
            <Suspense fallback={<Cargando />}>
            <Routes>
              <Route path="/" element={<Layout />}>
                <Route index element={<HomePage />} />
                <Route path="league/:leagueId" element={<LeaguePage />} />
                <Route path="inscripcion" element={<InscripcionPage />} />
                <Route path="escuela" element={<EscuelaPage />} />
                <Route path="courses/*" element={<Navigate to="/inscripcion" replace />} />
                <Route path="admin/login" element={<AdminLogin />} />
                
                <Route path="admin" element={
                  <ProtectedRoute>
                    <AdminDashboard />
                  </ProtectedRoute>
                }>
                  <Route path="leagues" element={<LeaguesPage />} />
                  <Route path="teams" element={<TeamsPage />} />
                  <Route path="fixtures" element={<FixturesPage />} />
                  <Route path="results" element={<ResultsPage />} />
                  <Route path="standings" element={<StandingsPage />} />
                  <Route path="categories" element={<CategoriesPage />} />
                  <Route path="zones" element={<ZonesPage />} />
                  <Route path="escuelas" element={<EscuelasPage />} />
                  <Route path="jugadores" element={<JugadoresPage />} />
                  <Route path="cargar-resultados" element={<CargarResultadosPage />} />
                  <Route path="asistente" element={<AsistenteResultadosPage />} />
                  <Route path="courses" element={<Navigate to="/admin/escuelas" replace />} />
                  <Route path="flyers" element={<FlyersPage />} />
                </Route>
                <Route path="*" element={<NotFoundPage />} />
              </Route>
              
              {/* Rutas de usuario (fuera del Layout para evitar el header admin) */}
            </Routes>
            </Suspense>
            </ErrorDeCarga>
          </Router>
      </LeagueProvider>
    </AuthProvider>
  );
};

export default App;