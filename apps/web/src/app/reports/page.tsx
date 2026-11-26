'use client';

import React, { useState } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import {
  BarChart3,
  TrendingUp,
  DollarSign,
  AlertTriangle,
  Clock,
  Calendar,
  Layers,
  ArrowUpRight,
  RefreshCw,
  Bell,
  Mail,
  CheckCircle2,
  FileSpreadsheet,
} from 'lucide-react';
import { AppLayout } from '@/components/layout/app-layout';
import { Button } from '@/components/ui/button';
import { apiClient } from '@/lib/api-client';

export default function ReportsPage() {
  const [activeTab, setActiveTab] = useState<'revenue' | 'ar_aging'>('revenue');

  // Revenue Query
  const { data: revenueData, isLoading: revLoading, refetch: refetchRev } = useQuery({
    queryKey: ['reports-revenue'],
    queryFn: async () => {
      const res = await apiClient.get('/reports/revenue');
      return res.data;
    },
  });

  // AR Aging Query
  const { data: arData, isLoading: arLoading, refetch: refetchAr } = useQuery({
    queryKey: ['reports-ar-aging'],
    queryFn: async () => {
      const res = await apiClient.get('/reports/ar-aging');
      return res.data;
    },
  });

  // Executive KPIs Query
  const { data: kpiData } = useQuery({
    queryKey: ['reports-kpis'],
    queryFn: async () => {
      const res = await apiClient.get('/reports/kpis');
      return res.data;
    },
  });

  // Job trigger mutations
  const stockJobMutation = useMutation({
    mutationFn: async () => {
      const res = await apiClient.post('/jobs/stock-alerts/run');
      return res.data;
    },
    onSuccess: (data) => {
      alert(`Stock alert scan complete! ${data.alertsCount} items at or below reorder level.`);
    },
  });

  const overdueJobMutation = useMutation({
    mutationFn: async () => {
      const res = await apiClient.post('/jobs/overdue-invoices/run');
      return res.data;
    },
    onSuccess: (data) => {
      alert(`Overdue reminder job complete! ${data.overdueCount} overdue invoices processed.`);
      refetchAr();
    },
  });

  const revSummary = revenueData?.summary || { totalRevenue: 0, totalCost: 0, grossProfit: 0, marginPercent: 0 };
  const monthly = revenueData?.monthly || [];
  const arBuckets = arData?.buckets || {};

  return (
    <AppLayout>
      <div className="flex-1 flex flex-col p-6 max-w-[1600px] w-full mx-auto space-y-6">
        {/* Top Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-stone-900 flex items-center gap-2">
              <BarChart3 className="w-6 h-6 text-amber-700" />
              <span>Financial &amp; Operations Reports</span>
            </h1>
            <p className="text-sm text-stone-500 mt-1">
              Revenue margins, cost of green coffee lots, and Accounts Receivable (AR) aging schedules.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => stockJobMutation.mutate()}
              disabled={stockJobMutation.isPending}
              className="text-xs flex items-center gap-1.5 border-stone-300"
            >
              <Bell className="w-3.5 h-3.5 text-amber-700" />
              <span>Run Stock Scan</span>
            </Button>

            <Button
              variant="outline"
              size="sm"
              onClick={() => overdueJobMutation.mutate()}
              disabled={overdueJobMutation.isPending}
              className="text-xs flex items-center gap-1.5 border-stone-300"
            >
              <Mail className="w-3.5 h-3.5 text-blue-700" />
              <span>Run Overdue Reminders</span>
            </Button>
          </div>
        </div>

        {/* Executive KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-5 bg-white rounded-2xl border border-stone-200 shadow-sm flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center font-bold">
              <DollarSign className="w-6 h-6" />
            </div>
            <div>
              <div className="text-xs text-stone-500 font-medium">Total Billed Revenue</div>
              <div className="text-xl font-bold text-stone-900 font-mono">
                ${Number(revSummary.totalRevenue).toLocaleString('en-US', { minimumFractionDigits: 2 })}
              </div>
              <div className="text-[11px] text-emerald-600 font-semibold mt-0.5">
                Margin: {revSummary.marginPercent}%
              </div>
            </div>
          </div>

          <div className="p-5 bg-white rounded-2xl border border-stone-200 shadow-sm flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center font-bold">
              <TrendingUp className="w-6 h-6" />
            </div>
            <div>
              <div className="text-xs text-stone-500 font-medium">Gross Profit (COGS Snapshot)</div>
              <div className="text-xl font-bold text-stone-900 font-mono">
                ${Number(revSummary.grossProfit).toLocaleString('en-US', { minimumFractionDigits: 2 })}
              </div>
              <div className="text-[11px] text-stone-400">Total Cost: ${Number(revSummary.totalCost).toLocaleString()}</div>
            </div>
          </div>

          <div className="p-5 bg-white rounded-2xl border border-stone-200 shadow-sm flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-red-50 text-red-700 flex items-center justify-center font-bold">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div>
              <div className="text-xs text-stone-500 font-medium">Total Outstanding AR</div>
              <div className="text-xl font-bold text-stone-900 font-mono">
                ${Number(arData?.totalOutstanding || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
              </div>
              <div className="text-[11px] text-red-600 font-semibold mt-0.5">
                90+ Days: ${Number(arBuckets.days90Plus?.total || 0).toLocaleString()}
              </div>
            </div>
          </div>

          <div className="p-5 bg-white rounded-2xl border border-stone-200 shadow-sm flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center font-bold">
              <Layers className="w-6 h-6" />
            </div>
            <div>
              <div className="text-xs text-stone-500 font-medium">Green Coffee Valuation</div>
              <div className="text-xl font-bold text-stone-900 font-mono">
                ${Number(kpiData?.inventoryValuation || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
              </div>
              <div className="text-[11px] text-stone-500">{kpiData?.greenCoffeeOnHandKg || 0} kg on hand</div>
            </div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-2 border-b border-stone-200 pb-2">
          <button
            onClick={() => setActiveTab('revenue')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 ${
              activeTab === 'revenue' ? 'bg-amber-800 text-white shadow-sm' : 'text-stone-600 hover:bg-stone-100'
            }`}
          >
            <TrendingUp className="w-4 h-4" />
            <span>Monthly Revenue &amp; Margins</span>
          </button>

          <button
            onClick={() => setActiveTab('ar_aging')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 ${
              activeTab === 'ar_aging' ? 'bg-amber-800 text-white shadow-sm' : 'text-stone-600 hover:bg-stone-100'
            }`}
          >
            <Clock className="w-4 h-4" />
            <span>Accounts Receivable (AR) Aging</span>
          </button>
        </div>

        {/* Tab 1: Monthly Revenue Breakdown */}
        {activeTab === 'revenue' && (
          <div className="bg-white rounded-2xl border border-stone-200 shadow-sm overflow-hidden">
            <div className="p-5 border-b border-stone-200 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-base text-stone-900">Monthly Revenue &amp; Margin Realization</h3>
                <p className="text-xs text-stone-500">Historical performance based on issued and collected invoices</p>
              </div>
              <Button variant="ghost" size="sm" onClick={() => refetchRev()}>
                <RefreshCw className="w-3.5 h-3.5" />
              </Button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-stone-50/75 border-b border-stone-200 text-stone-500 uppercase tracking-wider font-semibold">
                  <tr>
                    <th className="px-5 py-3">Month</th>
                    <th className="px-5 py-3">Invoices</th>
                    <th className="px-5 py-3 text-right">Gross Revenue</th>
                    <th className="px-5 py-3 text-right">Snapshot Cost (COGS)</th>
                    <th className="px-5 py-3 text-right">Gross Profit</th>
                    <th className="px-5 py-3 text-right">Margin %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {monthly.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-5 py-8 text-center text-stone-400">
                        No issued invoices recorded yet. Issue invoices to view monthly revenue reports.
                      </td>
                    </tr>
                  ) : (
                    monthly.map((m: any) => (
                      <tr key={m.month} className="hover:bg-amber-50/30 transition">
                        <td className="px-5 py-4 font-bold text-stone-900 font-mono">{m.month}</td>
                        <td className="px-5 py-4 text-stone-600">{m.invoiceCount} invoices</td>
                        <td className="px-5 py-4 text-right font-mono font-bold text-stone-900">
                          ${m.revenue.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                        </td>
                        <td className="px-5 py-4 text-right font-mono text-stone-600">
                          ${m.cost.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                        </td>
                        <td className="px-5 py-4 text-right font-mono font-bold text-emerald-700">
                          ${m.grossProfit.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                        </td>
                        <td className="px-5 py-4 text-right font-mono">
                          <span
                            className={`px-2 py-0.5 rounded font-bold text-[11px] ${
                              m.marginPercent >= 40
                                ? 'bg-emerald-100 text-emerald-800'
                                : m.marginPercent >= 20
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-red-100 text-red-800'
                            }`}
                          >
                            {m.marginPercent}%
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Tab 2: AR Aging Schedule */}
        {activeTab === 'ar_aging' && (
          <div className="space-y-6">
            {/* 30-Day Bucket Summary Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              {[
                { key: 'current', label: 'Current (Not Due)', color: 'border-emerald-200 bg-emerald-50/40 text-emerald-900' },
                { key: 'days1_30', label: '1 - 30 Days', color: 'border-blue-200 bg-blue-50/40 text-blue-900' },
                { key: 'days31_60', label: '31 - 60 Days', color: 'border-amber-200 bg-amber-50/40 text-amber-900' },
                { key: 'days61_90', label: '61 - 90 Days', color: 'border-orange-200 bg-orange-50/40 text-orange-900' },
                { key: 'days90Plus', label: '90+ Days', color: 'border-red-200 bg-red-50/40 text-red-900' },
              ].map((b) => {
                const bucketData = arBuckets[b.key] || { total: 0, invoices: [] };
                return (
                  <div key={b.key} className={`p-4 rounded-xl border ${b.color} shadow-sm`}>
                    <div className="text-[11px] font-semibold uppercase">{b.label}</div>
                    <div className="text-lg font-bold font-mono mt-1">
                      ${Number(bucketData.total).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                    </div>
                    <div className="text-[10px] opacity-75 mt-0.5">{bucketData.invoices.length} outstanding</div>
                  </div>
                );
              })}
            </div>

            {/* Invoices List by Overdue Status */}
            <div className="bg-white rounded-2xl border border-stone-200 shadow-sm overflow-hidden">
              <div className="p-5 border-b border-stone-200 flex items-center justify-between">
                <div>
                  <h3 className="font-bold text-base text-stone-900">Overdue Customer Receivables</h3>
                  <p className="text-xs text-stone-500">Actionable list of accounts requiring follow-up</p>
                </div>
                <Button variant="ghost" size="sm" onClick={() => refetchAr()}>
                  <RefreshCw className="w-3.5 h-3.5" />
                </Button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-stone-50/75 border-b border-stone-200 text-stone-500 uppercase tracking-wider font-semibold">
                    <tr>
                      <th className="px-5 py-3">Invoice #</th>
                      <th className="px-5 py-3">Wholesale Account</th>
                      <th className="px-5 py-3">Due Date</th>
                      <th className="px-5 py-3">Days Overdue</th>
                      <th className="px-5 py-3 text-right">Invoice Total</th>
                      <th className="px-5 py-3 text-right">Balance Due</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {['days90Plus', 'days61_90', 'days31_60', 'days1_30', 'current'].flatMap((key) => {
                      const invoices = arBuckets[key]?.invoices || [];
                      return invoices.map((inv: any) => (
                        <tr key={inv.id} className="hover:bg-amber-50/30 transition">
                          <td className="px-5 py-4 font-bold text-stone-900 font-mono">{inv.invoiceNumber}</td>
                          <td className="px-5 py-4 font-medium text-stone-900">{inv.companyName}</td>
                          <td className="px-5 py-4 text-stone-600 font-mono">
                            {new Date(inv.dueDate).toLocaleDateString()}
                          </td>
                          <td className="px-5 py-4">
                            {inv.daysOverdue === 0 ? (
                              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800">
                                Current
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-red-100 text-red-800">
                                {inv.daysOverdue} days
                              </span>
                            )}
                          </td>
                          <td className="px-5 py-4 text-right font-mono text-stone-600">
                            ${inv.totalAmount.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                          </td>
                          <td className="px-5 py-4 text-right font-mono font-bold text-red-700">
                            ${inv.balanceDue.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                          </td>
                        </tr>
                      ));
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>
    </AppLayout>
  );
}
