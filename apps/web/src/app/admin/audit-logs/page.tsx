'use client';

import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  History,
  Shield,
  Search,
  Filter,
  Eye,
  X,
  FileCode,
  User,
  Clock,
  Globe,
} from 'lucide-react';
import { AppLayout } from '@/components/layout/app-layout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { apiClient } from '@/lib/api-client';

interface AuditLogItem {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  before?: any;
  after?: any;
  ipAddress?: string;
  userAgent?: string;
  createdAt: string;
  user?: {
    id: string;
    name: string;
    email: string;
    role: string;
  };
}

export default function AuditLogsPage() {
  const [entityFilter, setEntityFilter] = useState('');
  const [actionFilter, setActionFilter] = useState('ALL');
  const [selectedLog, setSelectedLog] = useState<AuditLogItem | null>(null);

  const { data: logsResponse, isLoading } = useQuery({
    queryKey: ['admin-audit-logs', entityFilter, actionFilter],
    queryFn: async () => {
      let url = `/audit-logs?limit=100`;
      if (entityFilter) url += `&entityType=${encodeURIComponent(entityFilter)}`;
      if (actionFilter !== 'ALL') url += `&action=${actionFilter}`;
      const res = await apiClient.get(url);
      return res.data;
    },
  });

  const logs: AuditLogItem[] = logsResponse?.items || [];

  return (
    <AppLayout>
      <div className="flex-1 flex flex-col p-6 max-w-[1600px] w-full mx-auto space-y-6">
        {/* Top Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-stone-900 flex items-center gap-2">
              <History className="w-6 h-6 text-amber-700" />
              <span>Immutable Audit Trail</span>
            </h1>
            <p className="text-sm text-stone-500 mt-1">
              Tamper-evident system activity log recording state changes, user interactions, and compliance records.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-mono px-3 py-1 bg-stone-100 text-stone-700 rounded-lg border border-stone-200">
              Total Logged: <strong className="text-stone-900">{logsResponse?.total || logs.length}</strong>
            </span>
          </div>
        </div>

        {/* Filters */}
        <div className="bg-white rounded-2xl border border-stone-200 p-4 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="relative max-w-sm w-full">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
            <Input
              placeholder="Filter by entity (e.g. invoice, product, deal)..."
              value={entityFilter}
              onChange={(e) => setEntityFilter(e.target.value)}
              className="pl-9 text-xs"
            />
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <span className="text-xs text-stone-500 font-semibold">Action:</span>
            {['ALL', 'CREATE', 'UPDATE', 'DELETE', 'STATUS_CHANGE'].map((act) => (
              <button
                key={act}
                onClick={() => setActionFilter(act)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
                  actionFilter === act
                    ? 'bg-amber-800 text-white font-bold'
                    : 'bg-stone-50 hover:bg-stone-100 text-stone-600 border border-stone-200'
                }`}
              >
                {act}
              </button>
            ))}
          </div>
        </div>

        {/* Audit Log Table */}
        <div className="bg-white rounded-2xl border border-stone-200 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-stone-50/75 border-b border-stone-200 text-stone-500 uppercase tracking-wider font-semibold">
                <tr>
                  <th className="px-5 py-3">Timestamp</th>
                  <th className="px-5 py-3">User</th>
                  <th className="px-5 py-3">Action</th>
                  <th className="px-5 py-3">Entity Type</th>
                  <th className="px-5 py-3">Entity ID</th>
                  <th className="px-5 py-3 text-right">State Diff</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {isLoading ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-8 text-center text-stone-400">
                      Loading audit logs...
                    </td>
                  </tr>
                ) : logs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-8 text-center text-stone-400">
                      No audit log records match the selected filter.
                    </td>
                  </tr>
                ) : (
                  logs.map((log) => (
                    <tr key={log.id} className="hover:bg-amber-50/30 transition">
                      <td className="px-5 py-4 text-stone-500 font-mono text-[11px] whitespace-nowrap">
                        {new Date(log.createdAt).toLocaleString()}
                      </td>

                      <td className="px-5 py-4">
                        <div className="font-semibold text-stone-900">{log.user?.name || 'System / Auto'}</div>
                        <div className="text-[10px] text-stone-400 font-mono">{log.user?.email || 'automated'}</div>
                      </td>

                      <td className="px-5 py-4">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            log.action === 'CREATE'
                              ? 'bg-emerald-100 text-emerald-800'
                              : log.action === 'UPDATE' || log.action === 'STATUS_CHANGE'
                              ? 'bg-blue-100 text-blue-800'
                              : 'bg-red-100 text-red-800'
                          }`}
                        >
                          {log.action}
                        </span>
                      </td>

                      <td className="px-5 py-4 font-mono font-medium text-stone-700">{log.entityType}</td>

                      <td className="px-5 py-4 font-mono text-[11px] text-stone-400">
                        {log.entityId.slice(0, 8)}...
                      </td>

                      <td className="px-5 py-4 text-right">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setSelectedLog(log)}
                          className="text-xs h-7 px-2.5 flex items-center gap-1 ml-auto"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>View Diff</span>
                        </Button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Diff Inspection Modal */}
        {selectedLog && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
            <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl border border-stone-200 max-h-[85vh] flex flex-col">
              <div className="flex items-center justify-between pb-3 border-b border-stone-200">
                <div>
                  <h3 className="font-bold text-base text-stone-900">
                    Audit Diff: {selectedLog.action} {selectedLog.entityType}
                  </h3>
                  <p className="text-xs text-stone-500 font-mono">ID: {selectedLog.entityId}</p>
                </div>
                <button onClick={() => setSelectedLog(null)} className="text-stone-400 hover:text-stone-600">
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="py-4 space-y-4 overflow-y-auto flex-1 text-xs">
                {/* Meta info */}
                <div className="grid grid-cols-2 gap-3 p-3 bg-stone-50 rounded-xl">
                  <div>
                    <span className="text-stone-400">Actor:</span>{' '}
                    <strong className="text-stone-800">{selectedLog.user?.name || 'System'}</strong> (
                    {selectedLog.user?.email || 'auto'})
                  </div>
                  <div>
                    <span className="text-stone-400">Timestamp:</span>{' '}
                    <span className="font-mono text-stone-700">{new Date(selectedLog.createdAt).toISOString()}</span>
                  </div>
                </div>

                {/* Before / After */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <h4 className="font-bold text-stone-700 uppercase mb-1.5 flex items-center gap-1">
                      <FileCode className="w-3.5 h-3.5 text-stone-400" />
                      <span>State Before</span>
                    </h4>
                    <pre className="p-3 bg-stone-900 text-stone-100 rounded-xl text-[11px] font-mono overflow-x-auto max-h-60">
                      {selectedLog.before ? JSON.stringify(selectedLog.before, null, 2) : '// No previous state (New record)'}
                    </pre>
                  </div>

                  <div>
                    <h4 className="font-bold text-stone-700 uppercase mb-1.5 flex items-center gap-1">
                      <FileCode className="w-3.5 h-3.5 text-amber-500" />
                      <span>State After</span>
                    </h4>
                    <pre className="p-3 bg-stone-900 text-stone-100 rounded-xl text-[11px] font-mono overflow-x-auto max-h-60">
                      {selectedLog.after ? JSON.stringify(selectedLog.after, null, 2) : '// Record deleted'}
                    </pre>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end pt-3 border-t border-stone-200">
                <Button variant="ghost" size="sm" onClick={() => setSelectedLog(null)}>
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
