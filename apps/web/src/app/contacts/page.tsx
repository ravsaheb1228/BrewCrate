'use client';

import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  UserCheck,
  Search,
  Plus,
  Mail,
  Phone,
  Building2,
  X,
  Star,
  ExternalLink,
} from 'lucide-react';
import { AppLayout } from '@/components/layout/app-layout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { apiClient } from '@/lib/api-client';

interface Contact {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone?: string;
  jobTitle?: string;
  isPrimary: boolean;
  companyId?: string;
  company?: { id: string; name: string };
}

export default function ContactsPage() {
  const queryClient = useQueryClient();
  const [searchTerm, setSearchTerm] = useState('');
  const [addModalOpen, setAddModalOpen] = useState(false);

  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    jobTitle: '',
    isPrimary: false,
    companyName: '',
  });

  const { data: contactsResponse, isLoading } = useQuery({
    queryKey: ['contacts-list', searchTerm],
    queryFn: async () => {
      const params = searchTerm ? `?search=${encodeURIComponent(searchTerm)}` : '';
      const res = await apiClient.get(`/contacts${params}`);
      return (res.data?.data || []) as Contact[];
    },
  });

  const contacts: Contact[] = contactsResponse || [];

  const filteredContacts = contacts.filter((c) => {
    return (
      c.firstName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      c.lastName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      c.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (c.company && c.company.name.toLowerCase().includes(searchTerm.toLowerCase()))
    );
  });

  const createContactMutation = useMutation({
    mutationFn: async (payload: any) => {
      return apiClient.post('/contacts', {
        ...payload,
        companyId: '00000000-0000-0000-0000-000000000001',
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['contacts-list'] });
      setAddModalOpen(false);
      setForm({
        firstName: '',
        lastName: '',
        email: '',
        phone: '',
        jobTitle: '',
        isPrimary: false,
        companyName: '',
      });
    },
    onError: (err: any) => {
      alert(`Failed to add contact: ${err.response?.data?.message || err.message}`);
    },
  });

  return (
    <AppLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-extrabold text-stone-900">Key Contacts & Q-Graders</h1>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-stone-200 text-stone-800">
                {filteredContacts.length} People
              </span>
            </div>
            <p className="text-xs text-stone-500 mt-1">
              Direct contacts for wholesale buyers, roasters, baristas, and purchasing directors.
            </p>
          </div>

          <Button
            onClick={() => setAddModalOpen(true)}
            className="flex items-center gap-1.5 bg-amber-800 hover:bg-amber-900 text-white text-xs px-3.5 py-2 rounded-xl"
          >
            <Plus className="w-4 h-4" />
            <span>Add Contact</span>
          </Button>
        </div>

        {/* Search */}
        <div className="p-4 rounded-2xl bg-white border border-stone-200 shadow-sm flex items-center justify-between">
          <div className="relative w-full md:w-96">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-stone-400" />
            <Input
              type="text"
              placeholder="Search by name, email, or roastery..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-9 text-xs"
            />
          </div>
        </div>

        {/* Contacts Table */}
        <div className="bg-white rounded-2xl border border-stone-200 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-stone-50 text-stone-500 border-b border-stone-200 font-semibold uppercase tracking-wider">
                <tr>
                  <th className="px-5 py-3.5">Contact Name</th>
                  <th className="px-5 py-3.5">Account / Roastery</th>
                  <th className="px-5 py-3.5">Job Title</th>
                  <th className="px-5 py-3.5">Email & Phone</th>
                  <th className="px-5 py-3.5 text-right">Quick Connect</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {filteredContacts.map((contact) => (
                  <tr key={contact.id} className="hover:bg-stone-50/70 transition">
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-full bg-stone-100 text-stone-700 flex items-center justify-center font-bold text-xs shrink-0">
                          {contact.firstName.charAt(0)}{contact.lastName.charAt(0)}
                        </div>
                        <div>
                          <div className="font-bold text-stone-900 text-sm flex items-center gap-1.5">
                            <span>{contact.firstName} {contact.lastName}</span>
                            {contact.isPrimary && (
                              <span title="Primary Contact" className="text-amber-500">
                                <Star className="w-3.5 h-3.5 fill-amber-500" />
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </td>

                    <td className="px-5 py-4">
                      <div className="flex items-center gap-1.5 font-medium text-stone-900">
                        <Building2 className="w-3.5 h-3.5 text-stone-400" />
                        <span>{contact.company?.name || 'Independent Client'}</span>
                      </div>
                    </td>

                    <td className="px-5 py-4 text-stone-600">
                      {contact.jobTitle || 'Buyer'}
                    </td>

                    <td className="px-5 py-4">
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-1.5 text-stone-700">
                          <Mail className="w-3 h-3 text-stone-400" />
                          <a href={`mailto:${contact.email}`} className="hover:underline">
                            {contact.email}
                          </a>
                        </div>
                        {contact.phone && (
                          <div className="flex items-center gap-1.5 text-stone-500 text-[11px]">
                            <Phone className="w-3 h-3 text-stone-400" />
                            <span>{contact.phone}</span>
                          </div>
                        )}
                      </div>
                    </td>

                    <td className="px-5 py-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <a
                          href={`mailto:${contact.email}`}
                          className="px-2.5 py-1.5 rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-700 font-medium transition"
                        >
                          Email
                        </a>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Add Contact Modal */}
        {addModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-stone-200">
              <div className="flex items-center justify-between pb-3 border-b border-stone-200">
                <h3 className="font-bold text-lg text-stone-900">Add Key Contact</h3>
                <button onClick={() => setAddModalOpen(false)} className="text-stone-400 hover:text-stone-600">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-4 py-4">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 uppercase mb-1">
                      First Name
                    </label>
                    <Input
                      placeholder="e.g. David"
                      value={form.firstName}
                      onChange={(e) => setForm({ ...form, firstName: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 uppercase mb-1">
                      Last Name
                    </label>
                    <Input
                      placeholder="e.g. Brooks"
                      value={form.lastName}
                      onChange={(e) => setForm({ ...form, lastName: e.target.value })}
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-700 uppercase mb-1">
                    Email Address
                  </label>
                  <Input
                    type="email"
                    placeholder="david@roastery.coffee"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 uppercase mb-1">
                      Phone Number
                    </label>
                    <Input
                      placeholder="+1 (555) 000-0000"
                      value={form.phone}
                      onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 uppercase mb-1">
                      Job Title
                    </label>
                    <Input
                      placeholder="Head Roaster"
                      value={form.jobTitle}
                      onChange={(e) => setForm({ ...form, jobTitle: e.target.value })}
                    />
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-2">
                  <input
                    type="checkbox"
                    id="isPrimary"
                    checked={form.isPrimary}
                    onChange={(e) => setForm({ ...form, isPrimary: e.target.checked })}
                    className="h-4 w-4 rounded border-stone-300 text-amber-700 focus:ring-amber-500"
                  />
                  <label htmlFor="isPrimary" className="text-xs text-stone-700 font-medium cursor-pointer">
                    Mark as primary company contact
                  </label>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-stone-200">
                <Button variant="ghost" onClick={() => setAddModalOpen(false)}>
                  Cancel
                </Button>
                <Button
                  onClick={() => createContactMutation.mutate(form)}
                  disabled={!form.firstName || !form.lastName || !form.email || createContactMutation.isPending}
                >
                  {createContactMutation.isPending ? 'Saving...' : 'Add Contact'}
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
    </AppLayout>
  );
}
