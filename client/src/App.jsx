/**
 * ACROCARE — App Shell & Router
 * Sets up providers, routes, and protected route guards.
 */
import React, { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, Outlet, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { WsProvider, useWs } from './context/WsContext';
import { NotifProvider } from './context/NotifContext';
import Navbar from './components/Navbar';
import { PageLoader } from './components/UI';

// ─── Pages ────────────────────────────────────────────────────────────────────
import LandingPage      from './pages/LandingPage';
import LoginPage        from './pages/auth/LoginPage';
import RegisterPage     from './pages/auth/RegisterPage';

// Student
import StudentDashboard   from './pages/student/StudentDashboard';
import CounsellorList     from './pages/student/CounsellorList';
import BookingPage        from './pages/student/BookingPage';
import StudentAppointments from './pages/student/StudentAppointments';
import WaitlistPage       from './pages/student/WaitlistPage';
import NotificationsPage  from './pages/NotificationsPage';

// Counsellor
import CounsellorDashboard  from './pages/counsellor/CounsellorDashboard';
import AvailabilityPage     from './pages/counsellor/AvailabilityPage';
import SessionsPage         from './pages/counsellor/SessionsPage';
import WellnessPage         from './pages/counsellor/WellnessPage';

// Admin
import AdminDashboard       from './pages/admin/AdminDashboard';
import AdminUsers           from './pages/admin/AdminUsers';
import AdminCounsellors     from './pages/admin/AdminCounsellors';
import AdminAppointments    from './pages/admin/AdminAppointments';

// ─── WS Connector: starts WS when logged in ──────────────────────────────────
function WsConnector() {
  const { user } = useAuth();
  const { startConnection, disconnect } = useWs();
  useEffect(() => {
    if (user) startConnection();
    else disconnect();
    return () => {};
  }, [user, startConnection, disconnect]);
  return null;
}

// ─── Protected layout: redirects if not authenticated ────────────────────────
function ProtectedLayout({ allowedRoles }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) return <PageLoader />;
  if (!user) return <Navigate to="/login" state={{ from: location }} replace />;
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to={`/${user.role}`} replace />;
  }

  return (
    <>
      <Navbar />
      <main className="main-content" id="main-content">
        <Outlet />
      </main>
    </>
  );
}

// ─── Public layout: redirects logged-in users away ───────────────────────────
function PublicLayout() {
  const { user, loading } = useAuth();
  if (loading) return <PageLoader />;
  if (user) return <Navigate to={`/${user.role}`} replace />;
  return <Outlet />;
}

// ─── App ──────────────────────────────────────────────────────────────────────
export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <WsProvider>
          <NotifProvider>
            <WsConnector />
            <Routes>
              {/* Public */}
              <Route path="/" element={<LandingPage />} />
              <Route element={<PublicLayout />}>
                <Route path="/login" element={<LoginPage />} />
                <Route path="/register" element={<RegisterPage />} />
              </Route>

              {/* Student routes */}
              <Route element={<ProtectedLayout allowedRoles={['student']} />}>
                <Route path="/student" element={<StudentDashboard />} />
                <Route path="/student/counsellors" element={<CounsellorList />} />
                <Route path="/student/counsellors/:id/book" element={<BookingPage />} />
                <Route path="/student/appointments" element={<StudentAppointments />} />
                <Route path="/student/waitlist" element={<WaitlistPage />} />
                <Route path="/student/notifications" element={<NotificationsPage />} />
              </Route>

              {/* Counsellor routes */}
              <Route element={<ProtectedLayout allowedRoles={['counsellor']} />}>
                <Route path="/counsellor" element={<CounsellorDashboard />} />
                <Route path="/counsellor/availability" element={<AvailabilityPage />} />
                <Route path="/counsellor/sessions" element={<SessionsPage />} />
                <Route path="/counsellor/wellness" element={<WellnessPage />} />
                <Route path="/counsellor/notifications" element={<NotificationsPage />} />
              </Route>

              {/* Admin routes */}
              <Route element={<ProtectedLayout allowedRoles={['admin']} />}>
                <Route path="/admin" element={<AdminDashboard />} />
                <Route path="/admin/users" element={<AdminUsers />} />
                <Route path="/admin/counsellors" element={<AdminCounsellors />} />
                <Route path="/admin/appointments" element={<AdminAppointments />} />
                <Route path="/admin/notifications" element={<NotificationsPage />} />
              </Route>

              {/* Fallback */}
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </NotifProvider>
        </WsProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
