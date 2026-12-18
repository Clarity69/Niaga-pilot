import { createContext } from 'react';

export type Role = 'owner' | 'staff';

export interface Me {
  user: { id: string; fullName: string; role: Role };
  business: { id: string; name: string; city: string };
}

export type AuthStatus = 'loading' | 'signedOut' | 'ready' | 'error';

export interface AuthState {
  status: AuthStatus;
  me: Me | null;
  error: string | null;
  isOwner: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  retry: () => void;
}

export const AuthContext = createContext<AuthState | null>(null);
