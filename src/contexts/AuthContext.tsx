import { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { User, Session } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { Profile, UserRole } from '@/types/database';

interface AuthContextType {
  user: User | null;
  session: Session | null;
  profile: Profile | null;
  loading: boolean;
  signUp: (email: string, password: string, role: UserRole, fullName: string) => Promise<{ error: any; role?: UserRole }>;
  signIn: (email: string, password: string) => Promise<{ error: any; role?: UserRole }>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  const normalizeRole = (value: unknown): UserRole => {
    const role = String(value || 'restaurant').toLowerCase();
    if (role === 'restaurant' || role === 'ngo' || role === 'volunteer' || role === 'admin') {
      return role;
    }
    return 'restaurant';
  };

  const ensureRoleProfile = async (userId: string, role: UserRole, fullName: string) => {
    if (role === 'restaurant') {
      const { data } = await supabase
        .from('restaurant_profiles')
        .select('id')
        .eq('profile_id', userId)
        .limit(1);
      if (!data || data.length === 0) {
        await supabase.from('restaurant_profiles').insert({
          profile_id: userId,
          business_name: fullName || 'My Restaurant',
        });
      }
    } else if (role === 'ngo') {
      const { data } = await supabase
        .from('ngo_profiles')
        .select('id')
        .eq('profile_id', userId)
        .limit(1);
      if (!data || data.length === 0) {
        await supabase.from('ngo_profiles').insert({
          profile_id: userId,
          organization_name: fullName || 'My Organization',
        });
      }
    }
  };

  const persistUserRole = async (
    userId: string,
    email: string,
    role: UserRole,
    fullName: string
  ) => {
    await supabase.from('profiles').upsert({
      id: userId,
      email,
      full_name: fullName || 'User',
      role,
      verified: role === 'volunteer',
    });

    try {
      await ensureRoleProfile(userId, role, fullName);
    } catch {
      // Non-critical: auth should still continue even if role-profile bootstrap fails.
    }
  };

  const fetchProfile = async (authUser: User) => {
    const userId = authUser.id;
    const metadataRole = String(authUser.user_metadata?.role || 'restaurant').toLowerCase();
    const safeRole: UserRole = ['restaurant', 'ngo', 'volunteer', 'admin'].includes(metadataRole)
      ? (metadataRole as UserRole)
      : 'restaurant';
    const metadataName = String(authUser.user_metadata?.full_name || '').trim() || 'User';

    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .single();

    if (error || !data) {
      // Fallback path when DB trigger failed during auth signup.
      const { data: created } = await supabase
        .from('profiles')
        .upsert({
          id: userId,
          email: authUser.email ?? '',
          full_name: metadataName,
          role: safeRole,
          verified: safeRole === 'volunteer',
        })
        .select('*')
        .single();

      try {
        await ensureRoleProfile(userId, safeRole, metadataName);
      } catch {
        // Keep auth usable even if role profile bootstrap fails.
      }
      setProfile((created as Profile) ?? null);
      setLoading(false);
      return;
    }

    try {
      await ensureRoleProfile(userId, data.role as UserRole, data.full_name || metadataName);
    } catch {
      // Keep auth usable even if role profile bootstrap fails.
    }
    setProfile(data as Profile);
    setLoading(false);
  };

  const refreshProfile = async () => {
    if (user) await fetchProfile(user);
  };

  useEffect(() => {
    let isMounted = true;

    // Listen for future auth changes (sign in, sign out, token refresh)
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (_event, session) => {
        if (!isMounted) return;
        setSession(session);
        setUser(session?.user ?? null);
        if (session?.user) {
          // Unblock route transition immediately; hydrate profile in background.
          setLoading(false);
          void fetchProfile(session.user);
        } else {
          setProfile(null);
          setLoading(false);
        }
      }
    );

    // Load existing session on mount
    supabase.auth.getSession().then(async ({ data: { session } }) => {
      if (!isMounted) return;
      setSession(session);
      setUser(session?.user ?? null);
      if (session?.user) {
        // Unblock route transition immediately; hydrate profile in background.
        setLoading(false);
        void fetchProfile(session.user);
      } else {
        setLoading(false);
      }
    });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, []);

  /**
   * Sign up a new user.
   * The DB trigger `handle_new_user` automatically creates:
   *   - public.profiles (with correct role + verified flag)
   *   - public.restaurant_profiles  (if role = 'restaurant')
   *   - public.ngo_profiles          (if role = 'ngo')
   * All inside a SECURITY DEFINER function, so RLS is bypassed safely.
   */
  const signUp = async (email: string, password: string, role: UserRole, fullName: string) => {
    const normalizedRole = normalizeRole(role);
    const normalizedName = fullName?.trim() || 'User';

    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: normalizedName, role: normalizedRole },
      },
    });

    if (error) {
      const looksLikeEmailFailure =
        error.message?.toLowerCase().includes('error sending confirmation email') ||
        error.message?.toLowerCase().includes('unexpected_failure');

      if (looksLikeEmailFailure) {
        return {
          error: new Error(
            'Email confirmation is enabled in Supabase. Turn off Confirm email in Authentication > Providers > Email for instant signup.'
          ),
        };
      }

      return { error, role: normalizedRole };
    }

    if (!data.user) return { error: new Error('Signup failed — no user returned.'), role: normalizedRole };

    // With confirm-email disabled, a session should already exist. If not, try immediate sign-in.
    if (!data.session) {
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email,
        password,
      });
      if (signInError) {
        return {
          error: new Error(
            'Account created, but automatic login failed. Please sign in manually.'
          ),
          role: normalizedRole,
        };
      }
    }

    await persistUserRole(data.user.id, data.user.email || email, normalizedRole, normalizedName);

    return { error: null, role: normalizedRole };
  };

  const signIn = async (email: string, password: string) => {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) return { error };

    const user = data.user;
    const rawMetadataRole = user?.user_metadata?.role;

    const displayName = String(user?.user_metadata?.full_name || '').trim() || 'User';

    // If metadata has a valid role, use it immediately for faster redirect.
    if (rawMetadataRole) {
      const metadataRole = normalizeRole(rawMetadataRole);
      await persistUserRole(user.id, user.email || email, metadataRole, displayName);
      return { error: null, role: metadataRole };
    }

    // Fallback to profiles table when metadata is missing.
    const { data: profileData } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .single();

    const resolvedRole = normalizeRole(profileData?.role);
    await persistUserRole(user.id, user.email || email, resolvedRole, displayName);
    return { error: null, role: resolvedRole };
  };

  const signOut = async () => {
    setUser(null);
    setSession(null);
    setProfile(null);
    await supabase.auth.signOut();
  };

  return (
    <AuthContext.Provider value={{ user, session, profile, loading, signUp, signIn, signOut, refreshProfile }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
};

