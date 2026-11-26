'use client';

import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  FileText,
  Search,
  Plus,
  ArrowRight,
  Building2,
  Calendar,
  DollarSign,
  Receipt,
  X,
  Trash2,
  Loader2,
  ExternalLink,
} from 'lucide-react';
import { AppLayout } from '@/components/layout/app-layout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { apiClient } from '@/lib/api-client';
import { QuoteStatus } from '@brewcrate/shared';
import Link from 'next/link';

interface QuoteItem {
  id?: string;
  description: string;
  quantity: number | string;
  unitPrice: number | string;
  total?: number | string;
  productId?: string;
}

interface Quote {
  id: string;
  quoteNumber: string;
  status: string;
  totalAmount: number | string;
  validUntil: string;
  createdAt: string;
  company?: { id: string; name: string };
  deal?: { id: string; title: string };
  items?: QuoteItem[];
}

export default function QuotesPage() {
  const queryClient = useQueryClient();
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [viewQuote, setViewQuote] = useState<Quote | null>(null);

  const [form, setForm] = useState({
    companyId: '',
    validUntilDays: 30,
    items: [
      { productId: '', description: '', quantity: 1, unitPrice: 15 },
    ],
  });

  // Query Quotes
  const { data: quotesData, isLoading } = useQuery<{ data: Quote[] }>({
    queryKey: ['quotes-list', searchTerm, statusFilter],
    queryFn: async () => {
      const res = await apiClient.get('/quotes?limit=50');
      return res.data;
    },
  });

  // Query Companies for quote recipient selection
  const { data: companiesData } = useQuery({
    queryKey: ['companies-dropdown'],
    queryFn: async () => {
      try {
        const res = await apiClient.get('/companies?limit=50');
        return res.data?.data || [];
      } catch {
        return [];
      }
    },
    enabled: addModalOpen,
  });

  // Query Products for line items
  const { data: productsData } = useQuery({
    queryKey: ['products-dropdown'],
    queryFn: async () => {
      try {
        const res = await apiClient.get('/products?limit=50');
        return res.data?.data || [];
      } catch {
        return [];
      }
    },
    enabled: addModalOpen,
  });

  const quotes: Quote[] = quotesData?.data || [];

  const filteredQuotes = quotes.filter((q) => {
    const matchesSearch =
      q.quoteNumber?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      q.company?.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      q.deal?.title?.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesStatus = statusFilter === 'ALL' || q.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const calculateFormTotal = () => {
    return form.items.reduce((acc, item) => acc + Number(item.quantity || 0) * Number(item.unitPrice || 0), 0);
  };

  const handleAddItem = () => {
    const defaultProduct = productsData?.[0];
    setForm({
      ...form,
      items: [
        ...form.items,
        {
          productId: defaultProduct?.id || '',
          description: defaultProduct?.name || 'Coffee lot',
          quantity: 1,
          unitPrice: Number(defaultProduct?.unitPrice || 15),
        },
      ],
    });
  };

  const handleRemoveItem = (index: number) => {
    setForm({
      ...form,
      items: form.items.filter((_, i) => i !== index),
    });
  };

  const handleItemChange = (index: number, field: string, value: any) => {
    const updated = [...form.items];
    (updated[index] as any)[field] = value;
    if (field === 'productId') {
      const prod = productsData?.find((p: any) => p.id === value);
      if (prod) {
        updated[index].description = prod.name;
        updated[index].unitPrice = Number(prod.unitPrice || 15);
      }
    }
    setForm({ ...form, items: updated });
  };

  const createQuoteMutation = useMutation({
    mutationFn: async () => {
      const validUntil = new Date(Date.now() + form.validUntilDays * 86400000).toISOString();
      const companyId = form.companyId || (companiesData && companiesData[0]?.id);
      const defaultProductId = productsData && productsData[0]?.id;

      return apiClient.post('/quotes', {
        companyId,
        validUntil,
        items: form.items.map((i) => ({
          productId: i.productId || defaultProductId,
          description: i.description || 'Specialty Coffee Lot',
          quantity: Number(i.quantity),
          unitPrice: Number(i.unitPrice),
          discount: 0,
          taxRate: 0,
        })),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['quotes-list'] });
      setAddModalOpen(false);
      setForm({
        companyId: '',
        validUntilDays: 30,
        items: [{ productId: '', description: '', quantity: 1, unitPrice: 15 }],
      });
    },
    onError: (err: any) => {
      alert(`Failed to create quote: ${err.response?.data?.message || err.message}`);
    },
  });

  const convertToInvoiceMutation = useMutation({
    mutationFn: async (quoteId: string) => {
      return apiClient.post(`/quotes/${quoteId}/convert`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['quotes-list'] });
      alert('Quote successfully converted to a new Invoice draft!');
    },
    onError: (err: any) => {
      alert(`Conversion failed: ${err.response?.data?.message || err.message}`);
    },
  });

  const getStatusBadge = (status: string) => {
    switch (status) {
      case QuoteStatus.ACCEPTED:
        return 'bg-emerald-50 text-emerald-700 border-emerald-200';
      case QuoteStatus.SENT:
        return 'bg-blue-50 text-blue-700 border-blue-200';
      case QuoteStatus.DRAFT:
        return 'bg-stone-100 text-stone-700 border-stone-200';
      case QuoteStatus.REJECTED:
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
              <h1 className="text-2xl font-extrabold text-stone-900">Wholesale Quotes</h1>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-800 border border-amber-200 font-mono">
                QTE-2026-XXXX
              </span>
            </div>
            <p className="text-xs text-stone-500 mt-1">
              Consecutive gapless sequence quotation builder with volume pricing and line-item snapshots.
            </p>
          </div>

          <Button
            onClick={() => setAddModalOpen(true)}
            className="flex items-center gap-1.5 bg-amber-800 hover:bg-amber-900 text-white text-xs px-3.5 py-2 rounded-xl"
          >
            <Plus className="w-4 h-4" />
            <span>Create Quote</span>
          </Button>
        </div>

        {/* Filter and Search Bar */}
        <div className="p-4 rounded-2xl bg-white border border-stone-200 shadow-sm flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="relative w-full md:w-80">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-stone-400" />
            <Input
              type="text"
              placeholder="Search Quote # or Roastery..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-9 text-xs"
            />
          </div>

          <div className="flex items-center gap-1.5">
            {['ALL', QuoteStatus.DRAFT, QuoteStatus.SENT, QuoteStatus.ACCEPTED, QuoteStatus.REJECTED].map((st) => (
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

        {/* Quotes Table */}
        <div className="bg-white rounded-2xl border border-stone-200 shadow-sm overflow-hidden">
          {isLoading ? (
            <div className="p-12 text-center text-stone-400 flex items-center justify-center gap-2">
              <Loader2 className="w-5 h-5 animate-spin" />
              <span>Loading wholesale quotes...</span>
            </div>
          ) : filteredQuotes.length === 0 ? (
            <div className="p-12 text-center">
              <Receipt className="w-10 h-10 text-stone-300 mx-auto mb-2" />
              <h3 className="text-sm font-bold text-stone-800">No quotes found</h3>
              <p className="text-xs text-stone-500 mt-1">Generate a gapless wholesale quote for a café or roastery.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-stone-50 text-stone-500 border-b border-stone-200 font-semibold uppercase tracking-wider">
                  <tr>
                    <th className="px-5 py-3.5">Quote #</th>
                    <th className="px-5 py-3.5">Account / Roastery</th>
                    <th className="px-5 py-3.5">Total Value</th>
                    <th className="px-5 py-3.5">Status</th>
                    <th className="px-5 py-3.5">Valid Until</th>
                    <th className="px-5 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {filteredQuotes.map((q) => (
                    <tr key={q.id} className="hover:bg-stone-50/70 transition">
                      <td className="px-5 py-4">
                        <span className="font-mono font-bold text-amber-800 text-sm">
                          {q.quoteNumber}
                        </span>
                        <span className="block text-[10px] text-stone-400">
                          {new Date(q.createdAt).toLocaleDateString()}
                        </span>
                      </td>

                      <td className="px-5 py-4">
                        <div className="font-bold text-stone-900">{q.company?.name || 'Direct Wholesale'}</div>
                        {q.deal?.title && (
                          <div className="text-[11px] text-stone-500">{q.deal.title}</div>
                        )}
                      </td>

                      <td className="px-5 py-4 font-mono font-bold text-stone-900 text-sm">
                        ${Number(q.totalAmount).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </td>

                      <td className="px-5 py-4">
                        <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold border ${getStatusBadge(q.status)}`}>
                          {q.status}
                        </span>
                      </td>

                      <td className="px-5 py-4 text-stone-600 font-mono">
                        {new Date(q.validUntil).toLocaleDateString()}
                      </td>

                      <td className="px-5 py-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            onClick={() => setViewQuote(q)}
                            className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-stone-100 hover:bg-stone-200 text-stone-800 transition"
                          >
                            View Items
                          </button>
                          {q.status !== QuoteStatus.REJECTED && (
                            <button
                              onClick={() => convertToInvoiceMutation.mutate(q.id)}
                              disabled={convertToInvoiceMutation.isPending}
                              className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-amber-800 hover:bg-amber-900 text-white transition flex items-center gap-1"
                            >
                              <span>Convert to Invoice</span>
                              <ArrowRight className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Create Quote Modal */}
        {addModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
            <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl border border-stone-200 max-h-[90vh] flex flex-col">
              <div className="flex items-center justify-between pb-3 border-b border-stone-200 shrink-0">
                <div>
                  <h3 className="font-bold text-lg text-stone-900">Create Wholesale Quote</h3>
                  <p className="text-xs text-stone-500">Atomic gapless sequence generation with line item pricing</p>
                </div>
                <button onClick={() => setAddModalOpen(false)} className="text-stone-400 hover:text-stone-600">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-4 py-4 overflow-y-auto flex-1">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 uppercase mb-1">
                      Customer / Roastery *
                    </label>
                    <select
                      value={form.companyId}
                      onChange={(e) => setForm({ ...form, companyId: e.target.value })}
                      className="w-full h-10 rounded-lg border border-stone-300 px-3 text-xs focus:ring-2 focus:ring-amber-700"
                    >
                      <option value="">Select Account</option>
                      {companiesData?.map((c: any) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-stone-700 uppercase mb-1">
                      Validity Period (Days)
                    </label>
                    <Input
                      type="number"
                      value={form.validUntilDays}
                      onChange={(e) => setForm({ ...form, validUntilDays: Number(e.target.value) })}
                    />
                  </div>
                </div>

                <div className="space-y-2 pt-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-stone-800 uppercase tracking-wider">Line Items</span>
                    <button
                      type="button"
                      onClick={handleAddItem}
                      className="text-xs font-semibold text-amber-800 hover:text-amber-900 flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add Row
                    </button>
                  </div>

                  <div className="space-y-2">
                    {form.items.map((item, index) => (
                      <div key={index} className="flex items-center gap-2 p-2 rounded-xl bg-stone-50 border border-stone-200">
                        <div className="w-44">
                          <select
                            value={item.productId}
                            onChange={(e) => handleItemChange(index, 'productId', e.target.value)}
                            className="w-full h-8 rounded border border-stone-300 text-[11px] px-2"
                          >
                            <option value="">Select SKU</option>
                            {productsData?.map((p: any) => (
                              <option key={p.id} value={p.id}>
                                {p.name}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="flex-1">
                          <Input
                            placeholder="Description"
                            value={item.description}
                            onChange={(e) => handleItemChange(index, 'description', e.target.value)}
                            className="h-8 text-[11px]"
                          />
                        </div>
                        <div className="w-20">
                          <Input
                            type="number"
                            placeholder="Qty"
                            value={item.quantity}
                            onChange={(e) => handleItemChange(index, 'quantity', Number(e.target.value))}
                            className="h-8 text-[11px]"
                          />
                        </div>
                        <div className="w-24">
                          <Input
                            type="number"
                            step="0.01"
                            placeholder="Price"
                            value={item.unitPrice}
                            onChange={(e) => handleItemChange(index, 'unitPrice', Number(e.target.value))}
                            className="h-8 text-[11px]"
                          />
                        </div>
                        {form.items.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveItem(index)}
                            className="text-stone-400 hover:text-rose-600 p-1"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>

                  <div className="pt-2 text-right">
                    <span className="text-xs text-stone-500">Calculated Quote Total: </span>
                    <span className="text-base font-bold text-stone-900 font-mono">
                      ${calculateFormTotal().toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-stone-200 shrink-0">
                <Button variant="ghost" onClick={() => setAddModalOpen(false)}>
                  Cancel
                </Button>
                <Button
                  onClick={() => createQuoteMutation.mutate()}
                  disabled={createQuoteMutation.isPending}
                >
                  {createQuoteMutation.isPending ? 'Generating...' : 'Save & Issue Quote'}
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* View Quote Details Modal */}
        {viewQuote && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
            <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-stone-200">
              <div className="flex items-center justify-between pb-3 border-b border-stone-200">
                <div>
                  <h3 className="font-bold text-lg text-stone-900">{viewQuote.quoteNumber}</h3>
                  <p className="text-xs text-stone-500">{viewQuote.company?.name || 'Direct Wholesale'}</p>
                </div>
                <button onClick={() => setViewQuote(null)} className="text-stone-400 hover:text-stone-600">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-4 py-4">
                <div className="p-3 bg-stone-50 rounded-xl text-xs space-y-1">
                  <div className="flex justify-between">
                    <span className="text-stone-500">Status:</span>
                    <span className="font-bold text-stone-900">{viewQuote.status}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-stone-500">Valid Until:</span>
                    <span className="font-mono text-stone-700">{new Date(viewQuote.validUntil).toLocaleDateString()}</span>
                  </div>
                </div>

                <div>
                  <h4 className="text-xs font-bold text-stone-800 uppercase mb-2">Quote Line Items</h4>
                  <div className="divide-y divide-stone-100 border rounded-xl overflow-hidden text-xs">
                    {(viewQuote.items || []).map((item, idx) => (
                      <div key={idx} className="p-3 flex items-center justify-between">
                        <div>
                          <div className="font-medium text-stone-900">{item.description}</div>
                          <div className="text-[10px] text-stone-400 font-mono">
                            {item.quantity} x ${Number(item.unitPrice).toFixed(2)}
                          </div>
                        </div>
                        <div className="font-bold text-stone-900 font-mono">
                          ${(Number(item.quantity) * Number(item.unitPrice)).toFixed(2)}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="text-right pt-2 border-t border-stone-100">
                  <span className="text-xs text-stone-500">Total: </span>
                  <span className="text-lg font-bold text-stone-900 font-mono">
                    ${Number(viewQuote.totalAmount).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-stone-200">
                <Button variant="ghost" onClick={() => setViewQuote(null)}>
                  Close
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
    </AppLayout>
  );
}
