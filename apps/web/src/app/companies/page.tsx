'use client';

import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Building2,
  Search,
  Plus,
  Globe,
  MapPin,
  Users,
  Kanban,
  Receipt,
  X,
  ExternalLink,
  ChevronRight,
  ShieldCheck,
  CheckCircle2,
} from 'lucide-react';
import { AppLayout } from '@/components/layout/app-layout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { apiClient } from '@/lib/api-client';
import { CompanyStatus } from '@brewcrate/shared';
import Link from 'next/link';

interface Company {
  id: string;
  name: string;
  industry?: string;
  website?: string;
  address?: string;
  city?: string;
  country: string;
  status: string;
  createdAt: string;
  contacts?: Array<{ id: string; firstName: string; lastName: string; email: string }>;
  deals?: Array<{ id: string; title: string; value: number }>;
}

export default function CompaniesPage() {
  const queryClient = useQueryClient();
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [selectedCompany, setSelectedCompany] = useState<Company | null>(null);

  const [form, setForm] = useState({
    name: '',
    industry: 'Specialty Coffee Roaster',
    website: '',
    address: '',
    city: '',
    country: 'US',
    status: CompanyStatus.PROSPECT,
  });

  const { data: companiesResponse, isLoading } = useQuery({
    queryKey: ['companies-list', searchTerm],
    queryFn: async () => {
      const params = searchTerm ? `?search=${encodeURIComponent(searchTerm)}` : '';
      const res = await apiClient.get(`/companies${params}`);
      return (res.data?.data || []) as Company[];
    },
  });

  const companies: Company[] = companiesResponse || [];

  const filteredCompanies = companies.filter((c) => {
    const matchesSearch =
      c.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (c.city && c.city.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (c.industry && c.industry.toLowerCase().includes(searchTerm.toLowerCase()));
    const matchesStatus = statusFilter === 'ALL' || c.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const createCompanyMutation = useMutation({
    mutationFn: async (payload: any) => {
      const user = JSON.parse(localStorage.getItem('brewcrate_user') || '{}');
      return apiClient.post('/companies', {
        ...payload,
        ownerId: user.id || '00000000-0000-0000-0000-000000000001',
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['companies-list'] });
      setAddModalOpen(false);
      setForm({
        name: '',
        industry: 'Specialty Coffee Roaster',
        website: '',
        address: '',
        city: '',
        country: 'US',
        status: CompanyStatus.PROSPECT,
      });
    },
    onError: (err: any) => {
      alert(`Failed to add company: ${err.response?.data?.message || err.message}`);
    },
  });

  const getStatusBadge = (status: string) => {
    switch (status) {
      case CompanyStatus.ACTIVE:
        return 'bg-emerald-50 text-emerald-700 border-emerald-200';
      case CompanyStatus.PROSPECT:
        return 'bg-amber-50 text-amber-700 border-amber-200';
      case CompanyStatus.CHURNED:
        return 'bg-rose-50 text-rose-700 border-rose-200';
      default:
        return 'bg-stone-50 text-stone-600 border-stone-200';
    }
  };

  return (
    <AppLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-extrabold text-stone-900">Wholesale Accounts & Roasters</h1>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-stone-200 text-stone-800">
                {filteredCompanies.length} Accounts
              </span>
            </div>
            <p className="text-xs text-stone-500 mt-1">
              B2B accounts, specialty roasters, multi-location café chains, and commercial partners.
            </p>
          </div>

          <Button
            onClick={() => setAddModalOpen(true)}
            className="flex items-center gap-1.5 bg-amber-800 hover:bg-amber-900 text-white text-xs px-3.5 py-2 rounded-xl"
          >
            <Plus className="w-4 h-4" />
            <span>Add Account</span>
          </Button>
        </div>

        {/* Search & Filter */}
        <div className="p-4 rounded-2xl bg-white border border-stone-200 shadow-sm flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="relative w-full md:w-80">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-stone-400" />
            <Input
              type="text"
              placeholder="Search companies, cities, industries..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-9 text-xs"
            />
          </div>

          <div className="flex items-center gap-1.5">
            {['ALL', CompanyStatus.ACTIVE, CompanyStatus.PROSPECT, CompanyStatus.CHURNED].map((st) => (
              <button
                key={st}
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
                  statusFilter === st
                    ? 'bg-amber-800 text-white shadow-sm'
                    : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        {/* Company Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredCompanies.map((company) => (
            <div
              key={company.id}
              className="p-5 rounded-2xl bg-white border border-stone-200 shadow-sm hover:shadow-md transition flex flex-col justify-between"
            >
              <div>
                <div className="flex items-start justify-between gap-2 mb-2">
                  <div className="flex items-center gap-2.5">
                    <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-900 flex items-center justify-center font-bold text-sm shrink-0">
                      {company.name.charAt(0)}
                    </div>
                    <div>
                      <h3 className="font-bold text-stone-900 text-sm">{company.name}</h3>
                      <p className="text-[11px] text-stone-500">{company.industry || 'Coffee Account'}</p>
                    </div>
                  </div>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${getStatusBadge(company.status)}`}>
                    {company.status}
                  </span>
                </div>

                <div className="space-y-1.5 text-xs text-stone-600 mt-4 pt-3 border-t border-stone-100">
                  {company.city && (
                    <div className="flex items-center gap-2 text-stone-500">
                      <MapPin className="w-3.5 h-3.5 text-stone-400" />
                      <span>{company.address ? `${company.address}, ` : ''}{company.city}</span>
                    </div>
                  )}
                  {company.website && (
                    <div className="flex items-center gap-2 text-amber-700">
                      <Globe className="w-3.5 h-3.5 text-stone-400" />
                      <a href={company.website} target="_blank" rel="noreferrer" className="hover:underline truncate">
                        {company.website.replace('https://', '')}
                      </a>
                    </div>
                  )}
                  <div className="flex items-center gap-2 text-stone-500">
                    <ShieldCheck className="w-3.5 h-3.5 text-stone-400" />
                    <span>Verified Wholesale Account</span>
                  </div>
                </div>
              </div>

              <div className="mt-5 pt-3 border-t border-stone-100 flex items-center justify-between">
                <span className="text-[11px] text-stone-400">
                  {company.contacts?.length || 1} contact(s) linked
                </span>
                <button
                  onClick={() => setSelectedCompany(company)}
                  className="text-xs font-semibold text-amber-800 hover:text-amber-900 flex items-center gap-1"
                >
                  Account Details <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* Add Company Modal */}
        {addModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-stone-200">
              <div className="flex items-center justify-between pb-3 border-b border-stone-200">
                <h3 className="font-bold text-lg text-stone-900">Add Wholesale Account</h3>
                <button onClick={() => setAddModalOpen(false)} className="text-stone-400 hover:text-stone-600">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-4 py-4">
                <div>
                  <label className="block text-xs font-semibold text-stone-700 uppercase mb-1">
                    Company Name
                  </label>
                  <Input
                    placeholder="e.g. Counter Culture Roastery"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-700 uppercase mb-1">
                    Industry Type
                  </label>
                  <select
                    value={form.industry}
                    onChange={(e) => setForm({ ...form, industry: e.target.value })}
                    className="w-full h-10 rounded-lg border border-stone-300 px-3 text-xs focus:ring-2 focus:ring-amber-700"
                  >
                    <option value="Specialty Coffee Roaster">Specialty Coffee Roaster</option>
                    <option value="Café Chain (Multi-location)">Café Chain (Multi-location)</option>
                    <option value="Commercial Beverage Distributor">Commercial Beverage Distributor</option>
                    <option value="Hospitality & Hotel Group">Hospitality & Hotel Group</option>
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 uppercase mb-1">
                      City / State
                    </label>
                    <Input
                      placeholder="e.g. Portland, OR"
                      value={form.city}
                      onChange={(e) => setForm({ ...form, city: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 uppercase mb-1">
                      Website
                    </label>
                    <Input
                      placeholder="https://..."
                      value={form.website}
                      onChange={(e) => setForm({ ...form, website: e.target.value })}
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-700 uppercase mb-1">
                    Account Status
                  </label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value as any })}
                    className="w-full h-10 rounded-lg border border-stone-300 px-3 text-xs focus:ring-2 focus:ring-amber-700"
                  >
                    <option value={CompanyStatus.PROSPECT}>PROSPECT (Evaluating beans)</option>
                    <option value={CompanyStatus.ACTIVE}>ACTIVE (Recurring purchaser)</option>
                    <option value={CompanyStatus.CHURNED}>CHURNED</option>
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-stone-200">
                <Button variant="ghost" onClick={() => setAddModalOpen(false)}>
                  Cancel
                </Button>
                <Button
                  onClick={() => createCompanyMutation.mutate(form)}
                  disabled={!form.name || createCompanyMutation.isPending}
                >
                  {createCompanyMutation.isPending ? 'Saving...' : 'Add Account'}
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* Company Detail Slideover Modal */}
        {selectedCompany && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
            <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-stone-200 space-y-4">
              <div className="flex items-start justify-between pb-3 border-b border-stone-200">
                <div>
                  <h3 className="font-bold text-lg text-stone-900">{selectedCompany.name}</h3>
                  <p className="text-xs text-stone-500">{selectedCompany.industry}</p>
                </div>
                <button onClick={() => setSelectedCompany(null)} className="text-stone-400 hover:text-stone-600">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-3 p-3 bg-stone-50 rounded-xl">
                  <div>
                    <span className="text-stone-500 block">Status:</span>
                    <span className="font-bold text-stone-900">{selectedCompany.status}</span>
                  </div>
                  <div>
                    <span className="text-stone-500 block">Location:</span>
                    <span className="font-bold text-stone-900">{selectedCompany.city || 'United States'}</span>
                  </div>
                  <div>
                    <span className="text-stone-500 block">Status:</span>
                    <span className="font-bold text-stone-900">{selectedCompany.status}</span>
                  </div>
                  <div>
                    <span className="text-stone-500 block">Client Since:</span>
                    <span className="font-bold text-stone-900">{new Date(selectedCompany.createdAt).getFullYear()}</span>
                  </div>
                </div>

                <div>
                  <h4 className="font-bold text-stone-900 mb-1.5 flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-stone-500" /> Key Contacts
                  </h4>
                  {selectedCompany.contacts && selectedCompany.contacts.length > 0 ? (
                    <div className="space-y-1.5">
                      {selectedCompany.contacts.map((c) => (
                        <div key={c.id} className="p-2.5 bg-stone-50 rounded-lg flex items-center justify-between">
                          <span className="font-semibold text-stone-800">{c.firstName} {c.lastName}</span>
                          <span className="text-stone-500">{c.email}</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-stone-500 italic">No contacts registered yet.</p>
                  )}
                </div>

                <div>
                  <h4 className="font-bold text-stone-900 mb-1.5 flex items-center gap-1.5">
                    <Kanban className="w-3.5 h-3.5 text-stone-500" /> Active Deals
                  </h4>
                  {selectedCompany.deals && selectedCompany.deals.length > 0 ? (
                    <div className="space-y-1.5">
                      {selectedCompany.deals.map((d) => (
                        <div key={d.id} className="p-2.5 bg-stone-50 rounded-lg flex items-center justify-between">
                          <span className="font-semibold text-stone-800">{d.title}</span>
                          <span className="font-bold text-amber-800">${d.value.toLocaleString()}</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-stone-500 italic">No active deals found.</p>
                  )}
                </div>
              </div>

              <div className="pt-3 border-t border-stone-200 flex justify-end">
                <Button onClick={() => setSelectedCompany(null)}>Close</Button>
              </div>
            </div>
          </div>
        )}
      </div>
    </AppLayout>
  );
}
