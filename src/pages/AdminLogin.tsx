import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { Eye, EyeOff, Lock, User } from 'lucide-react';

const AdminLogin: React.FC = () => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  
  const { login } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError('');

    try {
      const success = await login(username, password);
      if (success) {
        navigate('/admin');
      } else {
        setError('Credenciales inválidas. Por favor, intenta de nuevo.');
      }
    } catch (err) {
      setError('Ocurrió un error inesperado. Intenta de nuevo.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-[70vh] relative flex items-center justify-center p-4">
      {/* Efectos de fondo */}
      <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent opacity-30"></div>
      
      {/* Partículas flotantes */}
      <div className="absolute inset-0 overflow-hidden">
      </div>

      <div className="relative z-10 w-full max-w-md">
        {/* Card de login */}
        <div className="bg-white rounded-2xl shadow-[0_1px_2px_rgba(15,23,42,.06),0_12px_32px_rgba(15,23,42,.1)] overflow-hidden">
          {/* Header del card */}
          <div className="bg-navy-900 px-8 py-7 text-center">
            <img src="/liga_participando.jpeg" alt="" className="mx-auto w-16 h-16 rounded-full ring-2 ring-white mb-3" />
            <h1 className="font-display text-3xl font-extrabold uppercase text-white tracking-wide leading-none">Panel administrativo</h1>
            <p className="text-navy-300 text-sm mt-2">Gestión de ligas, equipos y posiciones</p>
          </div>

          {/* Formulario */}
          <div className="p-8">
            <form onSubmit={handleSubmit} className="space-y-6">
              {/* Campo Usuario */}
              <div>
                <label htmlFor="username" className="form-label flex items-center">
                  <User size={16} className="mr-2 text-navy-700" />
                  Usuario
                </label>
                <div className="relative">
                  <input
                    type="text"
                    id="username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="form-input pl-12"
                    placeholder="admin"
                    required
                  />
                  <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                    <User size={20} className="text-slate-400" />
                  </div>
                </div>
              </div>

              {/* Campo Contraseña */}
              <div>
                <label htmlFor="password" className="form-label flex items-center">
                  <Lock size={16} className="mr-2 text-navy-700" />
                  Contraseña
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    id="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="form-input pl-12 pr-12"
                    placeholder="••••••••"
                    required
                  />
                  <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                    <Lock size={20} className="text-slate-400" />
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute inset-y-0 right-0 pr-4 flex items-center text-slate-400 hover:text-slate-600 transition-colors"
                  >
                    {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
                  </button>
                </div>
              </div>

              {/* Mensaje de error */}
              {error && (
                <div className="bg-red-50 border border-red-200 rounded-xl p-4">
                  <p className="text-red-700 text-sm font-medium">{error}</p>
                </div>
              )}

              {/* Botón de envío */}
              <button
                type="submit"
                disabled={isLoading}
                className="w-full inline-flex items-center justify-center rounded-xl bg-navy-900 hover:bg-navy-800 text-white font-bold text-base py-3.5 transition-colors disabled:opacity-60 relative overflow-hidden group"
              >
                <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300"></div>
                <span className="relative z-10 flex items-center justify-center">
                  {isLoading ? (
                    <>
                      <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white mr-3"></div>
                      Iniciando sesión...
                    </>
                  ) : (
                    <>
                      <Lock size={20} className="mr-2" />
                      Iniciar Sesión
                    </>
                  )}
                </span>
              </button>
            </form>

            {/* Enlaces adicionales */}
            <div className="mt-8 pt-6 border-t border-slate-200">
              <div className="text-center">
                <a 
                  href="/" 
                  className="text-navy-700 hover:text-primary-700 font-medium transition-colors duration-300 flex items-center justify-center group"
                >
                  <span className="group-hover:translate-x-1 transition-transform duration-300">
                    ← Volver al inicio
                  </span>
                </a>
              </div>
            </div>
          </div>
        </div>

        {/* Información adicional */}
        <div className="mt-8 text-center">
          <p className="text-slate-600 text-sm">
            ¿Necesitas ayuda? Contacta al administrador del sistema
          </p>
        </div>
      </div>
    </div>
  );
};

export default AdminLogin;