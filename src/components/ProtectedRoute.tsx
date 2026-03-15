import { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { UserRole } from '@/types/database';
import { Loader2 } from 'lucide-react';

interface ProtectedRouteProps {
  children: ReactNode;
  allowedRoles?: UserRole[];
}

export function ProtectedRoute({ children, allowedRoles }: ProtectedRouteProps) {
  const { user, profile, loading } = useAuth();
  const metadataRole = String(user?.user_metadata?.role || 'restaurant').toLowerCase();
  const effectiveRole: UserRole = ['restaurant', 'ngo', 'volunteer', 'admin'].includes(metadataRole)
    ? (metadataRole as UserRole)
    : 'restaurant';
  const role = profile?.role ?? effectiveRole;

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!user) {
    console.log('No user, redirecting to auth');
    return <Navigate to="/auth" replace />;
  }

  if (allowedRoles && !allowedRoles.includes(role)) {
    console.log('User role not allowed, redirecting to role dashboard:', role);
    return <Navigate to={`/${role}/dashboard`} replace />;
  }

  return <>{children}</>;
}
