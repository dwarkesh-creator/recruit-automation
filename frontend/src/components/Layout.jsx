import { Outlet, NavLink, Link, useNavigate, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Layers, Bookmark, User, LogOut } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { getDiceBearAvatarUrl } from '../services/freeApis';

const NAV_ITEMS = [
  { to: '/swipe', label: 'Discover', icon: Layers },
  { to: '/saved', label: 'Saved', icon: Bookmark },
  { to: '/profile', label: 'Profile', icon: User },
];

export function BrandMark() {
  return (
    <div className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/15 bg-[#1E100A] text-[#F8EFEA] shadow-[inset_0_1px_0_rgba(255,232,214,0.12)]">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
        <rect x="4" y="4" width="16" height="16" rx="2" />
        <path d="M9 9h6" />
        <path d="M9 13h4" />
        <circle cx="15.5" cy="15.5" r="1.8" fill="#F95B1C" stroke="none" />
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
    <div className="min-h-screen overflow-x-hidden bg-[#0D0502] text-[#F8EFEA] flex flex-col">
      {/* Unified Warm-Dark Sticky Header */}
      <header className="sticky top-0 z-30 border-b border-line bg-[#0D0502]/92 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link to="/" className="flex items-center gap-2.5">
            <BrandMark />
            <span className="font-display text-base font-bold tracking-tight text-white">
              RecruitOS
            </span>
            {isDemoMode && (
              <span className="badge-demo">
                Demo
              </span>
            )}
          </Link>

          <nav className="hidden md:flex items-center gap-1" aria-label="Primary navigation">
            {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  `flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-[#F95B1C]/15 text-[#FFD7C2] border border-[#F95B1C]/35'
                      : 'text-[#CBB6A9] border border-transparent hover:bg-white/[0.06] hover:text-white'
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
              className="flex items-center gap-2 rounded-full border border-line bg-[#180D08] py-1 pl-1 pr-3 hover:border-line-strong transition-colors"
            >
              <img
                src={avatarUrl}
                alt={demoProfile.full_name || 'Candidate'}
                className="h-6 w-6 rounded-full object-cover bg-[#2A170E]"
              />
              <span className="hidden sm:inline text-xs font-medium text-[#F8EFEA] max-w-[96px] truncate">
                {demoProfile.full_name?.split(' ')[0] || 'Account'}
              </span>
            </Link>

            <button
              type="button"
              onClick={handleLogout}
              className="flex h-8 w-8 items-center justify-center rounded-xl text-[#CBB6A9] hover:bg-white/[0.08] hover:text-white transition-colors"
              title="Sign out"
              aria-label="Sign out"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content with short smooth fade */}
      <main className="flex-1 mx-auto w-full max-w-4xl min-w-0 px-4 py-6 pb-24 sm:px-6 md:py-8 md:pb-12">
        <motion.div
          key={location.pathname}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.22, ease: 'easeOut' }}
        >
          <Outlet />
        </motion.div>
      </main>

      {/* Mobile Bottom Nav */}
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 inset-x-0 z-30 border-t border-line bg-[#120805]/95 backdrop-blur-md md:hidden"
      >
        <div className="flex items-center justify-around py-2 px-2">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                `flex flex-col items-center gap-1 rounded-xl px-3 py-1 text-[11px] font-medium transition-colors ${
                  isActive ? 'text-[#FF8A54]' : 'text-[#A99284] hover:text-white'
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
