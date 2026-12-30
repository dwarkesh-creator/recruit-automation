import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { AppProvider, useApp } from './context/AppContext';
import Landing from './pages/Landing';
import Login from './pages/Login';
import Register from './pages/Register';
import Onboarding from './pages/Onboarding';
import Profile from './pages/Profile';
import SwipeFeed from './pages/SwipeFeed';
import Applications from './pages/Applications';
import Layout from './components/Layout';

function LoadingScreen() {
  return (
    <div className="min-h-screen bg-[#0D0502] flex items-center justify-center">
      <div className="h-7 w-7 rounded-full border-2 border-white/15 border-t-[#F95B1C] animate-spin" />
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
  const isWorkspaceRoute = ['/swipe', '/saved', '/profile'].includes(location.pathname);
  const routeKey = isWorkspaceRoute ? 'workspace' : location.pathname;
  const authRedirect = !isDemoMode && !onboardingCompleted ? '/onboarding' : '/swipe';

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
          <Route path="/swipe" element={<SwipeFeed />} />
          <Route path="/saved" element={<Applications />} />
          <Route path="/profile" element={<Profile />} />
          <Route path="/dashboard" element={<Navigate to="/swipe" replace />} />
          <Route path="/applications" element={<Navigate to="/saved" replace />} />
        </Route>

        <Route path="*" element={<Navigate to={isAuthenticated ? authRedirect : '/'} replace />} />
      </Routes>
    </AnimatePresence>
  );
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <AppProvider>
        <BrowserRouter>
          <Toaster
            position="bottom-right"
            toastOptions={{
              style: {
                background: '#1E100A',
                color: '#F8EFEA',
                border: '1px solid rgba(255, 232, 214, 0.14)',
                borderRadius: '12px',
                fontSize: '13px',
                padding: '10px 14px',
              },
              success: { iconTheme: { primary: '#F95B1C', secondary: '#180D08' } },
              error: { iconTheme: { primary: '#FB7185', secondary: '#180D08' } },
            }}
          />
          <AppRoutes />
        </BrowserRouter>
      </AppProvider>
    </MotionConfig>
  );
}
