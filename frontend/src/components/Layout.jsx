import { Outlet, NavLink, Link, useNavigate, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { LayoutDashboard, Layers, Briefcase, User, LogOut } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { getDiceBearAvatarUrl } from '../services/freeApis';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Overview', icon: LayoutDashboard },
  { to: '/swipe', label: 'Discover', icon: Layers },
  { to: '/applications', label: 'Applications', icon: Briefcase },
  { to: '/profile', label: 'Profile', icon: User },
];

export function BrandMark() {
  return (
    <div className="flex h-7 w-7 items-center justify-center rounded-md border border-white/15 bg-[#18181B] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
        <rect x="4" y="4" width="16" height="16" rx="2" />
        <path d="M9 9h6" />
        <path d="M9 13h4" />
        <circle cx="15.5" cy="15.5" r="1.6" fill="#10B981" stroke="none" />
      </svg>
    </div>
  );
}

export default function Layout() {
  const navigate = useNavigate();
  const location = useLocation();
  const { logout, isDemoMode, demoProfile, apiSettings } = useApp();

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  const avatarUrl =
    demoProfile.avatar_url ||
    getDiceBearAvatarUrl(demoProfile.avatar_seed || demoProfile.full_name || 'RecruitOS', apiSettings.avatarStyle);

  return (
    <div className="min-h-screen bg-[#FAFAFB] text-slate-900 flex flex-col">
      {/* Clean Sticky Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link to="/" className="flex items-center gap-2.5">
            <BrandMark />
            <span className="font-display text-base font-bold tracking-tight text-slate-900">
              RecruitOS
            </span>
            {isDemoMode && (
              <span className="hidden sm:inline-flex items-center rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-medium text-indigo-700 border border-indigo-100">
                Demo
              </span>
            )}
          </Link>

          <nav className="hidden md:flex items-center gap-1">
            {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  `flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-slate-100 text-slate-900'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }`
                }
              >
                <Icon className="h-4 w-4" />
                {label}
              </NavLink>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <Link
              to="/profile"
              className="flex items-center gap-2 rounded-full border border-slate-200 bg-white py-1 pl-1 pr-3 hover:border-slate-300 transition-colors"
            >
              <img
                src={avatarUrl}
                alt={demoProfile.full_name || 'Candidate'}
                className="h-6 w-6 rounded-full object-cover bg-slate-100"
              />
              <span className="hidden sm:inline text-xs font-medium text-slate-700 max-w-[96px] truncate">
                {demoProfile.full_name?.split(' ')[0] || 'Account'}
              </span>
            </Link>

            <button
              onClick={handleLogout}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors"
              title="Sign out"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content with smooth cinematic transition */}
      <main className="flex-1 mx-auto w-full max-w-6xl px-4 py-8 pb-24 sm:px-6 md:py-10 md:pb-14">
        <motion.div
          key={location.pathname}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
        >
          <Outlet />
        </motion.div>
      </main>

      {/* Mobile Bottom Nav */}
      <nav className="fixed bottom-0 inset-x-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur-md md:hidden">
        <div className="flex items-center justify-around py-2 px-2">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                `flex flex-col items-center gap-1 rounded-lg px-3 py-1 text-[11px] font-medium ${
                  isActive ? 'text-indigo-600' : 'text-slate-500'
                }`
              }
            >
              <Icon className="h-4 w-4" />
              <span>{label}</span>
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  );
}
