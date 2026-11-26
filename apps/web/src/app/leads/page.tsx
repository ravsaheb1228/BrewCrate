'use client';

import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Users,
  Search,
  Plus,
  ArrowRight,
  Sparkles,
  Building2,
  UserCheck,
  Mail,
  Phone,
  Calendar,
  DollarSign,
  TrendingUp,
  X,
  AlertCircle,
  CheckCircle2,
  Trash2,
  ExternalLink,
  ChevronRight,
  Filter,
} from 'lucide-react';
import { AppLayout } from '@/components/layout/app-layout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { apiClient } from '@/lib/api-client';
import { LeadSource, LeadStatus } from '@brewcrate/shared';
import Link from 'next/link';

interface Lead {
  id: string;
  title: string;
  source: string;
  status: string;
  score: number;
  createdAt: string;
  owner?: { id: string; name: string; email: string };
  company?: { id: string; name: string };
  contact?: { id: string; firstName: string; lastName: string; email: string };
  convertedDeal?: { id: string; title: string; value: number };
}

export default function LeadsPage() {
  const queryClient = useQueryClient();
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [selectedLead, setSelectedLead] = useState<Lead | null>(null);
  const [user, setUser] = useState<{ role: string } | null>(() => {
    if (typeof window !== 'undefined') {
      try {
        const stored = localStorage.getItem('brewcrate_user');
        return stored ? JSON.parse(stored) : null;
      } catch {
        return null;
      }
    }
    return null;
  });

  React.useEffect(() => {
    const stored = localStorage.getItem('brewcrate_user');
    if (stored) {
      try {
        setUser(JSON.parse(stored));
      } catch {}
    }
  }, []);

  // Modal states
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [newLeadForm, setNewLeadForm] = useState({
    title: '',
    source: LeadSource.WEBSITE,
    status: LeadStatus.NEW,
    score: 50,
  });

  const [convertModalLead, setConvertModalLead] = useState<Lead | null>(null);
  const [convertForm, setConvertForm] = useState({
    dealTitle: '',
    dealValue: 15000,
    companyName: '',
    contactFirstName: '',
    contactLastName: '',
    contactEmail: '',
  });

  // Query Leads
  const { data: leadsResponse, isLoading } = useQuery({
    queryKey: ['leads-list', searchTerm],
    queryFn: async () => {
      const params = searchTerm ? `?search=${encodeURIComponent(searchTerm)}` : '';
      const res = await apiClient.get(`/leads${params}`);
      return (res.data?.data || []) as Lead[];
    },
    enabled: user?.role !== 'INVENTORY_MANAGER',
  });

  // RBAC Access Control Guard: INVENTORY_MANAGER has no LEADS_READ permission
  if (user && user.role === 'INVENTORY_MANAGER') {
    return (
      <AppLayout>
        <div data-testid="leads-access-denied" className="max-w-md mx-auto my-20 p-8 bg-white rounded-xl border border-red-200 text-center shadow-sm">
          <div className="w-12 h-12 rounded-full bg-red-100 text-red-600 flex items-center justify-center mx-auto mb-4 font-bold text-xl">
            403
          </div>
          <h2 className="text-lg font-bold text-stone-900 mb-2">Access Denied</h2>
          <p className="text-sm text-stone-600 mb-6">
            Your role (<span className="font-mono font-semibold text-red-600">INVENTORY_MANAGER</span>) lacks required permission: <span className="font-mono font-semibold text-red-600">LEADS_READ</span>.
          </p>
          <Link
            href="/inventory"
            className="inline-flex items-center px-4 py-2 bg-stone-900 text-white rounded-lg text-sm font-semibold hover:bg-stone-800"
          >
            Go to Inventory
          </Link>
        </div>
      </AppLayout>
    );
  }

  const leads: Lead[] = leadsResponse || [];

  const filteredLeads = leads.filter((lead) => {
    const matchesSearch =
      lead.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      lead.company?.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      lead.contact?.email.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesStatus = statusFilter === 'ALL' || lead.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  // Create Lead Mutation
  const createLeadMutation = useMutation({
    mutationFn: async (payload: any) => {
      const user = JSON.parse(localStorage.getItem('brewcrate_user') || '{}');
      return apiClient.post('/leads', {
        ...payload,
        ownerId: user.id || '00000000-0000-0000-0000-000000000001',
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['leads-list'] });
      setCreateModalOpen(false);
      setNewLeadForm({
        title: '',
        source: LeadSource.WEBSITE,
        status: LeadStatus.NEW,
        score: 50,
      });
    },
    onError: (err: any) => {
      alert(`Failed to create lead: ${err.response?.data?.message || err.message}`);
    },
  });

  // Convert Lead Mutation
  const convertLeadMutation = useMutation({
    mutationFn: async ({ leadId, data }: { leadId: string; data: any }) => {
      return apiClient.post(`/leads/${leadId}/convert`, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['leads-list'] });
      queryClient.invalidateQueries({ queryKey: ['deals-kanban'] });
      setConvertModalLead(null);
      alert('Lead successfully converted to Company, Contact, and Pipeline Deal!');
    },
    onError: (err: any) => {
      alert(`Conversion error: ${err.response?.data?.message || err.message}`);
    },
  });

  const openConvertModal = (lead: Lead) => {
    setConvertModalLead(lead);
    setConvertForm({
      dealTitle: lead.title,
      dealValue: 12000,
      companyName: lead.company?.name || '',
      contactFirstName: lead.contact?.firstName || '',
      contactLastName: lead.contact?.lastName || '',
      contactEmail: lead.contact?.email || '',
    });
  };

  const getScoreBadge = (score: number) => {
    if (score >= 70) {
      return (
        <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-900 border border-amber-300">
          <Sparkles className="w-3.5 h-3.5 text-amber-600" />
          <span>{score} (HOT)</span>
        </div>
      );
    }
    if (score >= 40) {
      return (
        <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-stone-100 text-stone-800 border border-stone-300">
          <span>{score} (WARM)</span>
        </div>
      );
    }
    return (
      <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-stone-100 text-stone-500 border border-stone-200">
        <span>{score} (COLD)</span>
      </div>
    );
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case LeadStatus.NEW:
        return 'bg-blue-50 text-blue-700 border-blue-200';
      case LeadStatus.CONTACTED:
        return 'bg-purple-50 text-purple-700 border-purple-200';
      case LeadStatus.QUALIFIED:
        return 'bg-emerald-50 text-emerald-700 border-emerald-200';
      case LeadStatus.UNQUALIFIED:
        return 'bg-stone-100 text-stone-600 border-stone-200';
      case LeadStatus.CONVERTED:
        return 'bg-amber-50 text-amber-800 border-amber-300 font-bold';
      default:
        return 'bg-stone-50 text-stone-600 border-stone-200';
    }
  };

  return (
    <AppLayout>
      <div className="space-y-6">
        {/* Header & Actions */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-extrabold text-stone-900">Leads & Scoring Engine</h1>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-800 border border-amber-200">
                Rule-Based 0–100
              </span>
            </div>
            <p className="text-xs text-stone-500 mt-1">
              Automated intent scoring based on coffee source fidelity, cupping engagement, and company profile.
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <Button
              onClick={() => setCreateModalOpen(true)}
              className="flex items-center gap-1.5 bg-amber-800 hover:bg-amber-900 text-white text-xs px-3.5 py-2 rounded-xl"
            >
              <Plus className="w-4 h-4" />
              <span>Add New Lead</span>
            </Button>
          </div>
        </div>

        {/* Filter & Search Bar */}
        <div className="p-4 rounded-2xl bg-white border border-stone-200 shadow-sm flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="relative w-full md:w-80">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-stone-400" />
            <Input
              type="text"
              placeholder="Search leads, café names, contacts..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-9 text-xs"
            />
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto w-full md:w-auto pb-1 md:pb-0">
            {['ALL', LeadStatus.NEW, LeadStatus.CONTACTED, LeadStatus.QUALIFIED, LeadStatus.CONVERTED].map((st) => (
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

        {/* Leads Table */}
        <div className="bg-white rounded-2xl border border-stone-200 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-stone-50 text-stone-500 border-b border-stone-200 font-semibold uppercase tracking-wider">
                <tr>
                  <th className="px-5 py-3.5">Lead Title & Source</th>
                  <th className="px-5 py-3.5">Company & Contact</th>
                  <th className="px-5 py-3.5">Score</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5">Created</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {filteredLeads.map((lead) => (
                  <tr key={lead.id} className="hover:bg-stone-50/70 transition">
                    <td className="px-5 py-4">
                      <div className="font-bold text-stone-900 text-sm">{lead.title}</div>
                      <div className="flex items-center gap-2 mt-1">
                        <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-stone-100 text-stone-600 border border-stone-200">
                          {lead.source}
                        </span>
                        {lead.convertedDeal && (
                          <span className="text-[10px] text-emerald-700 font-semibold flex items-center gap-1">
                            <CheckCircle2 className="w-3 h-3" /> Converted to Deal
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="px-5 py-4">
                      <div className="font-medium text-stone-900 flex items-center gap-1.5">
                        <Building2 className="w-3.5 h-3.5 text-stone-400" />
                        <span>{lead.company?.name || 'Unassigned Roaster'}</span>
                      </div>
                      {lead.contact && (
                        <div className="text-[11px] text-stone-500 flex items-center gap-1.5 mt-0.5">
                          <UserCheck className="w-3.5 h-3.5 text-stone-400" />
                          <span>{lead.contact.firstName} {lead.contact.lastName} ({lead.contact.email})</span>
                        </div>
                      )}
                    </td>

                    <td className="px-5 py-4">
                      {getScoreBadge(lead.score)}
                    </td>

                    <td className="px-5 py-4">
                      <span className={`px-2.5 py-1 rounded-full text-[11px] font-medium border ${getStatusBadge(lead.status)}`}>
                        {lead.status}
                      </span>
                    </td>

                    <td className="px-5 py-4 text-stone-500 font-mono text-[11px]">
                      {new Date(lead.createdAt).toLocaleDateString()}
                    </td>

                    <td className="px-5 py-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        {lead.status !== LeadStatus.CONVERTED ? (
                          <button
                            data-testid="convert-lead-btn"
                            onClick={() => openConvertModal(lead)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 transition"
                          >
                            <span>Convert</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        ) : (
                          <Link
                            href="/deals"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100 transition"
                          >
                            <span>View Deal</span>
                            <ExternalLink className="w-3 h-3" />
                          </Link>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Create Lead Modal */}
        {createModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-stone-200">
              <div className="flex items-center justify-between pb-3 border-b border-stone-200">
                <h3 className="font-bold text-lg text-stone-900">Add New Coffee Wholesale Lead</h3>
                <button onClick={() => setCreateModalOpen(false)} className="text-stone-400 hover:text-stone-600">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-4 py-4">
                <div>
                  <label className="block text-xs font-semibold text-stone-700 uppercase mb-1">
                    Lead Title
                  </label>
                  <Input
                    placeholder="e.g. Blue Bottle Q3 Microlot Inquiry"
                    value={newLeadForm.title}
                    onChange={(e) => setNewLeadForm({ ...newLeadForm, title: e.target.value })}
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-700 uppercase mb-1">
                    Source Channel
                  </label>
                  <select
                    value={newLeadForm.source}
                    onChange={(e) => setNewLeadForm({ ...newLeadForm, source: e.target.value as any })}
                    className="w-full h-10 rounded-lg border border-stone-300 px-3 text-xs focus:ring-2 focus:ring-amber-700"
                  >
                    <option value={LeadSource.TRADE_SHOW}>Trade Show (SCA / Expo)</option>
                    <option value={LeadSource.REFERRAL}>Referral (Roaster Network)</option>
                    <option value={LeadSource.WEBSITE}>Website Inbound Form</option>
                    <option value={LeadSource.COLD_CALL}>Cold Call / Outbound</option>
                    <option value={LeadSource.SOCIAL}>Social / Instagram</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-700 uppercase mb-1">
                    Initial Lead Score: {newLeadForm.score} / 100
                  </label>
                  <input
                    type="range"
                    min="10"
                    max="95"
                    value={newLeadForm.score}
                    onChange={(e) => setNewLeadForm({ ...newLeadForm, score: Number(e.target.value) })}
                    className="w-full accent-amber-700"
                  />
                  <div className="flex justify-between text-[10px] text-stone-400">
                    <span>Cold (&lt;40)</span>
                    <span>Warm (40-69)</span>
                    <span>Hot (&ge;70)</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-stone-200">
                <Button variant="ghost" onClick={() => setCreateModalOpen(false)}>
                  Cancel
                </Button>
                <Button
                  onClick={() => createLeadMutation.mutate(newLeadForm)}
                  disabled={!newLeadForm.title || createLeadMutation.isPending}
                >
                  {createLeadMutation.isPending ? 'Saving...' : 'Create Lead'}
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* Convert Lead Modal */}
        {convertModalLead && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
            <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-stone-200">
              <div className="flex items-center justify-between pb-3 border-b border-stone-200">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-amber-100 text-amber-800 flex items-center justify-center">
                    <Sparkles className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="font-bold text-base text-stone-900">Convert Lead to Opportunity</h3>
                    <p className="text-xs text-stone-500">Atomic conversion into Company, Contact, and Deal</p>
                  </div>
                </div>
                <button onClick={() => setConvertModalLead(null)} className="text-stone-400 hover:text-stone-600">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-4 py-4">
                <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 text-xs text-amber-900 space-y-1">
                  <p className="font-bold">Converting: {convertModalLead.title}</p>
                  <p className="text-[11px] text-amber-800">
                    This creates or links the wholesale Company, primary Contact, and places a new Deal in Stage 1 of the Kanban Pipeline.
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 uppercase mb-1">
                      Deal Name
                    </label>
                    <Input
                      value={convertForm.dealTitle}
                      onChange={(e) => setConvertForm({ ...convertForm, dealTitle: e.target.value })}
                      placeholder="Wholesale Supply Deal"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-stone-700 uppercase mb-1">
                      Deal Value ($)
                    </label>
                    <Input
                      type="number"
                      value={convertForm.dealValue}
                      onChange={(e) => setConvertForm({ ...convertForm, dealValue: Number(e.target.value) })}
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-700 uppercase mb-1">
                    Company Name
                  </label>
                  <Input
                    value={convertForm.companyName}
                    onChange={(e) => setConvertForm({ ...convertForm, companyName: e.target.value })}
                    placeholder="e.g. artisan roasters"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 uppercase mb-1">
                      Contact First Name
                    </label>
                    <Input
                      value={convertForm.contactFirstName}
                      onChange={(e) => setConvertForm({ ...convertForm, contactFirstName: e.target.value })}
                      placeholder="First Name"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 uppercase mb-1">
                      Contact Last Name
                    </label>
                    <Input
                      value={convertForm.contactLastName}
                      onChange={(e) => setConvertForm({ ...convertForm, contactLastName: e.target.value })}
                      placeholder="Last Name"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-700 uppercase mb-1">
                    Contact Email
                  </label>
                  <Input
                    type="email"
                    value={convertForm.contactEmail}
                    onChange={(e) => setConvertForm({ ...convertForm, contactEmail: e.target.value })}
                    placeholder="buyer@roastery.com"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-stone-200">
                <Button variant="ghost" onClick={() => setConvertModalLead(null)}>
                  Cancel
                </Button>
                <Button
                  onClick={() =>
                    convertLeadMutation.mutate({
                      leadId: convertModalLead.id,
                      data: convertForm,
                    })
                  }
                  disabled={!convertForm.dealTitle || convertLeadMutation.isPending}
                >
                  {convertLeadMutation.isPending ? 'Converting...' : 'Execute Conversion'}
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
    </AppLayout>
  );
}
