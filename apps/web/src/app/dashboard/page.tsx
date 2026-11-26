'use client';

import React from 'react';
import Link from 'next/link';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  DollarSign,
  TrendingUp,
  Users,
  Building2,
  CheckSquare,
  Package,
  ArrowUpRight,
  Plus,
  Clock,
  Coffee,
  CheckCircle2,
  AlertCircle,
  FileText,
  Receipt,
  Kanban,
  ChevronRight,
  Calendar,
  Loader2,
} from 'lucide-react';
import { AppLayout } from '@/components/layout/app-layout';
import { apiClient } from '@/lib/api-client';
import { TaskStatus } from '@brewcrate/shared';

export default function DashboardPage() {
  const queryClient = useQueryClient();

  // 1. Fetch Deals Kanban Data
  const { data: kanbanData, isLoading: dealsLoading } = useQuery({
    queryKey: ['dashboard-deals'],
    queryFn: async () => {
      try {
        const res = await apiClient.get('/deals/kanban');
        return res.data;
      } catch {
        return { stages: [], totalPipelineValue: 0, totalDeals: 0 };
      }
    },
  });

  // 2. Fetch Leads Data
  const { data: leadsData } = useQuery({
    queryKey: ['dashboard-leads'],
    queryFn: async () => {
      try {
        const res = await apiClient.get('/leads?limit=50');
        return res.data?.data || [];
      } catch {
        return [];
      }
    },
  });

  // 3. Fetch Tasks Data
  const { data: tasks = [] } = useQuery({
    queryKey: ['dashboard-tasks'],
    queryFn: async () => {
      try {
        const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
        const res = await apiClient.get(`/tasks?filter=today&tz=${encodeURIComponent(tz)}&limit=6`);
        return res.data?.data || [];
      } catch {
        return [];
      }
    },
  });

  // 4. Fetch Products / Inventory Data
  const { data: productsData } = useQuery({
    queryKey: ['dashboard-products'],
    queryFn: async () => {
      try {
        const res = await apiClient.get('/products?limit=100');
        return res.data?.data || [];
      } catch {
        return [];
      }
    },
  });

  // 5. Fetch Recent Activities Data
  const { data: activities = [] } = useQuery({
    queryKey: ['dashboard-activities'],
    queryFn: async () => {
      try {
        const res = await apiClient.get('/activities?limit=5');
        return res.data?.data || [];
      } catch {
        return [];
      }
    },
  });

  // Toggle task status mutation
  const toggleTaskMutation = useMutation({
    mutationFn: async ({ id, currentStatus }: { id: string; currentStatus: string }) => {
      const newStatus = currentStatus === TaskStatus.COMPLETED ? TaskStatus.PENDING : TaskStatus.COMPLETED;
      return apiClient.patch(`/tasks/${id}/status`, { status: newStatus });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['dashboard-tasks'] });
    },
  });

  // Metrics from real data
  const stages = kanbanData?.stages || [];
  const totalPipelineValue = kanbanData?.totalPipelineValue || 0;
  const totalDealsCount = kanbanData?.totalDeals || 0;
  const wonStage = stages.find((s: any) => s.isWon);
  const wonRevenue = wonStage?.totalValue || 0;
  const wonDealsCount = wonStage?.dealCount || wonStage?.deals?.length || 0;

  // Flatten top deals from actual stages
  const allDeals = stages.flatMap((s: any) =>
    (s.deals || []).map((d: any) => ({ ...d, stageName: s.name })),
  );
  const topDeals = [...allDeals].sort((a: any, b: any) => Number(b.value) - Number(a.value)).slice(0, 5);

  // Leads metrics
  const leads = Array.isArray(leadsData) ? leadsData : [];
  const avgLeadScore =
    leads.length > 0 ? Math.round(leads.reduce((acc: number, l: any) => acc + (l.score || 0), 0) / leads.length) : 0;
  const qualifiedLeadsCount = leads.filter((l: any) => l.status === 'QUALIFIED' || l.status === 'CONVERTED').length;

  // Inventory metrics
  const products = Array.isArray(productsData) ? productsData : [];
  const totalStockKg = products.reduce((acc: number, p: any) => {
    if (p.category === 'GREEN_BEANS' || p.category === 'ROASTED') {
      return acc + Number(p.quantityOnHand ?? p.stockQuantity ?? 0);
    }
    return acc;
  }, 0);

  const formatCurrency = (val: number | string) => {
    const num = Number(val) || 0;
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      maximumFractionDigits: 0,
    }).format(num);
  };

  return (
    <AppLayout>
      <div className="space-y-6">
        {/* Top Header Banner */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-gradient-to-r from-stone-900 via-stone-850 to-stone-900 p-6 rounded-2xl border border-stone-800 text-white shadow-md">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                BrewCrate Wholesaler Workspace
              </span>
              <span className="text-stone-400 text-xs">FY 2026 Sales & Operations</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">Executive Dashboard</h1>
            <p className="text-stone-300 text-sm">
              Real-time coffee lot distribution, wholesale contracts, lead scores, and fulfillment pipeline.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href="/deals"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-amber-600 hover:bg-amber-500 text-white transition shadow-sm"
            >
              <Kanban className="w-4 h-4" />
              <span>Deals Board</span>
            </Link>
            <Link
              href="/leads"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-stone-800 hover:bg-stone-700 text-stone-200 border border-stone-700 transition"
            >
              <Users className="w-4 h-4" />
              <span>Leads</span>
            </Link>
            <Link
              href="/invoices"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-stone-800 hover:bg-stone-700 text-stone-200 border border-stone-700 transition"
            >
              <Receipt className="w-4 h-4" />
              <span>Invoices</span>
            </Link>
          </div>
        </div>

        {/* 4 Key Stat Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Card 1: Pipeline Value */}
          <div className="p-5 rounded-2xl bg-white border border-stone-200 shadow-sm hover:shadow transition">
            <div className="flex items-center justify-between text-stone-500 mb-2">
              <span className="text-xs font-semibold uppercase tracking-wider">Active Pipeline</span>
              <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center">
                <DollarSign className="w-4 h-4" />
              </div>
            </div>
            <div className="text-2xl font-bold text-stone-900">{formatCurrency(totalPipelineValue)}</div>
            <div className="flex items-center gap-1.5 text-xs text-stone-500 mt-2">
              <span className="font-semibold text-amber-700">{totalDealsCount}</span>
              <span>wholesale deals in active pipeline</span>
            </div>
          </div>

          {/* Card 2: Closed Won */}
          <div className="p-5 rounded-2xl bg-white border border-stone-200 shadow-sm hover:shadow transition">
            <div className="flex items-center justify-between text-stone-500 mb-2">
              <span className="text-xs font-semibold uppercase tracking-wider">Closed Won Revenue</span>
              <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center">
                <TrendingUp className="w-4 h-4" />
              </div>
            </div>
            <div className="text-2xl font-bold text-stone-900">{formatCurrency(wonRevenue)}</div>
            <div className="flex items-center gap-1.5 text-xs text-emerald-700 font-semibold mt-2">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{wonDealsCount} contracts won</span>
            </div>
          </div>

          {/* Card 3: Qualified Leads */}
          <div className="p-5 rounded-2xl bg-white border border-stone-200 shadow-sm hover:shadow transition">
            <div className="flex items-center justify-between text-stone-500 mb-2">
              <span className="text-xs font-semibold uppercase tracking-wider">Lead Qualification</span>
              <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center">
                <Users className="w-4 h-4" />
              </div>
            </div>
            <div className="text-2xl font-bold text-stone-900">
              {leads.length > 0 ? `${avgLeadScore} Avg Score` : 'No Leads Yet'}
            </div>
            <div className="flex items-center gap-1.5 text-xs text-stone-500 mt-2">
              <span className="text-blue-600 font-semibold">{qualifiedLeadsCount} qualified</span>
              <span>of {leads.length} wholesale prospects</span>
            </div>
          </div>

          {/* Card 4: Inventory Status */}
          <div className="p-5 rounded-2xl bg-white border border-stone-200 shadow-sm hover:shadow transition">
            <div className="flex items-center justify-between text-stone-500 mb-2">
              <span className="text-xs font-semibold uppercase tracking-wider">Coffee Inventory</span>
              <div className="w-8 h-8 rounded-lg bg-purple-50 text-purple-700 flex items-center justify-center">
                <Package className="w-4 h-4" />
              </div>
            </div>
            <div className="text-2xl font-bold text-stone-900">
              {totalStockKg > 0 ? `${totalStockKg.toLocaleString()} kg` : `${products.length} SKUs`}
            </div>
            <div className="flex items-center gap-1.5 text-xs text-amber-700 font-semibold mt-2">
              <Coffee className="w-3.5 h-3.5" />
              <span>{products.length} coffee lots & SKUs registered</span>
            </div>
          </div>
        </div>

        {/* Pipeline Stage Funnel Breakdown */}
        <div className="p-5 rounded-2xl bg-white border border-stone-200 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-bold text-stone-900">Deal Pipeline Distribution</h2>
              <p className="text-xs text-stone-500">Live breakdown of deals across sales cycle stages</p>
            </div>
            <Link
              href="/deals"
              className="text-xs font-semibold text-amber-800 hover:text-amber-900 flex items-center gap-1"
            >
              Open Kanban <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {stages.length === 0 ? (
            <div className="p-8 text-center text-xs text-stone-400">Loading pipeline stages...</div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              {stages.map((st: any) => (
                <div
                  key={st.id}
                  className={`p-3.5 rounded-xl bg-stone-50 border border-stone-200/80 border-l-4 ${
                    st.isWon
                      ? 'border-l-emerald-500'
                      : st.isLost
                      ? 'border-l-rose-400'
                      : 'border-l-amber-600'
                  }`}
                >
                  <div className="text-xs font-medium text-stone-600 truncate">{st.name}</div>
                  <div className="text-lg font-bold text-stone-900 mt-1">{formatCurrency(st.totalValue || 0)}</div>
                  <div className="text-[11px] text-stone-500 font-mono mt-0.5">
                    {st.dealCount || st.deals?.length || 0} deals
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Two-Column Middle Section: Top Deals & Priority Tasks */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Top Opportunities (2 Columns) */}
          <div className="lg:col-span-2 p-5 rounded-2xl bg-white border border-stone-200 shadow-sm flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-base font-bold text-stone-900">High-Value Opportunities</h2>
                  <p className="text-xs text-stone-500">Largest prospective wholesale orders in active negotiation</p>
                </div>
                <Link
                  href="/deals"
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-stone-100 hover:bg-stone-200 text-stone-700 transition"
                >
                  View All Deals
                </Link>
              </div>

              {topDeals.length === 0 ? (
                <div className="py-12 text-center text-xs text-stone-400">
                  <Kanban className="w-8 h-8 mx-auto mb-2 text-stone-300" />
                  No open deals found. Convert leads or add a deal in the Kanban board.
                </div>
              ) : (
                <div className="divide-y divide-stone-100">
                  {topDeals.map((deal: any) => (
                    <div key={deal.id} className="py-3.5 flex items-center justify-between gap-3 hover:bg-stone-50/60 px-2 rounded-lg transition">
                      <div className="space-y-0.5 min-w-0">
                        <div className="font-semibold text-stone-900 text-sm truncate flex items-center gap-2">
                          <span>{deal.title}</span>
                        </div>
                        <div className="flex items-center gap-2 text-xs text-stone-500">
                          <Building2 className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{deal.company?.name || 'Wholesale Client'}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <span className="px-2.5 py-1 rounded-full text-xs font-medium bg-stone-100 text-stone-700 border border-stone-200">
                          {deal.stageName || 'Pipeline'}
                        </span>
                        <span className="font-bold text-stone-900 text-sm">
                          {formatCurrency(deal.value)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="pt-4 mt-2 border-t border-stone-100 flex items-center justify-between text-xs text-stone-500">
              <span>Optimistic concurrency control enabled on all deal cards</span>
              <Link href="/deals" className="font-semibold text-amber-800 hover:underline">
                Move cards on board →
              </Link>
            </div>
          </div>

          {/* Priority Tasks (1 Column) */}
          <div className="p-5 rounded-2xl bg-white border border-stone-200 shadow-sm flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-base font-bold text-stone-900">Today's Tasks</h2>
                  <p className="text-xs text-stone-500">Scheduled client follow-ups</p>
                </div>
                <Link
                  href="/tasks"
                  className="text-xs font-semibold text-amber-800 hover:text-amber-900"
                >
                  All Tasks
                </Link>
              </div>

              {tasks.length === 0 ? (
                <div className="py-10 text-center text-xs text-stone-400">
                  <CheckSquare className="w-8 h-8 mx-auto mb-2 text-stone-300" />
                  No tasks due today. All caught up!
                </div>
              ) : (
                <div className="space-y-2.5">
                  {tasks.map((task: any) => {
                    const isDone = task.status === TaskStatus.COMPLETED;
                    return (
                      <div
                        key={task.id}
                        className={`p-3 rounded-xl border flex items-start gap-3 transition ${
                          isDone ? 'bg-stone-50 border-stone-200 opacity-60' : 'bg-white border-stone-200/90 hover:border-amber-400'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={isDone}
                          onChange={() => toggleTaskMutation.mutate({ id: task.id, currentStatus: task.status })}
                          className="mt-1 h-4 w-4 rounded border-stone-300 text-amber-700 focus:ring-amber-500 cursor-pointer"
                        />
                        <div className="min-w-0 flex-1">
                          <p className={`text-xs font-semibold ${isDone ? 'line-through text-stone-500' : 'text-stone-900'}`}>
                            {task.title}
                          </p>
                          <div className="flex items-center gap-2 mt-1">
                            <span className="text-[10px] text-stone-500 flex items-center gap-1">
                              <Clock className="w-3 h-3" /> {new Date(task.dueDate).toLocaleDateString()}
                            </span>
                            <span
                              className={`text-[9px] font-bold px-1.5 py-0.2 rounded ${
                                task.priority === 'URGENT'
                                  ? 'bg-rose-100 text-rose-700'
                                  : task.priority === 'HIGH'
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-stone-100 text-stone-600'
                              }`}
                            >
                              {task.priority}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="pt-4 border-t border-stone-100 mt-4">
              <Link
                href="/tasks"
                className="w-full py-2 rounded-xl text-xs font-semibold bg-stone-100 hover:bg-stone-200 text-stone-800 flex items-center justify-center gap-1.5 transition"
              >
                <Plus className="w-3.5 h-3.5" /> Create New Task
              </Link>
            </div>
          </div>
        </div>

        {/* Bottom Section: Recent Activities & Quick Navigation */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Recent Activity Log (2 Columns) */}
          <div className="lg:col-span-2 p-5 rounded-2xl bg-white border border-stone-200 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-base font-bold text-stone-900">Recent Customer Activities</h2>
                <p className="text-xs text-stone-500">Immutable audit and activity timeline across clients</p>
              </div>
            </div>

            {activities.length === 0 ? (
              <div className="py-12 text-center text-xs text-stone-400">
                <Clock className="w-8 h-8 mx-auto mb-2 text-stone-300" />
                No customer activities logged yet. Activities record calls, cuppings, emails, and notes.
              </div>
            ) : (
              <div className="space-y-3.5">
                {activities.map((act: any) => (
                  <div key={act.id} className="flex items-start gap-3.5 p-3 rounded-xl hover:bg-stone-50 transition">
                    <div className="w-8 h-8 rounded-lg bg-amber-100 text-amber-900 flex items-center justify-center shrink-0 mt-0.5">
                      {act.type === 'CALL' && <Clock className="w-4 h-4 text-amber-700" />}
                      {act.type === 'EMAIL' && <FileText className="w-4 h-4 text-blue-700" />}
                      {act.type === 'NOTE' && <CheckSquare className="w-4 h-4 text-emerald-700" />}
                      {act.type === 'MEETING' && <Coffee className="w-4 h-4 text-purple-700" />}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="text-xs font-bold text-stone-900 truncate">{act.subject || act.title}</h4>
                        <span className="text-[10px] text-stone-400 shrink-0 font-mono">
                          {new Date(act.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                      <p className="text-xs text-stone-600 mt-0.5 line-clamp-2">{act.body || act.details}</p>
                      {act.user?.name && (
                        <span className="text-[10px] text-stone-400 font-medium block mt-1">Logged by {act.user.name}</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Quick System Navigation & Shortcuts */}
          <div className="p-5 rounded-2xl bg-stone-900 text-white border border-stone-800 shadow-sm flex flex-col justify-between">
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-amber-400">
                <Coffee className="w-5 h-5" />
                <h3 className="font-bold text-sm tracking-wide uppercase">Quick Shortcuts</h3>
              </div>
              <p className="text-xs text-stone-400">
                Direct access to wholesale order generation, CRM tools, and inventory management.
              </p>

              <div className="space-y-2 pt-2">
                <Link
                  href="/deals"
                  className="w-full p-2.5 rounded-xl bg-stone-800 hover:bg-stone-700 text-stone-200 flex items-center justify-between text-xs font-medium transition"
                >
                  <span className="flex items-center gap-2">
                    <Kanban className="w-4 h-4 text-amber-400" /> Deals Pipeline Kanban
                  </span>
                  <ChevronRight className="w-4 h-4 text-stone-500" />
                </Link>

                <Link
                  href="/leads"
                  className="w-full p-2.5 rounded-xl bg-stone-800 hover:bg-stone-700 text-stone-200 flex items-center justify-between text-xs font-medium transition"
                >
                  <span className="flex items-center gap-2">
                    <Users className="w-4 h-4 text-blue-400" /> Lead Scoring Engine
                  </span>
                  <ChevronRight className="w-4 h-4 text-stone-500" />
                </Link>

                <Link
                  href="/companies"
                  className="w-full p-2.5 rounded-xl bg-stone-800 hover:bg-stone-700 text-stone-200 flex items-center justify-between text-xs font-medium transition"
                >
                  <span className="flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-emerald-400" /> Companies & Cafés
                  </span>
                  <ChevronRight className="w-4 h-4 text-stone-500" />
                </Link>

                <Link
                  href="/inventory"
                  className="w-full p-2.5 rounded-xl bg-stone-800 hover:bg-stone-700 text-stone-200 flex items-center justify-between text-xs font-medium transition"
                >
                  <span className="flex items-center gap-2">
                    <Package className="w-4 h-4 text-purple-400" /> Coffee Inventory & Lots
                  </span>
                  <ChevronRight className="w-4 h-4 text-stone-500" />
                </Link>

                <Link
                  href="/invoices"
                  className="w-full p-2.5 rounded-xl bg-stone-800 hover:bg-stone-700 text-stone-200 flex items-center justify-between text-xs font-medium transition"
                >
                  <span className="flex items-center gap-2">
                    <Receipt className="w-4 h-4 text-amber-400" /> Sequential Invoices
                  </span>
                  <ChevronRight className="w-4 h-4 text-stone-500" />
                </Link>
              </div>
            </div>

            <div className="mt-6 pt-4 border-t border-stone-800 text-[11px] text-stone-400 flex items-center justify-between">
              <span>PostgreSQL Trigram Search</span>
              <span className="px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-400 border border-amber-500/20 font-mono">
                pg_trgm
              </span>
            </div>
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
