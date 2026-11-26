'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import {
  Search,
  LayoutDashboard,
  Kanban,
  Users,
  Building2,
  UserCheck,
  CheckSquare,
  Package,
  FileText,
  Receipt,
  BarChart3,
  ShieldCheck,
  History,
  X,
  ArrowRight,
} from 'lucide-react';
import { apiClient } from '@/lib/api-client';

interface SearchResultItem {
  id: string;
  title: string;
  category: 'Navigation' | 'Deal' | 'Company' | 'Contact' | 'Product';
  subtitle?: string;
  href: string;
}

const STATIC_NAV: SearchResultItem[] = [
  { id: 'nav-dash', title: 'Dashboard', category: 'Navigation', subtitle: 'Executive wholesale KPIs', href: '/dashboard' },
  { id: 'nav-deals', title: 'Deals Pipeline', category: 'Navigation', subtitle: 'Kanban board & roast contracts', href: '/deals' },
  { id: 'nav-leads', title: 'Leads & Scoring', category: 'Navigation', subtitle: 'Rule-based coffee lead engine', href: '/leads' },
  { id: 'nav-comp', title: 'Wholesale Companies', category: 'Navigation', subtitle: 'Cafes, roasteries & chains', href: '/companies' },
  { id: 'nav-contacts', title: 'Key Contacts', category: 'Navigation', subtitle: 'Coffee buyers & Q-graders', href: '/contacts' },
  { id: 'nav-tasks', title: 'Tasks & Cuppings', category: 'Navigation', subtitle: 'Cupping sessions & follow-ups', href: '/tasks' },
  { id: 'nav-inv', title: 'Green Coffee Inventory', category: 'Navigation', subtitle: 'Origins, lots, & FIFO stock', href: '/inventory' },
  { id: 'nav-quotes', title: 'Price Quotes', category: 'Navigation', subtitle: 'Formal pricing quotes', href: '/quotes' },
  { id: 'nav-invoices', title: 'Wholesale Invoices', category: 'Navigation', subtitle: 'Commercial billing & payments', href: '/invoices' },
  { id: 'nav-reports', title: 'Financial & AR Reports', category: 'Navigation', subtitle: 'Revenue, margins & AR aging', href: '/reports' },
  { id: 'nav-users', title: 'Team User Management', category: 'Navigation', subtitle: 'Admin user roles & access', href: '/admin/users' },
  { id: 'nav-audit', title: 'Audit Trail Records', category: 'Navigation', subtitle: 'Immutable compliance logs', href: '/admin/audit-logs' },
];

export function CommandPalette({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [dynamicResults, setDynamicResults] = useState<SearchResultItem[]>([]);
  const [selectedIndex, setSelectedIndex] = useState(0);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        onClose();
      }
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  useEffect(() => {
    if (!query.trim()) {
      setDynamicResults([]);
      return;
    }

    const timer = setTimeout(async () => {
      try {
        const [compRes, prodRes] = await Promise.all([
          apiClient.get(`/companies?search=${encodeURIComponent(query)}&limit=4`).catch(() => ({ data: { data: [] } })),
          apiClient.get(`/products?search=${encodeURIComponent(query)}&limit=4`).catch(() => ({ data: { data: [] } })),
        ]);

        const items: SearchResultItem[] = [];

        for (const c of compRes.data?.data || []) {
          items.push({
            id: `comp-${c.id}`,
            title: c.name,
            category: 'Company',
            subtitle: `${c.status} • Credit $${Number(c.creditLimit).toLocaleString()}`,
            href: '/companies',
          });
        }

        for (const p of prodRes.data?.data || []) {
          items.push({
            id: `prod-${p.id}`,
            title: p.name,
            category: 'Product',
            subtitle: `${p.origin || p.type} • SKU: ${p.sku} • Stock: ${p.quantityOnHand} ${p.unitOfMeasure}`,
            href: '/inventory',
          });
        }

        setDynamicResults(items);
      } catch {
        // Ignore search errors
      }
    }, 200);

    return () => clearTimeout(timer);
  }, [query]);

  if (!isOpen) return null;

  const filteredStatic = STATIC_NAV.filter(
    (item) =>
      item.title.toLowerCase().includes(query.toLowerCase()) ||
      (item.subtitle && item.subtitle.toLowerCase().includes(query.toLowerCase())),
  );

  const allItems = [...dynamicResults, ...filteredStatic];

  const handleSelect = (href: string) => {
    onClose();
    router.push(href);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-20 bg-black/60 p-4 backdrop-blur-sm">
      <div className="bg-white rounded-2xl max-w-xl w-full shadow-2xl border border-stone-200 overflow-hidden flex flex-col max-h-[500px]">
        {/* Search Input Bar */}
        <div className="flex items-center px-4 py-3 border-b border-stone-200 gap-3">
          <Search className="w-5 h-5 text-stone-400 shrink-0" />
          <input
            autoFocus
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            placeholder="Type a command or search coffee lots, accounts, deals..."
            className="flex-1 bg-transparent text-sm text-stone-900 placeholder:text-stone-400 focus:outline-none"
          />
          <kbd className="hidden sm:inline-block px-1.5 py-0.5 text-[10px] font-mono text-stone-400 bg-stone-100 border border-stone-300 rounded">
            ESC
          </kbd>
          <button onClick={onClose} className="text-stone-400 hover:text-stone-600 sm:hidden">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Results List */}
        <div className="overflow-y-auto p-2 space-y-1 flex-1">
          {allItems.length === 0 ? (
            <div className="py-8 text-center text-xs text-stone-400">
              No matching pages, coffee lots, or accounts found.
            </div>
          ) : (
            allItems.map((item, idx) => (
              <div
                key={item.id}
                onClick={() => handleSelect(item.href)}
                className={`flex items-center justify-between px-3 py-2 rounded-xl text-xs cursor-pointer transition ${
                  idx === selectedIndex ? 'bg-amber-50 text-amber-900 font-semibold' : 'hover:bg-stone-50 text-stone-700'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                      item.category === 'Navigation'
                        ? 'bg-stone-200 text-stone-700'
                        : item.category === 'Company'
                        ? 'bg-blue-100 text-blue-800'
                        : 'bg-emerald-100 text-emerald-800'
                    }`}
                  >
                    {item.category}
                  </span>
                  <div>
                    <span className="font-medium text-stone-900">{item.title}</span>
                    {item.subtitle && <span className="ml-2 text-stone-400 text-[11px]">{item.subtitle}</span>}
                  </div>
                </div>
                <ArrowRight className="w-3.5 h-3.5 text-stone-400" />
              </div>
            ))
          )}
        </div>

        {/* Footer info */}
        <div className="px-4 py-2 border-t border-stone-100 bg-stone-50 text-[11px] text-stone-400 flex items-center justify-between">
          <span>Tip: Use <kbd className="font-mono text-stone-600">Cmd+K</kbd> anywhere to search</span>
          <span>BrewCrate Enterprise ERP</span>
        </div>
      </div>
    </div>
  );
}
