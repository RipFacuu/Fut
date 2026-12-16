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
  const [user, setUser] = useState<User | null>(null);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  
  useEffect(() => {
    const token = localStorage.getItem('auth_token');
    if (!token) return;
    try {
      const parsed = JSON.parse(token);
      // Sin token de sesión válido en la base, hay que volver a iniciar sesión
      if (!localStorage.getItem(ADMIN_TOKEN_KEY)) throw new Error('sin sesion');
      setUser({ id: parsed.id, username: parsed.username });
      setIsAuthenticated(true);
      supabase.rpc('admin_check').then(({ data, error }) => {
        if (!error && data === false) logout();
      });
    } catch {
      logout();
    }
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