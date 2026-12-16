import React, { useEffect, useState } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './contexts/AuthContext';
import { LeagueProvider } from './contexts/LeagueContext';
import { UserAuthProvider } from './contexts/UserAuthContext';
import Layout from './components/Layout';
import HomePage from './pages/HomePage';
import LeaguePage from './pages/LeaguePage';
import AdminLogin from './pages/AdminLogin';
import AdminDashboard from './pages/AdminDashboard';
import ProtectedRoute from './components/ProtectedRoute';
import InscripcionPage from './pages/InscripcionPage';
import EscuelaPage from './pages/EscuelaPage';
import EscuelasPage from './pages/admin/EscuelasPage';
import TeamsPage from './pages/admin/TeamsPage';
import FixturesPage from './pages/admin/FixturesPage';
import ResultsPage from './pages/admin/ResultsPage';
import StandingsPage from './pages/admin/StandingsPage';
import CategoriesPage from './pages/admin/CategoriesPage';
import ZonesPage from './pages/admin/ZonesPage';
import NotFoundPage from './pages/NotFoundPage';
import FlyersPage from './pages/admin/FlyersPage';
import LeaguesPage from './pages/admin/LeaguesPage';
import UserAuthPage from './pages/UserAuthPage';
import ProdePage from './pages/ProdePage';
import { clearAllCache } from './hooks/useDataLoader';
import { testSupabaseQueries } from './utils/debugSupabase';

const App: React.FC = () => {
  const [cacheCleared, setCacheCleared] = useState(false);

  useEffect(() => {
    if (!cacheCleared) {
      // Limpiar caché al iniciar la app para cargar datos con los nuevos IDs
      console.log('🧹 Limpiando caché global...');
      clearAllCache();
      setCacheCleared(true);
      console.log('✅ Caché limpiada');

      // Ejecutar tests de Supabase
      console.log('🔬 Ejecutando tests de Supabase...');
      testSupabaseQueries();
    }
  }, [cacheCleared]);

  return (
    <AuthProvider>
      <LeagueProvider>
        <UserAuthProvider>
          <Router future={{ v7_relativeSplatPath: true }}>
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
                  <Route path="courses" element={<Navigate to="/admin/escuelas" replace />} />
                  <Route path="flyers" element={<FlyersPage />} />
                </Route>
              </Route>
              
              {/* Rutas de usuario (fuera del Layout para evitar el header admin) */}
              <Route path="/user/auth" element={<UserAuthPage />} />
              <Route path="/prode" element={<ProdePage />} />
            </Routes>
          </Router>
        </UserAuthProvider>
      </LeagueProvider>
    </AuthProvider>
  );
};

export default App;