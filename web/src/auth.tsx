import { createContext, ReactNode, useContext, useState } from 'react';
import { api, User } from './api';

interface AuthState {
  user: User | null;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthState>(null!);
export const useAuth = () => useContext(AuthContext);

const savedUser = (): User | null => JSON.parse(localStorage.getItem('user') ?? 'null');

/** Keeps the logged-in user and token in localStorage so a refresh stays signed in. */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState(savedUser);

  const save = ({ token, user }: { token: string; user: User }) => {
    localStorage.setItem('token', token);
    localStorage.setItem('user', JSON.stringify(user));
    setUser(user);
  };

  const value: AuthState = {
    user,
    login: async (email, password) => save(await api('/auth/login', 'POST', { email, password })),
    register: async (name, email, password) =>
      save(await api('/auth/register', 'POST', { name, email, password })),
    logout: () => {
      localStorage.clear();
      setUser(null);
    },
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
