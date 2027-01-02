import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { useEffect } from 'react';
import { Toaster } from 'react-hot-toast';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { AppProvider, useApp } from './context/AppContext';
import Landing from './pages/Landing';
import Login from './pages/Login';
import Register from './pages/Register';
import Onboarding from './pages/Onboarding';
import Profile from './pages/Profile';
import Jobs from './pages/Jobs';
import Resume from './pages/Resume';
import Dashboard from './pages/Dashboard';
import Applications from './pages/Applications';
import Board from './pages/Board';
import ApplyPage from './pages/ApplyPage';
import Layout from './components/Layout';

function LoadingScreen() {
  return (
    <div data-theme="light" className="workspace-shell flex min-h-screen items-center justify-center bg-[#F7F8F7]">
      <div className="h-7 w-7 animate-spin rounded-full border-2 border-[#E3E7E5] border-t-[#0A6C55]" />
    </div>
  );
}

function ProtectedRoute({ children, requireOnboarding = true }) {
  const { isAuthenticated, authReady, isDemoMode, onboardingCompleted } = useApp();
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  if (!authReady) return <LoadingScreen />;
  if (requireOnboarding && !isDemoMode && !onboardingCompleted) {
    return <Navigate to="/onboarding" replace />;
  }
  return children;
}

function PageFade({ children }) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.22, ease: 'easeOut' }}
      className="min-h-screen"
    >
      {children}
    </motion.div>
  );
}

function AppRoutes() {
  const { isAuthenticated, onboardingCompleted, isDemoMode } = useApp();
  const location = useLocation();
  const isWorkspaceRoute = ['/dashboard', '/jobs', '/swipe', '/saved', '/resume', '/profile', '/apply', '/applications', '/board'].includes(location.pathname);
  const routeKey = isWorkspaceRoute ? 'workspace' : location.pathname;
  const authRedirect = !isDemoMode && !onboardingCompleted ? '/onboarding' : '/jobs';

  return (
    <AnimatePresence mode="wait" initial={false}>
      <Routes location={location} key={routeKey}>
        <Route path="/" element={<PageFade><Landing /></PageFade>} />
        <Route
          path="/login"
          element={isAuthenticated ? <Navigate to={authRedirect} replace /> : <PageFade><Login /></PageFade>}
        />
        <Route
          path="/register"
          element={isAuthenticated ? <Navigate to={authRedirect} replace /> : <PageFade><Register /></PageFade>}
        />
        <Route
          path="/onboarding"
          element={
            <ProtectedRoute requireOnboarding={false}>
              <PageFade><Onboarding /></PageFade>
            </ProtectedRoute>
          }
        />

        <Route
          element={
            <ProtectedRoute requireOnboarding={true}>
              <PageFade>
                <Layout />
              </PageFade>
            </ProtectedRoute>
          }
        >
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/jobs" element={<Jobs />} />
          <Route path="/swipe" element={<Navigate to="/jobs" replace />} />
          <Route path="/applications" element={<Applications />} />
          <Route path="/board" element={<Board />} />
          <Route path="/saved" element={<Navigate to="/applications" replace />} />
          <Route path="/resume" element={<Resume />} />
          <Route path="/profile" element={<Profile />} />
          <Route path="/apply" element={<ApplyPage />} />
        </Route>

        <Route path="*" element={<Navigate to={isAuthenticated ? authRedirect : '/'} replace />} />
      </Routes>
    </AnimatePresence>
  );
}

function AppShell() {
  const location = useLocation();
  const darkRoute = ['/', '/login', '/register'].includes(location.pathname);
  useEffect(() => {
    if (darkRoute) document.documentElement.removeAttribute('data-app-theme');
    else document.documentElement.dataset.appTheme = 'light';
  }, [darkRoute]);

  return (
    <>
      <Toaster
        position="bottom-right"
        toastOptions={{
          style: { background: 'var(--bg-surface)', color: 'var(--text-primary)', border: '1px solid var(--border-subtle)', borderRadius: '12px', fontSize: '13px', padding: '10px 14px' },
          success: { iconTheme: { primary: 'var(--text-secondary)', secondary: 'var(--bg-surface)' } },
          error: { iconTheme: { primary: 'var(--text-secondary)', secondary: 'var(--bg-surface)' } },
        }}
      />
      <AppRoutes />
    </>
  );
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <AppProvider>
        <BrowserRouter>
          <AppShell />
        </BrowserRouter>
      </AppProvider>
    </MotionConfig>
  );
}
