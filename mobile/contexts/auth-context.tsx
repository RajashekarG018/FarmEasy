import React, { createContext, useContext, useEffect, useState } from 'react';
import { Session, User } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { getUserRole, UserRole } from '@/types/user-role';

interface AuthContextType {
  session: Session | null;
  user: User | null;
  role: UserRole;
  loading: boolean;
  signIn: (email: string, password: string, role?: UserRole) => Promise<{ error: Error | null }>;
  signUp: (email: string, password: string, fullName?: string, role?: UserRole) => Promise<{ error: Error | null }>;
  signOut: () => Promise<{ error: Error | null }>;
}

const AuthContext = createContext<AuthContextType>({
  session: null,
  user: null,
  role: 'farmer',
  loading: true,
  signIn: async () => ({ error: null }),
  signUp: async () => ({ error: null }),
  signOut: async () => ({ error: null }),
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [role, setRole] = useState<UserRole>('farmer');
  const [loading, setLoading] = useState<boolean>(true);

  const isSigningInRef = React.useRef(false);

  const loadSessionAndRole = async (incomingSession: Session | null) => {
    if (isSigningInRef.current) return;
    
    // Double-check the actual session to prevent race conditions where a SIGNED_IN
    // event is processed right after we called signOut() due to a role mismatch.
    const { data: { session: actualSession } } = await supabase.auth.getSession();
    const currentSession = actualSession || null;
    
    setSession(currentSession);
    setUser(currentSession?.user ?? null);
    
    if (currentSession?.user) {
      // Fetch role from profiles table
      const { data, error } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', currentSession.user.id)
        .single();
        
      if (data && !error) {
        setRole(getUserRole(data.role));
      } else {
         // fallback to app_metadata or default if profile fetch fails
         setRole(getUserRole(currentSession.user.app_metadata.role));
      }
    } else {
      setRole('farmer');
    }
    setLoading(false);
  };

  useEffect(() => {
    // 1. Fetch initial session
    supabase.auth.getSession().then(({ data: { session: initialSession } }) => {
      loadSessionAndRole(initialSession);
    }).catch(() => {
      setLoading(false);
    });

    // 2. Listen for auth changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, newSession) => {
      loadSessionAndRole(newSession);
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  const signIn = async (email: string, password: string, role?: UserRole) => {
    try {
      isSigningInRef.current = true;
      setLoading(true);

      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      
      if (data.user && role && !error) {
        // Fetch the actual role from the profiles table
        const { data: profileData, error: profileError } = await supabase
          .from('profiles')
          .select('role')
          .eq('id', data.user.id)
          .single();

        const actualRole = profileData?.role || data.user.app_metadata.role || 'farmer';

        // Enforce strict role matching
        if (actualRole !== role) {
          await supabase.auth.signOut();
          isSigningInRef.current = false;
          setLoading(false);
          return { error: new Error(`Access denied. This account is registered as a ${actualRole}.`) };
        }
        
        // Match succeeded
        setRole(getUserRole(actualRole));
        setSession(data.session);
        setUser(data.user);
      } else if (data.session && !role && !error) {
         // If no role provided, we must fetch it to ensure app is in correct state
         const { data: profileData } = await supabase
           .from('profiles')
           .select('role')
           .eq('id', data.user.id)
           .single();
         const actualRole = profileData?.role || data.user.app_metadata.role || 'farmer';
         setRole(getUserRole(actualRole));
         setSession(data.session);
         setUser(data.user);
      }
      
      isSigningInRef.current = false;
      setLoading(false);
      return { error };
    } catch (err: any) {
      isSigningInRef.current = false;
      setLoading(false);
      return { error: err };
    }
  };

  const signUp = async (email: string, password: string, fullName?: string, role: UserRole = 'farmer') => {
    try {
      const { error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: {
            full_name: fullName?.trim() || '',
            role: role,
          },
        },
      });

      if (error) return { error };

      // If user profile table exists or needed, it can be populated here or via Supabase trigger
      return { error: null };
    } catch (err: any) {
      return { error: err };
    }
  };

  const signOut = async () => {
    try {
      const { error } = await supabase.auth.signOut();
      return { error };
    } catch (err: any) {
      return { error: err };
    }
  };

  return (
    <AuthContext.Provider
      value={{
        session,
        user,
        role,
        loading,
        signIn,
        signUp,
        signOut,
      }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
