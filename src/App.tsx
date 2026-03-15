import { lazy, Suspense } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes, Navigate } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { ProtectedRoute } from "@/components/ProtectedRoute";

const Index = lazy(() => import("./pages/Index"));
const NotFound = lazy(() => import("./pages/NotFound"));
const AuthPage = lazy(() => import("./pages/AuthPage"));
const EmailConfirmationPage = lazy(() => import("./pages/EmailConfirmationPage"));
const AboutPage = lazy(() => import("./pages/AboutPage"));
const ContactPage = lazy(() => import("./pages/ContactPage"));
const MessagesPage = lazy(() => import("./pages/MessagesPage"));
const ProfilePage = lazy(() => import("./pages/ProfilePage"));

const RestaurantDashboard = lazy(() => import("./pages/restaurant/RestaurantDashboard"));
const CreateListing = lazy(() => import("./pages/restaurant/CreateListing"));
const RestaurantListings = lazy(() => import("./pages/restaurant/RestaurantListings"));
const RestaurantRequests = lazy(() => import("./pages/restaurant/RestaurantRequests.tsx"));

const NgoDashboard = lazy(() => import("./pages/ngo/NgoDashboard"));
const BrowseFood = lazy(() => import("./pages/ngo/BrowseFood"));
const NgoRequests = lazy(() => import("./pages/ngo/NgoRequests.tsx"));

const VolunteerDashboard = lazy(() => import("./pages/volunteer/VolunteerDashboard.tsx"));
const VolunteerAssignments = lazy(() => import("./pages/volunteer/VolunteerAssignments.tsx"));
const VolunteerHistory = lazy(() => import("./pages/volunteer/VolunteerHistory"));

const AdminDashboard = lazy(() => import("./pages/admin/AdminDashboard"));
const AdminVerify = lazy(() => import("./pages/admin/AdminVerify"));
const AdminDonations = lazy(() => import("./pages/admin/AdminPages").then((module) => ({ default: module.AdminDonations })));
const AdminReports = lazy(() => import("./pages/admin/AdminPages").then((module) => ({ default: module.AdminReports })));
const AdminAnalytics = lazy(() => import("./pages/admin/AdminPages").then((module) => ({ default: module.AdminAnalytics })));
const AdminUsers = lazy(() => import("./pages/admin/AdminPages").then((module) => ({ default: module.AdminUsers })));

const queryClient = new QueryClient();

function RouteLoadingScreen() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-background">
      <div className="text-center">
        <div className="w-8 h-8 animate-spin rounded-full border-2 border-primary border-t-transparent mx-auto mb-4"></div>
        <p className="text-muted-foreground text-sm">Loading...</p>
      </div>
    </div>
  );
}

function AuthRedirect() {
  const { user, profile, loading } = useAuth();
  const metadataRole = String(user?.user_metadata?.role || 'restaurant').toLowerCase();
  const effectiveRole = ['restaurant', 'ngo', 'volunteer', 'admin'].includes(metadataRole)
    ? metadataRole
    : 'restaurant';
  const role = profile?.role || effectiveRole;

  console.log('AuthRedirect state:', { user: !!user, profile: !!profile, loading, role: profile?.role });

  // If still loading and user exists, show loading screen
  if (loading) {
    return <RouteLoadingScreen />;
  }

  // User exists, redirect immediately using profile role or auth metadata role.
  if (user) {
    console.log('User found, redirecting to:', `/${role}/dashboard`);
    return <Navigate to={`/${role}/dashboard`} replace />;
  }

  // No user, show auth page
  if (!user) {
    console.log('No user, showing auth page');
    return <AuthPage />;
  }
  
  // Fallback
  return <AuthPage />;
}

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <AuthProvider>
          <Suspense fallback={<RouteLoadingScreen />}>
            <Routes>
              <Route path="/" element={<Index />} />
              <Route path="/auth" element={<AuthRedirect />} />
              <Route path="/email-confirmation" element={<EmailConfirmationPage />} />
              <Route path="/about" element={<AboutPage />} />
              <Route path="/contact" element={<ContactPage />} />

              {/* Restaurant */}
              <Route path="/restaurant/dashboard" element={<ProtectedRoute allowedRoles={['restaurant']}><RestaurantDashboard /></ProtectedRoute>} />
              <Route path="/restaurant/listings" element={<ProtectedRoute allowedRoles={['restaurant']}><RestaurantListings /></ProtectedRoute>} />
              <Route path="/restaurant/listings/new" element={<ProtectedRoute allowedRoles={['restaurant']}><CreateListing /></ProtectedRoute>} />
              <Route path="/restaurant/requests" element={<ProtectedRoute allowedRoles={['restaurant']}><RestaurantRequests /></ProtectedRoute>} />
              <Route path="/restaurant/messages" element={<ProtectedRoute allowedRoles={['restaurant']}><MessagesPage /></ProtectedRoute>} />
              <Route path="/restaurant/profile" element={<ProtectedRoute allowedRoles={['restaurant']}><ProfilePage /></ProtectedRoute>} />

              {/* NGO */}
              <Route path="/ngo/dashboard" element={<ProtectedRoute allowedRoles={['ngo']}><NgoDashboard /></ProtectedRoute>} />
              <Route path="/ngo/browse" element={<ProtectedRoute allowedRoles={['ngo']}><BrowseFood /></ProtectedRoute>} />
              <Route path="/ngo/requests" element={<ProtectedRoute allowedRoles={['ngo']}><NgoRequests /></ProtectedRoute>} />
              <Route path="/ngo/messages" element={<ProtectedRoute allowedRoles={['ngo']}><MessagesPage /></ProtectedRoute>} />
              <Route path="/ngo/profile" element={<ProtectedRoute allowedRoles={['ngo']}><ProfilePage /></ProtectedRoute>} />

              {/* Volunteer */}
              <Route path="/volunteer/dashboard" element={<ProtectedRoute allowedRoles={['volunteer']}><VolunteerDashboard /></ProtectedRoute>} />
              <Route path="/volunteer/assignments" element={<ProtectedRoute allowedRoles={['volunteer']}><VolunteerAssignments /></ProtectedRoute>} />
              <Route path="/volunteer/history" element={<ProtectedRoute allowedRoles={['volunteer']}><VolunteerHistory /></ProtectedRoute>} />
              <Route path="/volunteer/profile" element={<ProtectedRoute allowedRoles={['volunteer']}><ProfilePage /></ProtectedRoute>} />

              {/* Admin */}
              <Route path="/admin/dashboard" element={<ProtectedRoute allowedRoles={['admin']}><AdminDashboard /></ProtectedRoute>} />
              <Route path="/admin/verify" element={<ProtectedRoute allowedRoles={['admin']}><AdminVerify /></ProtectedRoute>} />
              <Route path="/admin/donations" element={<ProtectedRoute allowedRoles={['admin']}><AdminDonations /></ProtectedRoute>} />
              <Route path="/admin/reports" element={<ProtectedRoute allowedRoles={['admin']}><AdminReports /></ProtectedRoute>} />
              <Route path="/admin/analytics" element={<ProtectedRoute allowedRoles={['admin']}><AdminAnalytics /></ProtectedRoute>} />
              <Route path="/admin/users" element={<ProtectedRoute allowedRoles={['admin']}><AdminUsers /></ProtectedRoute>} />
              <Route path="/admin/profile" element={<ProtectedRoute allowedRoles={['admin']}><ProfilePage /></ProtectedRoute>} />

              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
