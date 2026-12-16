import React, { createContext, useContext, useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { adminLoginRpc, ADMIN_TOKEN_KEY } from '../services/escuelasService';

interface User {
  id: string;
  username: string;
}

interface AuthContextType {
  user: User | null;
  login: (email: string, password: string) => Promise<boolean>;
  logout: () => void;
  isAuthenticated: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

interface AuthProviderProps {
  children: React.ReactNode;
}

export const AuthProvider: React.FC<AuthProviderProps> = ({ children }) => {
  // Se lee la sesión guardada al arrancar, así recargar una página del admin no te saca
  const sesionGuardada = (): User | null => {
    try {
      const raw = localStorage.getItem('auth_token');
      if (!raw || !localStorage.getItem(ADMIN_TOKEN_KEY)) return null;
      const parsed = JSON.parse(raw);
      return { id: parsed.id, username: parsed.username };
    } catch {
      return null;
    }
  };
  const [user, setUser] = useState<User | null>(sesionGuardada);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => sesionGuardada() !== null);
  
  useEffect(() => {
    if (!localStorage.getItem('auth_token')) return;
    if (!sesionGuardada()) {
      logout();
      return;
    }
    // Si la sesión venció en la base, se pide iniciar sesión de nuevo
    supabase.rpc('admin_check').then(({ data, error }) => {
      if (!error && data === false) logout();
    });
  }, []);

  const login = async (email: string, password: string): Promise<boolean> => {
    try {
      // Valida usuario y contraseña en la base (contraseñas encriptadas)
      await adminLoginRpc(email.trim(), password);
    } catch {
      return false;
    }
    const token = JSON.stringify({ id: email.trim(), username: email.trim() });
    localStorage.setItem('auth_token', token);
    setUser({ id: email.trim(), username: email.trim() });
    setIsAuthenticated(true);
    return true;
  };

  const logout = () => {
    localStorage.removeItem('auth_token');
    localStorage.removeItem(ADMIN_TOKEN_KEY);
    setUser(null);
    setIsAuthenticated(false);
  };
  
  return (
    <AuthContext.Provider value={{ user, login, logout, isAuthenticated }}>
      {children}
    </AuthContext.Provider>
  );
};