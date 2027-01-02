import { useState } from 'react';
import { Outlet, NavLink, Link, useNavigate, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Home,
  Compass,
  ClipboardList,
  Kanban,
  FileText,
  User,
  LogOut,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { useApp } from '../context/AppContext';

const DESKTOP_NAV_ITEMS = [
  { to: '/dashboard', label: 'Home', icon: Home },
  { to: '/jobs', label: 'Discover', icon: Compass },
  { to: '/applications', label: 'Applications', icon: ClipboardList },
  { to: '/board', label: 'Board', icon: Kanban },
  { to: '/resume', label: 'Resume', icon: FileText },
  { to: '/profile', label: 'Profile', icon: User },
];

const MOBILE_NAV_ITEMS = [
  { to: '/dashboard', label: 'Home', icon: Home },
  { to: '/jobs', label: 'Discover', icon: Compass },
  { to: '/applications', label: 'Applications', icon: ClipboardList },
  { to: '/board', label: 'Board', icon: Kanban },
  { to: '/profile', label: 'Profile', icon: User },
];

export function BrandMark() {
  return (
    <div className="flex size-8 shrink-0 items-center justify-center rounded-[10px] bg-[#0A6C55] text-white">
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <rect x="4" y="4" width="16" height="16" rx="2.5" />
        <path d="M8.5 9.5h7" />
        <path d="M8.5 14h4.5" />
        <circle cx="15.5" cy="14" r="1.4" fill="currentColor" stroke="none" />
      </svg>
    </div>
  );
}

export default function Layout() {
  const navigate = useNavigate();
  const location = useLocation();
  const { logout, isDemoMode, demoProfile } = useApp();
  const [collapsed, setCollapsed] = useState(false);

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  const displayName = demoProfile.full_name?.trim() || 'Account';
  const displayEmail = demoProfile.email?.trim() || (isDemoMode ? 'Demo workspace' : '');
  const initial = (demoProfile.full_name?.trim()?.[0] || demoProfile.email?.trim()?.[0] || 'U').toUpperCase();

  return (
    <div
      data-theme="light"
      className="workspace-shell flex min-h-screen flex-col overflow-x-clip bg-[#F7F8F7] text-[#16201D] lg:flex-row"
    >
      {/* Mobile Top Bar (< lg) */}
      <header className="sticky top-0 z-30 flex h-[52px] shrink-0 items-center justify-between border-b border-[#E3E7E5] bg-white px-4 lg:hidden">
        <Link to="/dashboard" className="flex items-center gap-2.5 min-w-0">
          <BrandMark />
          <span className="text-[15px] font-semibold tracking-[-0.015em] text-[#16201D] truncate">
            RecruitOS
          </span>
          {isDemoMode && (
            <span className="rounded-[6px] border border-[#E3E7E5] bg-[#F7F8F7] px-1.5 py-0.5 text-[12px] font-medium text-[#5B6662]">
              Demo
            </span>
          )}
        </Link>

        <div className="flex items-center gap-1.5 shrink-0">
          <Link
            to="/profile"
            title={displayName}
            aria-label="Open profile"
            className="flex size-8 items-center justify-center rounded-full bg-[#ECF6F2] text-[13px] font-semibold text-[#0A6C55] border border-[#E3E7E5]"
          >
            {initial}
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            className="flex size-8 items-center justify-center rounded-[10px] text-[#5B6662] hover:bg-[#ECF6F2] hover:text-[#16201D] transition-colors"
            title="Sign out"
            aria-label="Sign out"
          >
            <LogOut className="size-4" />
          </button>
        </div>
      </header>

      {/* Desktop Collapsible Left Sidebar (lg+) */}
      <aside
        aria-label="Primary navigation"
        className={`relative hidden lg:flex shrink-0 flex-col border-r border-[#E3E7E5] bg-white sticky top-0 h-screen transition-[width] duration-150 ease-out ${
          collapsed ? 'w-[68px]' : 'w-[236px]'
        }`}
      >
        {/* Floating pill chevron toggle on the seam */}
        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-expanded={!collapsed}
          className="absolute -right-3 top-1/2 z-40 flex h-8 w-6 -translate-y-1/2 items-center justify-center rounded-full border border-[#E3E7E5] bg-white text-[#5B6662] hover:border-[#0A6C55] hover:text-[#0A6C55] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A6C55] focus-visible:ring-offset-1"
        >
          {collapsed ? <ChevronRight className="size-3.5" /> : <ChevronLeft className="size-3.5" />}
        </button>

        {/* Brand top */}
        <div
          className={`flex h-16 shrink-0 items-center border-b border-[#E3E7E5] ${
            collapsed ? 'justify-center px-2' : 'gap-2.5 px-4'
          }`}
        >
          <Link to="/dashboard" className="flex items-center gap-2.5 min-w-0">
            <BrandMark />
            {!collapsed && (
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-[16px] font-semibold tracking-[-0.02em] text-[#16201D] truncate">
                  RecruitOS
                </span>
                {isDemoMode && (
                  <span className="shrink-0 rounded-[6px] border border-[#E3E7E5] bg-[#F7F8F7] px-1.5 py-0.5 text-[12px] font-medium leading-none text-[#5B6662]">
                    Demo
                  </span>
                )}
              </div>
            )}
          </Link>
        </div>

        {/* Navigation links */}
        <nav className={`flex flex-1 flex-col gap-1 overflow-y-auto py-4 ${collapsed ? 'px-2.5' : 'px-3'}`}>
          {DESKTOP_NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              title={collapsed ? label : undefined}
              aria-label={collapsed ? label : undefined}
              className={({ isActive }) =>
                `flex items-center rounded-[10px] text-[15px] leading-[1.4] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A6C55] ${
                  collapsed ? 'justify-center p-2.5' : 'gap-3 px-3 py-2.5'
                } ${
                  isActive
                    ? 'bg-[#ECF6F2] font-semibold text-[#0A6C55]'
                    : 'font-medium text-[#5B6662] hover:bg-[#F7F8F7] hover:text-[#16201D]'
                }`
              }
            >
              <Icon className="size-[18px] shrink-0" />
              {!collapsed && <span className="truncate">{label}</span>}
            </NavLink>
          ))}
        </nav>

        {/* Bottom user profile & sign out */}
        <div className={`shrink-0 border-t border-[#E3E7E5] py-3 ${collapsed ? 'px-2.5' : 'px-3'}`}>
          <div className={`flex items-center ${collapsed ? 'flex-col gap-2' : 'justify-between gap-2'}`}>
            <Link
              to="/profile"
              title={displayName}
              aria-label="Open profile"
              className={`flex min-w-0 items-center rounded-[10px] transition-colors hover:bg-[#F7F8F7] ${
                collapsed ? 'justify-center p-1.5' : 'flex-1 gap-2.5 px-2 py-1.5'
              }`}
            >
              <span className="flex size-8 shrink-0 items-center justify-center rounded-full border border-[#E3E7E5] bg-[#ECF6F2] text-[13px] font-semibold text-[#0A6C55]">
                {initial}
              </span>
              {!collapsed && (
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px] font-medium leading-[1.3] text-[#16201D]">
                    {displayName}
                  </span>
                  {displayEmail && (
                    <span className="block truncate text-[12px] leading-[1.3] text-[#5B6662]">
                      {displayEmail}
                    </span>
                  )}
                </span>
              )}
            </Link>

            <button
              type="button"
              onClick={handleLogout}
              title="Sign out"
              aria-label="Sign out"
              className="flex size-8 shrink-0 items-center justify-center rounded-[10px] text-[#5B6662] hover:bg-[#F7F8F7] hover:text-[#16201D] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A6C55]"
            >
              <LogOut className="size-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 min-w-0 px-4 py-4 pb-24 lg:px-6 lg:py-5 lg:pb-8">
        <motion.div
          key={location.pathname}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.16, ease: 'easeOut' }}
          className="w-full min-w-0"
        >
          <Outlet />
        </motion.div>
      </main>

      {/* Mobile Bottom Nav (< lg) */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-[#E3E7E5] bg-white lg:hidden"
      >
        <div className="grid grid-cols-5 px-1 py-1.5">
          {MOBILE_NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                `flex flex-col items-center justify-center gap-0.5 rounded-[10px] py-1.5 text-[12px] leading-tight transition-colors ${
                  isActive
                    ? 'bg-[#ECF6F2] font-semibold text-[#0A6C55]'
                    : 'font-medium text-[#5B6662] hover:text-[#16201D]'
                }`
              }
            >
              <Icon className="size-[18px]" />
              <span className="truncate max-w-full">{label}</span>
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  );
}
