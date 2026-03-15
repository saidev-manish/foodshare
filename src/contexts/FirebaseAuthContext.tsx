import { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import {
  User,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut as firebaseSignOut,
  signInWithPopup,
  onAuthStateChanged,
} from 'firebase/auth';
import { doc, setDoc, getDoc, collection, query, where, getDocs } from 'firebase/firestore';
import { auth, db, googleProvider } from '@/lib/firebase';
import { Profile, UserRole } from '@/types/database';

interface AuthContextType {
  user: User | null;
  profile: Profile | null;
  loading: boolean;
  signUp: (email: string, password: string, role: UserRole, fullName: string) => Promise<{ error: any }>;
  signIn: (email: string, password: string) => Promise<{ error: any }>;
  signInWithGoogle: () => Promise<{ error: any }>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function FirebaseAuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchProfile = async (userId: string) => {
    try {
      console.log('Fetching profile for user:', userId);
      
      const profileDoc = await getDoc(doc(db, 'profiles', userId));
      
      if (profileDoc.exists()) {
        const data = profileDoc.data();
        console.log('Profile found:', data);
        setProfile({
          id: userId,
          full_name: data.full_name,
          email: data.email,
          role: data.role,
          phone: data.phone || null,
          avatar_url: data.avatar_url || null,
          verified: data.verified || false,
          created_at: data.created_at,
        });
      } else {
        console.log('Profile not found');
      }
      setLoading(false);
    } catch (err) {
      console.error('Exception fetching profile:', err);
      setLoading(false);
    }
  };

  const refreshProfile = async () => {
    if (user) await fetchProfile(user.uid);
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      console.log('Auth state changed:', currentUser?.uid);
      setUser(currentUser);
      
      if (currentUser) {
        await fetchProfile(currentUser.uid);
      } else {
        setProfile(null);
        setLoading(false);
      }
    });

    return () => unsubscribe();
  }, []);

  const signUp = async (email: string, password: string, role: UserRole, fullName: string) => {
    try {
      console.log('Starting signup for:', email, 'role:', role);
      
      // Create user in Firebase Auth
      const userCredential = await createUserWithEmailAndPassword(auth, email, password);
      const userId = userCredential.user.uid;

      console.log('User created:', userId);

      // Create profile in Firestore
      const profileData = {
        id: userId,
        email,
        full_name: fullName,
        role,
        phone: null,
        avatar_url: null,
        verified: role === 'volunteer',
        created_at: new Date().toISOString(),
      };

      await setDoc(doc(db, 'profiles', userId), profileData);
      console.log('Profile created successfully');

      // Create role-specific profile
      if (role === 'restaurant') {
        console.log('Creating restaurant profile...');
        await setDoc(doc(db, 'restaurant_profiles', userId), {
          profile_id: userId,
          business_name: fullName,
          business_type: null,
          address: null,
          city: null,
          state: null,
          pincode: null,
          latitude: null,
          longitude: null,
          description: null,
          verification_docs_url: null,
          created_at: new Date().toISOString(),
        });
        console.log('Restaurant profile created');
      } else if (role === 'ngo') {
        console.log('Creating NGO profile...');
        await setDoc(doc(db, 'ngo_profiles', userId), {
          profile_id: userId,
          organization_name: fullName,
          organization_type: null,
          address: null,
          city: null,
          state: null,
          pincode: null,
          latitude: null,
          longitude: null,
          description: null,
          verification_docs_url: null,
          created_at: new Date().toISOString(),
        });
        console.log('NGO profile created');
      }

      console.log('Signup complete');
      return { error: null };
    } catch (err) {
      console.error('Signup exception:', err);
      return { error: err };
    }
  };

  const signIn = async (email: string, password: string) => {
    try {
      console.log('Signing in:', email);
      await signInWithEmailAndPassword(auth, email, password);
      console.log('Sign in successful');
      return { error: null };
    } catch (err) {
      console.error('Sign in error:', err);
      return { error: err };
    }
  };

  const signInWithGoogle = async () => {
    try {
      console.log('Starting Google sign in');
      const result = await signInWithPopup(auth, googleProvider);
      const userId = result.user.uid;

      console.log('Google sign in successful:', userId);

      // Check if profile exists
      const profileDoc = await getDoc(doc(db, 'profiles', userId));

      if (!profileDoc.exists()) {
        console.log('Creating new profile for Google user');
        // Create profile for new Google user
        const profileData = {
          id: userId,
          email: result.user.email,
          full_name: result.user.displayName || 'User',
          role: 'restaurant' as UserRole, // Default role
          phone: null,
          avatar_url: result.user.photoURL || null,
          verified: false,
          created_at: new Date().toISOString(),
        };

        await setDoc(doc(db, 'profiles', userId), profileData);
        console.log('Profile created for Google user');

        // Create default restaurant profile
        await setDoc(doc(db, 'restaurant_profiles', userId), {
          profile_id: userId,
          business_name: result.user.displayName || 'Restaurant',
          business_type: null,
          address: null,
          city: null,
          state: null,
          pincode: null,
          latitude: null,
          longitude: null,
          description: null,
          verification_docs_url: null,
          created_at: new Date().toISOString(),
        });
      }

      return { error: null };
    } catch (err) {
      console.error('Google sign in error:', err);
      return { error: err };
    }
  };

  const signOut = async () => {
    try {
      console.log('Signing out...');
      setUser(null);
      setProfile(null);
      await firebaseSignOut(auth);
      console.log('Sign out complete');
    } catch (err) {
      console.error('Sign out error:', err);
    }
  };

  return (
    <AuthContext.Provider value={{ user, profile, loading, signUp, signIn, signInWithGoogle, signOut, refreshProfile }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within FirebaseAuthProvider');
  return context;
};
