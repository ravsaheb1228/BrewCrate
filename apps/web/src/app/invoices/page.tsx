'use client';

import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Receipt,
  Search,
  Plus,
  CreditCard,
  Building2,
  Calendar,
  DollarSign,
  CheckCircle2,
  AlertCircle,
  X,
  Printer,
  Trash2,
  Loader2,
  Send,
  Mail,
  Ban,
  FileDown,
} from 'lucide-react';
import { AppLayout } from '@/components/layout/app-layout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { apiClient } from '@/lib/api-client';
import { InvoiceStatus, PaymentMethod } from '@brewcrate/shared';

interface InvoiceItem {
  id?: string;
  description: string;
  quantity: number | string;
  unitPrice: number | string;
  total?: number | string;
  productId?: string;
}

interface Payment {
  id: string;
  amount: number | string;
  method: string;
  reference?: string;
  paidAt: string;
}

interface Invoice {
  id: string;
  invoiceNumber?: string;
  status: string;
  totalAmount: number | string;
  paidAmount: number | string;
  dueDate: string;
  createdAt: string;
  company?: { id: string; name: string };
  deal?: { id: string; title: string };
  items?: InvoiceItem[];
  payments?: Payment[];
}

export default function InvoicesPage() {
  const queryClient = useQueryClient();
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [paymentModalInvoice, setPaymentModalInvoice] = useState<Invoice | null>(null);
  const [viewInvoice, setViewInvoice] = useState<Invoice | null>(null);

  const [paymentForm, setPaymentForm] = useState({
    amount: 1000,
    method: PaymentMethod.BANK_TRANSFER,
    reference: 'WIRE-TXN',
  });

  const [newInvoiceForm, setNewInvoiceForm] = useState({
    companyId: '',
    dueDate: new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0],
    items: [{ productId: '', description: '', quantity: 5, unitPrice: 20 }],
  });

  // Query Invoices
  const { data: invoicesData, isLoading } = useQuery<{ data: Invoice[] }>({
    queryKey: ['invoices-list', searchTerm, statusFilter],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (statusFilter !== 'ALL') params.append('status', statusFilter);
      params.append('limit', '50');
      const res = await apiClient.get(`/invoices?${params.toString()}`);
      return res.data;
    },
  });

  // Query Companies for dropdown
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
    enabled: createModalOpen,
  });

  // Query Products for dropdown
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
    enabled: createModalOpen,
  });

  const invoices: Invoice[] = invoicesData?.data || [];

  const filteredInvoices = invoices.filter((inv) => {
    const matchesSearch =
      inv.invoiceNumber?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      inv.company?.name?.toLowerCase().includes(searchTerm.toLowerCase());
    return matchesSearch;
  });

  const calculateFormTotal = () => {
    return newInvoiceForm.items.reduce((acc, item) => acc + Number(item.quantity || 0) * Number(item.unitPrice || 0), 0);
  };

  const handleAddItem = () => {
    const defaultProd = productsData?.[0];
    setNewInvoiceForm({
      ...newInvoiceForm,
      items: [
        ...newInvoiceForm.items,
        {
          productId: defaultProd?.id || '',
          description: defaultProd?.name || 'Item',
          quantity: 1,
          unitPrice: Number(defaultProd?.unitPrice || 20),
        },
      ],
    });
  };

  const handleRemoveItem = (index: number) => {
    setNewInvoiceForm({
      ...newInvoiceForm,
      items: newInvoiceForm.items.filter((_, i) => i !== index),
    });
  };

  const handleItemChange = (index: number, field: string, value: any) => {
    const updated = [...newInvoiceForm.items];
    (updated[index] as any)[field] = value;
    if (field === 'productId') {
      const prod = productsData?.find((p: any) => p.id === value);
      if (prod) {
        updated[index].description = prod.name;
        updated[index].unitPrice = Number(prod.unitPrice || 20);
      }
    }
    setNewInvoiceForm({ ...newInvoiceForm, items: updated });
  };

  const createInvoiceMutation = useMutation({
    mutationFn: async () => {
      const companyId = newInvoiceForm.companyId || (companiesData && companiesData[0]?.id);
      const defaultProductId = productsData && productsData[0]?.id;

      return apiClient.post('/invoices', {
        companyId,
        dueDate: new Date(newInvoiceForm.dueDate).toISOString(),
        currency: 'USD',
        items: newInvoiceForm.items.map((i) => ({
          productId: i.productId || defaultProductId,
          description: i.description || 'Specialty Coffee Order',
          quantity: Number(i.quantity),
          unitPrice: Number(i.unitPrice),
          discount: 0,
          taxRate: 0,
        })),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['invoices-list'] });
      setCreateModalOpen(false);
      setNewInvoiceForm({
        companyId: '',
        dueDate: new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0],
        items: [{ productId: '', description: '', quantity: 5, unitPrice: 20 }],
      });
    },
    onError: (err: any) => {
      alert(`Invoice creation failed: ${err.response?.data?.message || err.message}`);
    },
  });

  const issueInvoiceMutation = useMutation({
    mutationFn: async (invoiceId: string) => {
      return apiClient.post(`/invoices/${invoiceId}/issue`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['invoices-list'] });
      queryClient.invalidateQueries({ queryKey: ['products-list'] });
      alert('Invoice issued with gapless INV- sequence number and stock deducted!');
    },
    onError: (err: any) => {
      alert(`Issue failed: ${err.response?.data?.message || err.message}`);
    },
  });

  const recordPaymentMutation = useMutation({
    mutationFn: async () => {
      if (!paymentModalInvoice) return;
      return apiClient.post('/invoices/payments', {
        invoiceId: paymentModalInvoice.id,
        amount: Number(paymentForm.amount),
        currency: 'USD',
        method: paymentForm.method,
        reference: paymentForm.reference,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['invoices-list'] });
      setPaymentModalInvoice(null);
      alert('Payment applied successfully to invoice ledger!');
    },
    onError: (err: any) => {
      alert(`Payment rejected: ${err.response?.data?.message || err.message}`);
    },
  });

  const voidInvoiceMutation = useMutation({
    mutationFn: async (id: string) => {
      return apiClient.post(`/invoices/${id}/void`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['invoices-list'] });
      queryClient.invalidateQueries({ queryKey: ['products-list'] });
      alert('Invoice voided successfully and inventory returned.');
    },
    onError: (err: any) => {
      alert(`Error voiding invoice: ${err.response?.data?.message || err.message}`);
    },
  });

  const sendInvoiceEmailMutation = useMutation({
    mutationFn: async (id: string) => {
      return apiClient.post(`/invoices/${id}/send`);
    },
    onSuccess: () => {
      alert('Invoice PDF email successfully dispatched to billing address.');
    },
    onError: (err: any) => {
      alert(`Failed sending email: ${err.response?.data?.message || err.message}`);
    },
  });

  const getStatusBadge = (status: string) => {
    switch (status) {
      case InvoiceStatus.PAID:
        return 'bg-emerald-50 text-emerald-700 border-emerald-200';
      case InvoiceStatus.PARTIALLY_PAID:
        return 'bg-blue-50 text-blue-700 border-blue-200';
      case InvoiceStatus.SENT:
        return 'bg-amber-50 text-amber-700 border-amber-200';
      case InvoiceStatus.OVERDUE:
        return 'bg-rose-50 text-rose-700 border-rose-200';
      default:
        return 'bg-stone-100 text-stone-700 border-stone-200';
    }
  };

  return (
    <AppLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-extrabold text-stone-900">Invoices & Accounts Receivable</h1>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-800 border border-amber-200 font-mono">
                Atomic Gapless Numbering
              </span>
            </div>
            <p className="text-xs text-stone-500 mt-1">
              Consecutive sequential numbering (INV-2026-XXXX) with row-locking upsert and stock ledger deductions.
            </p>
          </div>

          <Button
            onClick={() => setCreateModalOpen(true)}
            className="flex items-center gap-1.5 bg-amber-800 hover:bg-amber-900 text-white text-xs px-3.5 py-2 rounded-xl"
          >
            <Plus className="w-4 h-4" />
            <span>Create Invoice</span>
          </Button>
        </div>

        {/* Filter and Search Bar */}
        <div className="p-4 rounded-2xl bg-white border border-stone-200 shadow-sm flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="relative w-full md:w-80">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-stone-400" />
            <Input
              type="text"
              placeholder="Search Invoice # or Roastery..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-9 text-xs"
            />
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto w-full md:w-auto pb-1 md:pb-0">
            {['ALL', InvoiceStatus.DRAFT, InvoiceStatus.SENT, InvoiceStatus.PARTIALLY_PAID, InvoiceStatus.PAID, InvoiceStatus.OVERDUE].map((st) => (
              <button
                key={st}
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
                  statusFilter === st
                    ? 'bg-amber-800 text-white shadow-sm'
                    : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                }`}
              >
                {st.replace('_', ' ')}
              </button>
            ))}
          </div>
        </div>

        {/* Invoices Table */}
        <div className="bg-white rounded-2xl border border-stone-200 shadow-sm overflow-hidden">
          {isLoading ? (
            <div className="p-12 text-center text-stone-400 flex items-center justify-center gap-2">
              <Loader2 className="w-5 h-5 animate-spin" />
              <span>Loading invoices ledger...</span>
            </div>
          ) : filteredInvoices.length === 0 ? (
            <div className="p-12 text-center">
              <Receipt className="w-10 h-10 text-stone-300 mx-auto mb-2" />
              <h3 className="text-sm font-bold text-stone-800">No invoices found</h3>
              <p className="text-xs text-stone-500 mt-1">Create a draft invoice or issue an existing quote.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-stone-50 text-stone-500 border-b border-stone-200 font-semibold uppercase tracking-wider">
                  <tr>
                    <th className="px-5 py-3.5">Invoice #</th>
                    <th className="px-5 py-3.5">Customer / Roastery</th>
                    <th className="px-5 py-3.5">Total Amount</th>
                    <th className="px-5 py-3.5">Amount Paid</th>
                    <th className="px-5 py-3.5">Status</th>
                    <th className="px-5 py-3.5">Due Date</th>
                    <th className="px-5 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {filteredInvoices.map((inv) => {
                    const total = Number(inv.totalAmount);
                    const paid = Number(inv.paidAmount);
                    const remaining = Math.max(0, total - paid);

                    return (
                      <tr key={inv.id} className="hover:bg-stone-50/70 transition">
                        <td className="px-5 py-4">
                          <span className="font-mono font-bold text-amber-800 text-sm">
                            {inv.invoiceNumber || 'DRAFT (Unassigned)'}
                          </span>
                          <span className="block text-[10px] text-stone-400">
                            {new Date(inv.createdAt).toLocaleDateString()}
                          </span>
                        </td>

                        <td className="px-5 py-4">
                          <div className="font-bold text-stone-900">{inv.company?.name || 'Direct Wholesale'}</div>
                          {inv.deal?.title && (
                            <div className="text-[11px] text-stone-500">{inv.deal.title}</div>
                          )}
                        </td>

                        <td className="px-5 py-4 font-mono font-bold text-stone-900 text-sm">
                          ${total.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        </td>

                        <td className="px-5 py-4 font-mono text-stone-700">
                          ${paid.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          {remaining > 0 && inv.status !== InvoiceStatus.DRAFT && (
                            <span className="block text-[10px] text-rose-600 font-semibold">
                              Due: ${remaining.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                            </span>
                          )}
                        </td>

                        <td className="px-5 py-4">
                          <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold border ${getStatusBadge(inv.status)}`}>
                            {inv.status}
                          </span>
                        </td>

                        <td className="px-5 py-4 text-stone-600 font-mono">
                          {new Date(inv.dueDate).toLocaleDateString()}
                        </td>

                        <td className="px-5 py-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            {inv.status !== InvoiceStatus.DRAFT && (
                              <>
                                <a
                                  href={`/api/v1/invoices/${inv.id}/pdf`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  title="Download PDF"
                                  className="p-1.5 rounded-lg text-stone-600 hover:text-stone-900 hover:bg-stone-100 transition border border-stone-200"
                                >
                                  <FileDown className="w-3.5 h-3.5" />
                                </a>

                                <button
                                  onClick={() => sendInvoiceEmailMutation.mutate(inv.id)}
                                  disabled={sendInvoiceEmailMutation.isPending}
                                  title="Send PDF Email"
                                  className="p-1.5 rounded-lg text-stone-600 hover:text-stone-900 hover:bg-stone-100 transition border border-stone-200"
                                >
                                  <Mail className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}

                            {inv.status === InvoiceStatus.DRAFT ? (
                              <button
                                onClick={() => issueInvoiceMutation.mutate(inv.id)}
                                disabled={issueInvoiceMutation.isPending}
                                className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-amber-800 hover:bg-amber-900 text-white transition flex items-center gap-1"
                              >
                                <Send className="w-3 h-3" />
                                <span>Issue & Deduct</span>
                              </button>
                            ) : inv.status !== InvoiceStatus.PAID && inv.status !== InvoiceStatus.VOID ? (
                              <>
                                <button
                                  onClick={() => {
                                    setPaymentModalInvoice(inv);
                                    setPaymentForm({ ...paymentForm, amount: remaining });
                                  }}
                                  className="px-2 py-1.5 rounded-lg text-xs font-semibold bg-emerald-700 hover:bg-emerald-800 text-white transition flex items-center gap-1"
                                >
                                  <DollarSign className="w-3 h-3" />
                                  <span>Pay</span>
                                </button>

                                <button
                                  onClick={() => {
                                    if (confirm('Void invoice and return items to warehouse inventory?')) {
                                      voidInvoiceMutation.mutate(inv.id);
                                    }
                                  }}
                                  disabled={voidInvoiceMutation.isPending}
                                  title="Void Invoice"
                                  className="p-1.5 rounded-lg text-red-600 hover:text-red-700 hover:bg-red-50 transition border border-red-200"
                                >
                                  <Ban className="w-3.5 h-3.5" />
                                </button>
                              </>
                            ) : null}

                            <button
                              onClick={() => setViewInvoice(inv)}
                              className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-stone-100 hover:bg-stone-200 text-stone-800 transition"
                            >
                              Details
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Record Payment Modal */}
        {paymentModalInvoice && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-stone-200">
              <div className="flex items-center justify-between pb-3 border-b border-stone-200">
                <div>
                  <h3 className="font-bold text-lg text-stone-900">Record Client Payment</h3>
                  <p className="text-xs text-stone-500">{paymentModalInvoice.invoiceNumber}</p>
                </div>
                <button onClick={() => setPaymentModalInvoice(null)} className="text-stone-400 hover:text-stone-600">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-4 py-4">
                <div className="p-3 bg-stone-50 rounded-xl text-xs space-y-1">
                  <div className="flex justify-between">
                    <span className="text-stone-500">Invoice Total:</span>
                    <span className="font-bold font-mono">${Number(paymentModalInvoice.totalAmount).toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-stone-500">Already Paid:</span>
                    <span className="font-mono text-emerald-700">${Number(paymentModalInvoice.paidAmount).toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between border-t pt-1 font-bold">
                    <span>Remaining Balance:</span>
                    <span className="text-rose-600 font-mono">
                      ${Math.max(0, Number(paymentModalInvoice.totalAmount) - Number(paymentModalInvoice.paidAmount)).toFixed(2)}
                    </span>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-700 uppercase mb-1">
                    Payment Amount ($)
                  </label>
                  <Input
                    type="number"
                    step="0.01"
                    value={paymentForm.amount}
                    onChange={(e) => setPaymentForm({ ...paymentForm, amount: Number(e.target.value) })}
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-700 uppercase mb-1">
                    Payment Method
                  </label>
                  <select
                    value={paymentForm.method}
                    onChange={(e) => setPaymentForm({ ...paymentForm, method: e.target.value as any })}
                    className="w-full h-10 rounded-lg border border-stone-300 px-3 text-xs focus:ring-2 focus:ring-amber-700"
                  >
                    <option value={PaymentMethod.BANK_TRANSFER}>Bank Wire / ACH Transfer</option>
                    <option value={PaymentMethod.CARD}>Corporate Credit Card</option>
                    <option value={PaymentMethod.CASH}>Cash on Delivery</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-700 uppercase mb-1">
                    Reference / Transaction ID
                  </label>
                  <Input
                    placeholder="e.g. WIRE-89420 or Check #3102"
                    value={paymentForm.reference}
                    onChange={(e) => setPaymentForm({ ...paymentForm, reference: e.target.value })}
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-stone-200">
                <Button variant="ghost" onClick={() => setPaymentModalInvoice(null)}>
                  Cancel
                </Button>
                <Button
                  onClick={() => recordPaymentMutation.mutate()}
                  disabled={recordPaymentMutation.isPending || paymentForm.amount <= 0}
                  className="bg-emerald-700 hover:bg-emerald-800 text-white"
                >
                  {recordPaymentMutation.isPending ? 'Processing...' : 'Confirm Payment'}
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* Create Invoice Modal */}
        {createModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
            <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl border border-stone-200 max-h-[90vh] flex flex-col">
              <div className="flex items-center justify-between pb-3 border-b border-stone-200 shrink-0">
                <div>
                  <h3 className="font-bold text-lg text-stone-900">Create Draft Invoice</h3>
                  <p className="text-xs text-stone-500">Atomic gapless INV number is allocated when issued</p>
                </div>
                <button onClick={() => setCreateModalOpen(false)} className="text-stone-400 hover:text-stone-600">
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
                      value={newInvoiceForm.companyId}
                      onChange={(e) => setNewInvoiceForm({ ...newInvoiceForm, companyId: e.target.value })}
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
                      Payment Due Date
                    </label>
                    <Input
                      type="date"
                      value={newInvoiceForm.dueDate}
                      onChange={(e) => setNewInvoiceForm({ ...newInvoiceForm, dueDate: e.target.value })}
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
                    {newInvoiceForm.items.map((item, index) => (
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
                        {newInvoiceForm.items.length > 1 && (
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
                    <span className="text-xs text-stone-500">Calculated Invoice Total: </span>
                    <span className="text-base font-bold text-stone-900 font-mono">
                      ${calculateFormTotal().toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-stone-200 shrink-0">
                <Button variant="ghost" onClick={() => setCreateModalOpen(false)}>
                  Cancel
                </Button>
                <Button
                  onClick={() => createInvoiceMutation.mutate()}
                  disabled={createInvoiceMutation.isPending}
                >
                  {createInvoiceMutation.isPending ? 'Creating...' : 'Save Draft Invoice'}
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* View Invoice Details Modal */}
        {viewInvoice && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
            <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-stone-200">
              <div className="flex items-center justify-between pb-3 border-b border-stone-200">
                <div>
                  <h3 className="font-bold text-lg text-stone-900">{viewInvoice.invoiceNumber || 'DRAFT'}</h3>
                  <p className="text-xs text-stone-500">{viewInvoice.company?.name || 'Direct Wholesale'}</p>
                </div>
                <button onClick={() => setViewInvoice(null)} className="text-stone-400 hover:text-stone-600">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-4 py-4">
                <div className="p-3 bg-stone-50 rounded-xl text-xs space-y-1">
                  <div className="flex justify-between">
                    <span className="text-stone-500">Status:</span>
                    <span className="font-bold text-stone-900">{viewInvoice.status}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-stone-500">Due Date:</span>
                    <span className="font-mono text-stone-700">{new Date(viewInvoice.dueDate).toLocaleDateString()}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-stone-500">Amount Paid:</span>
                    <span className="font-mono text-emerald-700">${Number(viewInvoice.paidAmount).toFixed(2)}</span>
                  </div>
                </div>

                <div>
                  <h4 className="text-xs font-bold text-stone-800 uppercase mb-2">Invoice Line Items</h4>
                  <div className="divide-y divide-stone-100 border rounded-xl overflow-hidden text-xs">
                    {(viewInvoice.items || []).map((item, idx) => (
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
                    ${Number(viewInvoice.totalAmount).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-stone-200">
                <Button variant="ghost" onClick={() => setViewInvoice(null)}>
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
