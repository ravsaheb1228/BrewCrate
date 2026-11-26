'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Coffee,
  Kanban,
  Users,
  Building2,
  FileText,
  Package,
  Receipt,
  LogOut,
  UserCheck,
} from 'lucide-react';
import { apiClient } from '../../lib/api-client';

interface AppLayoutProps {
  children: React.ReactNode;
}

export function AppLayout({ children }: AppLayoutProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<{ name: string; email: string; role: string } | null>(null);

  useEffect(() => {
    const storedUser = localStorage.getItem('brewcrate_user');
    if (storedUser) {
      try {
        setUser(JSON.parse(storedUser));
      } catch {
        // ignore
      }
    }
  }, []);

  const handleLogout = async () => {
    try {
      await apiClient.post('/auth/logout');
    } catch {
      // Continue client cleanup even if network fails
    }
    localStorage.removeItem('brewcrate_access_token');
    localStorage.removeItem('brewcrate_user');
    router.push('/login');
  };

  const navItems = [
    { label: 'Deals Kanban', href: '/deals', icon: Kanban },
    { label: 'Leads', href: '/leads', icon: Users },
    { label: 'Companies', href: '/companies', icon: Building2 },
    { label: 'Contacts', href: '/contacts', icon: UserCheck },
    { label: 'Inventory', href: '/inventory', icon: Package },
    { label: 'Quotes', href: '/quotes', icon: FileText },
    { label: 'Invoices', href: '/invoices', icon: Receipt },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-stone-100 text-stone-900">
      {/* Top Navbar */}
      <header className="bg-stone-900 text-stone-100 border-b border-stone-800 sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            {/* Brand Logo */}
            <div className="flex items-center gap-3">
              <Link href="/deals" className="flex items-center gap-2 font-bold text-lg text-amber-500 hover:text-amber-400 transition-colors">
                <div className="w-9 h-9 rounded-lg bg-amber-600/20 border border-amber-500/40 flex items-center justify-center">
                  <Coffee className="w-5 h-5 text-amber-500" />
                </div>
                <span>BrewCrate <span className="text-xs font-normal text-stone-400 px-1.5 py-0.5 rounded bg-stone-800 border border-stone-700">ERP/CRM</span></span>
              </Link>
            </div>

            {/* Navigation links */}
            <nav className="hidden md:flex items-center gap-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-amber-600/20 text-amber-400 border border-amber-500/30'
                        : 'text-stone-300 hover:text-white hover:bg-stone-800'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>

            {/* User Profile & Logout */}
            <div className="flex items-center gap-3">
              {user && (
                <div className="hidden sm:flex flex-col text-right">
                  <span className="text-xs font-semibold text-stone-200">{user.name}</span>
                  <span className="text-[10px] text-amber-400 font-mono tracking-wider">{user.role}</span>
                </div>
              )}
              <button
                onClick={handleLogout}
                title="Log out"
                className="p-2 rounded-md text-stone-400 hover:text-red-400 hover:bg-stone-800 transition-colors"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col">{children}</main>
    </div>
  );
}
