'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Coffee,
  LayoutDashboard,
  Kanban,
  Users,
  Building2,
  UserCheck,
  CheckSquare,
  Package,
  FileText,
  Receipt,
  LogOut,
  Menu,
  X,
  Bell,
  Shield,
  BarChart3,
  Search,
} from 'lucide-react';
import { apiClient, getAccessToken, setAccessToken, restoreSession, getUser } from '../../lib/api-client';
import { Permission, UserRole, ROLE_PERMISSIONS } from '@brewcrate/shared';
import { CommandPalette } from './command-palette';

interface AppLayoutProps {
  children: React.ReactNode;
}

export function AppLayout({ children }: AppLayoutProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<{ name: string; email: string; role: string } | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setCommandPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  useEffect(() => {
    if (!getAccessToken()) {
      restoreSession().then((session) => {
        if (!session) {
          router.push('/login');
        } else {
          setUser(session.user);
        }
      });
    } else {
      const storedUser = getUser() || (typeof window !== 'undefined' ? JSON.parse(localStorage.getItem('brewcrate_user') || 'null') : null);
      if (storedUser) setUser(storedUser);
    }
  }, [router]);

  const handleLogout = async () => {
    try {
      await apiClient.post('/auth/logout');
    } catch {
      // Continue client cleanup even if network fails
    }
    setAccessToken(null);
    localStorage.removeItem('brewcrate_user');
    router.push('/login');
  };

  const allNavItems = [
    { label: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
    { label: 'Deals Kanban', href: '/deals', icon: Kanban, permission: Permission.DEALS_READ },
    { label: 'Leads & Scoring', href: '/leads', icon: Users, permission: Permission.LEADS_READ },
    { label: 'Companies', href: '/companies', icon: Building2, permission: Permission.COMPANIES_READ },
    { label: 'Contacts', href: '/contacts', icon: UserCheck, permission: Permission.CONTACTS_READ },
    { label: 'Tasks', href: '/tasks', icon: CheckSquare, permission: Permission.TASKS_READ },
    { label: 'Inventory', href: '/inventory', icon: Package, permission: Permission.PRODUCTS_READ },
    { label: 'Quotes', href: '/quotes', icon: FileText, permission: Permission.QUOTES_READ },
    { label: 'Invoices', href: '/invoices', icon: Receipt, permission: Permission.INVOICES_READ },
    { label: 'Reports', href: '/reports', icon: BarChart3 },
  ];

  // If Admin, include user administration & audit log
  if (user?.role === UserRole.ADMIN) {
    allNavItems.push({ label: 'Users', href: '/admin/users', icon: Shield, permission: undefined as any });
    allNavItems.push({ label: 'Audit Logs', href: '/admin/audit-logs', icon: Shield, permission: undefined as any });
  }

  // Role-aware navigation filtering via ROLE_PERMISSIONS matrix
  const navItems = allNavItems.filter((item) => {
    if (!item.permission) return true;
    if (!user?.role) return false;
    if (user.role === UserRole.ADMIN) return true;
    const userPerms = ROLE_PERMISSIONS[user.role as UserRole] || [];
    return userPerms.includes(item.permission);
  });

  const getRoleBadgeColor = (role?: string) => {
    switch (role) {
      case 'ADMIN':
        return 'bg-rose-950 text-rose-300 border-rose-800';
      case 'SALES_MANAGER':
        return 'bg-purple-950 text-purple-300 border-purple-800';
      case 'SALES_REP':
        return 'bg-amber-950 text-amber-300 border-amber-800';
      case 'INVENTORY_MANAGER':
        return 'bg-emerald-950 text-emerald-300 border-emerald-800';
      case 'ACCOUNTANT':
        return 'bg-blue-950 text-blue-300 border-blue-800';
      default:
        return 'bg-stone-800 text-stone-300 border-stone-700';
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-stone-100 text-stone-900 font-sans">
      {/* Top Navbar */}
      <header className="bg-stone-900 text-stone-100 border-b border-stone-800 sticky top-0 z-40 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            {/* Brand Logo */}
            <div className="flex items-center gap-3">
              <Link href="/dashboard" className="flex items-center gap-2.5 font-bold text-lg text-amber-500 hover:text-amber-400 transition-colors">
                <div className="w-9 h-9 rounded-lg bg-amber-600/20 border border-amber-500/40 flex items-center justify-center shadow-inner">
                  <Coffee className="w-5 h-5 text-amber-500" />
                </div>
                <div className="flex flex-col">
                  <span className="leading-tight">BrewCrate</span>
                  <span className="text-[10px] uppercase tracking-wider text-amber-500/70 font-semibold">Specialty B2B</span>
                </div>
              </Link>
            </div>

            {/* Desktop Navigation links */}
            <nav className="hidden lg:flex items-center gap-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                      isActive
                        ? 'bg-amber-600/20 text-amber-400 border border-amber-500/30 shadow-sm'
                        : 'text-stone-300 hover:text-white hover:bg-stone-800/80'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>

            {/* Quick Search & User Profile */}
            <div className="flex items-center gap-3">
              <button
                onClick={() => setCommandPaletteOpen(true)}
                className="hidden md:flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-stone-800/80 hover:bg-stone-800 text-stone-400 hover:text-stone-200 text-xs border border-stone-700 transition"
              >
                <Search className="w-3.5 h-3.5" />
                <span>Search</span>
                <kbd className="px-1.5 py-0.2 text-[10px] font-mono bg-stone-900 border border-stone-700 rounded text-stone-400">
                  ⌘K
                </kbd>
              </button>

              {user ? (
                <div className="flex items-center gap-3">
                  <div className="hidden sm:flex flex-col items-end">
                    <span className="text-xs font-bold text-stone-200">{user.name}</span>
                    <span className={`text-[10px] font-mono px-1.5 py-0.2 rounded border ${getRoleBadgeColor(user.role)}`}>
                      {user.role}
                    </span>
                  </div>
                  <button
                    onClick={handleLogout}
                    title="Sign Out"
                    className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-stone-400 hover:text-rose-400 hover:bg-stone-800 transition-colors border border-transparent hover:border-stone-700"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span className="hidden md:inline">Sign Out</span>
                  </button>
                </div>
              ) : (
                <Link
                  href="/login"
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-700 hover:bg-amber-800 text-white transition-colors"
                >
                  Sign In
                </Link>
              )}

              {/* Mobile Menu Button */}
              <button
                onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                className="lg:hidden p-1.5 rounded-lg text-stone-400 hover:text-white hover:bg-stone-800"
              >
                {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>
            </div>
          </div>
        </div>

        {/* Mobile dropdown navigation */}
        {mobileMenuOpen && (
          <div className="lg:hidden bg-stone-950 border-b border-stone-800 px-4 pt-2 pb-4 space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium ${
                    isActive
                      ? 'bg-amber-600/20 text-amber-400 border border-amber-500/30'
                      : 'text-stone-300 hover:text-white hover:bg-stone-900'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </div>
        )}
      </header>

      {/* Main Content Area */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {children}
      </main>

      {/* Footer */}
      <footer className="bg-stone-900 text-stone-400 text-xs py-4 border-t border-stone-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-2">
          <p>© 2026 BrewCrate Wholesaler ERP & CRM. Built for Specialty Roasters & Cafés.</p>
          <div className="flex items-center gap-4 text-stone-500">
            <span>Next.js 14 App Router</span>
            <span>•</span>
            <span>PostgreSQL pg_trgm</span>
            <span>•</span>
            <span>Prisma ORM</span>
          </div>
        </div>
      </footer>

      {/* Cmd+K Command Palette */}
      <CommandPalette isOpen={commandPaletteOpen} onClose={() => setCommandPaletteOpen(false)} />
    </div>
  );
}
