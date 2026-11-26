'use client';

import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  CheckSquare,
  Plus,
  Calendar,
  Building2,
  Kanban,
  X,
  Loader2,
} from 'lucide-react';
import { AppLayout } from '@/components/layout/app-layout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { apiClient } from '@/lib/api-client';
import { TaskStatus, TaskPriority } from '@brewcrate/shared';

interface Task {
  id: string;
  title: string;
  description?: string;
  status: string;
  priority: string;
  dueDate: string;
  assignedTo?: { id: string; name: string };
  company?: { id: string; name: string };
  deal?: { id: string; title: string };
  lead?: { id: string; title: string };
}

export default function TasksPage() {
  const queryClient = useQueryClient();
  const [filterTab, setFilterTab] = useState<'all' | 'today' | 'upcoming' | 'overdue'>('all');
  const [priorityFilter, setPriorityFilter] = useState('ALL');
  const [addModalOpen, setAddModalOpen] = useState(false);

  const [form, setForm] = useState({
    title: '',
    description: '',
    priority: TaskPriority.HIGH,
    dueDate: new Date().toISOString().split('T')[0],
    companyId: '',
  });

  // Query Companies for task linking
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

  // Query Tasks from backend
  const { data: tasks = [], isLoading } = useQuery<Task[]>({
    queryKey: ['tasks-list', filterTab],
    queryFn: async () => {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
      const res = await apiClient.get(`/tasks?filter=${filterTab}&tz=${encodeURIComponent(tz)}`);
      return res.data?.data || [];
    },
  });

  const filteredTasks = tasks.filter((t) => {
    if (priorityFilter !== 'ALL' && t.priority !== priorityFilter) return false;
    return true;
  });

  const toggleTaskStatus = async (task: Task) => {
    const newStatus = task.status === TaskStatus.COMPLETED ? TaskStatus.PENDING : TaskStatus.COMPLETED;
    try {
      await apiClient.patch(`/tasks/${task.id}/status`, { status: newStatus });
      queryClient.invalidateQueries({ queryKey: ['tasks-list'] });
    } catch (err: any) {
      alert(`Failed to update task: ${err.response?.data?.message || err.message}`);
    }
  };

  const createTaskMutation = useMutation({
    mutationFn: async (payload: typeof form) => {
      const user = JSON.parse(localStorage.getItem('brewcrate_user') || '{}');
      const selectedCompanyId = payload.companyId || (companiesData && companiesData[0]?.id);
      return apiClient.post('/tasks', {
        title: payload.title,
        description: payload.description || undefined,
        priority: payload.priority,
        dueDate: new Date(payload.dueDate).toISOString(),
        assigneeId: user.id,
        companyId: selectedCompanyId || undefined,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tasks-list'] });
      setAddModalOpen(false);
      setForm({
        title: '',
        description: '',
        priority: TaskPriority.HIGH,
        dueDate: new Date().toISOString().split('T')[0],
        companyId: '',
      });
    },
    onError: (err: any) => {
      alert(`Failed to schedule task: ${err.response?.data?.message || err.message}`);
    },
  });

  const getPriorityBadge = (p: string) => {
    switch (p) {
      case TaskPriority.URGENT:
        return 'bg-rose-100 text-rose-800 border-rose-200';
      case TaskPriority.HIGH:
        return 'bg-amber-100 text-amber-800 border-amber-200';
      case TaskPriority.MEDIUM:
        return 'bg-blue-100 text-blue-800 border-blue-200';
      default:
        return 'bg-stone-100 text-stone-600 border-stone-200';
    }
  };

  return (
    <AppLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-extrabold text-stone-900">Tasks & Cupping Follow-ups</h1>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-stone-200 text-stone-800">
                {filteredTasks.length} Scheduled
              </span>
            </div>
            <p className="text-xs text-stone-500 mt-1">
              Timezone-aware client commitments, cupping appointments, and invoice follow-ups.
            </p>
          </div>

          <Button
            onClick={() => setAddModalOpen(true)}
            className="flex items-center gap-1.5 bg-amber-800 hover:bg-amber-900 text-white text-xs px-3.5 py-2 rounded-xl"
          >
            <Plus className="w-4 h-4" />
            <span>Create Task</span>
          </Button>
        </div>

        {/* Tabs Bar */}
        <div className="p-4 rounded-2xl bg-white border border-stone-200 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-1.5 overflow-x-auto w-full sm:w-auto">
            {[
              { id: 'all', label: 'All Tasks' },
              { id: 'today', label: 'Due Today' },
              { id: 'upcoming', label: 'Upcoming' },
              { id: 'overdue', label: 'Overdue' },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setFilterTab(tab.id as any)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                  filterTab === tab.id
                    ? 'bg-amber-800 text-white shadow-sm'
                    : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
            <span className="text-xs text-stone-500">Priority:</span>
            {['ALL', TaskPriority.URGENT, TaskPriority.HIGH, TaskPriority.MEDIUM].map((p) => (
              <button
                key={p}
                onClick={() => setPriorityFilter(p)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-medium ${
                  priorityFilter === p ? 'bg-stone-900 text-white' : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                }`}
              >
                {p}
              </button>
            ))}
          </div>
        </div>

        {/* Task List */}
        {isLoading ? (
          <div className="p-12 text-center text-stone-400 bg-white rounded-2xl border border-stone-200 flex items-center justify-center gap-2">
            <Loader2 className="w-5 h-5 animate-spin" />
            <span>Loading scheduled tasks...</span>
          </div>
        ) : filteredTasks.length === 0 ? (
          <div className="p-12 text-center bg-white rounded-2xl border border-stone-200">
            <CheckSquare className="w-10 h-10 text-stone-300 mx-auto mb-2" />
            <h3 className="text-sm font-bold text-stone-800">No tasks found</h3>
            <p className="text-xs text-stone-500 mt-1">There are no tasks matching the selected filter criteria.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredTasks.map((task) => {
              const isCompleted = task.status === TaskStatus.COMPLETED;
              return (
                <div
                  key={task.id}
                  className={`p-4 rounded-2xl border transition flex items-start justify-between gap-4 ${
                    isCompleted ? 'bg-stone-50/80 border-stone-200 opacity-60' : 'bg-white border-stone-200 shadow-sm hover:border-amber-400'
                  }`}
                >
                  <div className="flex items-start gap-3.5 min-w-0 flex-1">
                    <input
                      type="checkbox"
                      checked={isCompleted}
                      onChange={() => toggleTaskStatus(task)}
                      className="mt-1 h-5 w-5 rounded border-stone-300 text-amber-700 focus:ring-amber-500 cursor-pointer"
                    />
                    <div className="min-w-0 flex-1">
                      <h3 className={`text-sm font-bold ${isCompleted ? 'line-through text-stone-500' : 'text-stone-900'}`}>
                        {task.title}
                      </h3>
                      {task.description && (
                        <p className="text-xs text-stone-600 mt-0.5 line-clamp-2">{task.description}</p>
                      )}

                      <div className="flex flex-wrap items-center gap-2 mt-2">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${getPriorityBadge(task.priority)}`}>
                          {task.priority}
                        </span>
                        <span className="flex items-center gap-1 text-[11px] text-stone-500 font-mono">
                          <Calendar className="w-3 h-3 text-stone-400" />
                          {new Date(task.dueDate).toLocaleDateString()}
                        </span>
                        {task.company && (
                          <span className="flex items-center gap-1 text-[11px] text-stone-600 font-medium bg-stone-100 px-2 py-0.5 rounded">
                            <Building2 className="w-3 h-3 text-stone-400" />
                            {task.company.name}
                          </span>
                        )}
                        {task.deal && (
                          <span className="flex items-center gap-1 text-[11px] text-amber-800 font-medium bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                            <Kanban className="w-3 h-3 text-amber-600" />
                            {task.deal.title}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold ${
                      isCompleted ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                    }`}>
                      {task.status}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Add Task Modal */}
        {addModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-stone-200">
              <div className="flex items-center justify-between pb-3 border-b border-stone-200">
                <h3 className="font-bold text-lg text-stone-900">Schedule Task</h3>
                <button onClick={() => setAddModalOpen(false)} className="text-stone-400 hover:text-stone-600">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-4 py-4">
                <div>
                  <label className="block text-xs font-semibold text-stone-700 uppercase mb-1">
                    Task Title *
                  </label>
                  <Input
                    placeholder="e.g. Call roastery to evaluate washed sample"
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-700 uppercase mb-1">
                    Related Account / Roastery
                  </label>
                  <select
                    value={form.companyId}
                    onChange={(e) => setForm({ ...form, companyId: e.target.value })}
                    className="w-full h-10 rounded-lg border border-stone-300 px-3 text-xs focus:ring-2 focus:ring-amber-700"
                  >
                    <option value="">Select Company (optional)</option>
                    {companiesData?.map((c: any) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-700 uppercase mb-1">
                    Description
                  </label>
                  <textarea
                    rows={3}
                    placeholder="Details or cupping notes..."
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                    className="w-full rounded-lg border border-stone-300 p-2.5 text-xs focus:ring-2 focus:ring-amber-700"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 uppercase mb-1">
                      Priority Level
                    </label>
                    <select
                      value={form.priority}
                      onChange={(e) => setForm({ ...form, priority: e.target.value as any })}
                      className="w-full h-10 rounded-lg border border-stone-300 px-3 text-xs focus:ring-2 focus:ring-amber-700"
                    >
                      <option value={TaskPriority.URGENT}>URGENT</option>
                      <option value={TaskPriority.HIGH}>HIGH</option>
                      <option value={TaskPriority.MEDIUM}>MEDIUM</option>
                      <option value={TaskPriority.LOW}>LOW</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-stone-700 uppercase mb-1">
                      Due Date
                    </label>
                    <Input
                      type="date"
                      value={form.dueDate}
                      onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
                    />
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-stone-200">
                <Button variant="ghost" onClick={() => setAddModalOpen(false)}>
                  Cancel
                </Button>
                <Button
                  onClick={() => createTaskMutation.mutate(form)}
                  disabled={!form.title || createTaskMutation.isPending}
                >
                  {createTaskMutation.isPending ? 'Scheduling...' : 'Save Task'}
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
    </AppLayout>
  );
}
