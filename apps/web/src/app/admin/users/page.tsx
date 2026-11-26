'use client';

import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Users,
  ShieldCheck,
  UserPlus,
  CheckCircle2,
  XCircle,
  Mail,
  Search,
  X,
  AlertCircle,
  Building,
} from 'lucide-react';
import { AppLayout } from '@/components/layout/app-layout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { apiClient } from '@/lib/api-client';
import { UserRole } from '@brewcrate/shared';

interface UserItem {
  id: string;
  name: string;
  email: string;
  role: string;
  isActive: boolean;
  createdAt: string;
}

export default function AdminUsersPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [editUser, setEditUser] = useState<UserItem | null>(null);

  const [newUserForm, setNewUserForm] = useState({
    name: '',
    email: '',
    password: '',
    role: UserRole.SALES_REP,
  });

  // Query users
  const { data: usersResponse, isLoading } = useQuery({
    queryKey: ['admin-users-list'],
    queryFn: async () => {
      const res = await apiClient.get('/users');
      return (res.data?.data || res.data || []) as UserItem[];
    },
  });

  // Toggle active mutation
  const toggleActiveMutation = useMutation({
    mutationFn: async (userId: string) => {
      return apiClient.patch(`/users/${userId}/toggle-active`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-users-list'] });
    },
    onError: (err: any) => {
      alert(`Error updating user status: ${err.response?.data?.message || err.message}`);
    },
  });

  // Update role mutation
  const updateRoleMutation = useMutation({
    mutationFn: async ({ userId, role }: { userId: string; role: string }) => {
      return apiClient.patch(`/users/${userId}`, { role });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-users-list'] });
      setEditUser(null);
    },
    onError: (err: any) => {
      alert(`Error updating role: ${err.response?.data?.message || err.message}`);
    },
  });

  // Create user mutation
  const createUserMutation = useMutation({
    mutationFn: async (data: typeof newUserForm) => {
      return apiClient.post('/users', data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-users-list'] });
      setCreateModalOpen(false);
      setNewUserForm({ name: '', email: '', password: '', role: UserRole.SALES_REP });
    },
    onError: (err: any) => {
      alert(`Error creating user: ${err.response?.data?.message || err.message}`);
    },
  });

  const users = usersResponse || [];
  const filteredUsers = users.filter((u) =>
    u.name.toLowerCase().includes(search.toLowerCase()) || u.email.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <AppLayout>
      <div className="flex-1 flex flex-col p-6 max-w-[1600px] w-full mx-auto space-y-6">
        {/* Top Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-stone-900 flex items-center gap-2">
              <ShieldCheck className="w-6 h-6 text-amber-700" />
              <span>Team &amp; User Administration</span>
            </h1>
            <p className="text-sm text-stone-500 mt-1">
              Manage accounts, enforce role-based access control (RBAC), and toggle account permissions.
            </p>
          </div>

          <Button
            onClick={() => setCreateModalOpen(true)}
            className="flex items-center gap-2 bg-amber-800 hover:bg-amber-900 text-white"
          >
            <UserPlus className="w-4 h-4" />
            <span>Create New User</span>
          </Button>
        </div>

        {/* Users Table */}
        <div className="bg-white rounded-2xl border border-stone-200 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-stone-200 flex items-center justify-between gap-4">
            <div className="relative max-w-sm w-full">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
              <Input
                placeholder="Search team members by name or email..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9 text-xs"
              />
            </div>
            <div className="text-xs text-stone-500 font-medium">
              Total Users: <span className="font-bold text-stone-900">{users.length}</span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-stone-50/75 border-b border-stone-200 text-stone-500 uppercase tracking-wider font-semibold">
                <tr>
                  <th className="px-5 py-3">User</th>
                  <th className="px-5 py-3">Role</th>
                  <th className="px-5 py-3">Account Status</th>
                  <th className="px-5 py-3">Joined Date</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {isLoading ? (
                  <tr>
                    <td colSpan={5} className="px-5 py-8 text-center text-stone-400">
                      Loading users...
                    </td>
                  </tr>
                ) : filteredUsers.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-5 py-8 text-center text-stone-400">
                      No users found.
                    </td>
                  </tr>
                ) : (
                  filteredUsers.map((u) => (
                    <tr key={u.id} className="hover:bg-amber-50/30 transition">
                      <td className="px-5 py-4">
                        <div className="font-bold text-stone-900">{u.name}</div>
                        <div className="text-[11px] text-stone-400 font-mono flex items-center gap-1 mt-0.5">
                          <Mail className="w-3 h-3" />
                          <span>{u.email}</span>
                        </div>
                      </td>

                      <td className="px-5 py-4">
                        <span
                          className={`px-2.5 py-1 rounded-md text-[11px] font-mono font-bold ${
                            u.role === UserRole.ADMIN
                              ? 'bg-purple-100 text-purple-800 border border-purple-200'
                              : u.role === UserRole.SALES_MANAGER
                              ? 'bg-blue-100 text-blue-800 border border-blue-200'
                              : u.role === UserRole.SALES_REP
                              ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                              : u.role === UserRole.INVENTORY_MANAGER
                              ? 'bg-amber-100 text-amber-800 border border-amber-200'
                              : 'bg-stone-100 text-stone-800 border border-stone-200'
                          }`}
                        >
                          {u.role}
                        </span>
                      </td>

                      <td className="px-5 py-4">
                        {u.isActive ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-100 text-emerald-800">
                            <CheckCircle2 className="w-3 h-3" /> Active
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-red-100 text-red-800">
                            <XCircle className="w-3 h-3" /> Deactivated
                          </span>
                        )}
                      </td>

                      <td className="px-5 py-4 text-stone-500 font-mono text-[11px]">
                        {new Date(u.createdAt).toLocaleDateString()}
                      </td>

                      <td className="px-5 py-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setEditUser(u)}
                            className="text-xs h-7 px-2.5"
                          >
                            Change Role
                          </Button>

                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => toggleActiveMutation.mutate(u.id)}
                            disabled={toggleActiveMutation.isPending}
                            className={`text-xs h-7 px-2.5 ${u.isActive ? 'text-red-600 hover:text-red-700 hover:bg-red-50' : 'text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50'}`}
                          >
                            {u.isActive ? 'Deactivate' : 'Activate'}
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Change Role Modal */}
        {editUser && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
            <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-stone-200">
              <div className="flex items-center justify-between pb-3 border-b border-stone-200">
                <h3 className="font-bold text-base text-stone-900">Change User Role</h3>
                <button onClick={() => setEditUser(null)} className="text-stone-400 hover:text-stone-600">
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="py-4 space-y-3">
                <p className="text-xs text-stone-600">
                  Assign new RBAC role to <span className="font-bold">{editUser.name}</span>:
                </p>

                <div className="space-y-1.5">
                  {Object.values(UserRole).map((r) => (
                    <button
                      key={r}
                      onClick={() => updateRoleMutation.mutate({ userId: editUser.id, role: r })}
                      disabled={updateRoleMutation.isPending}
                      className={`w-full text-left px-3 py-2 rounded-xl text-xs font-medium border transition ${
                        editUser.role === r ? 'bg-amber-50 border-amber-500 text-amber-900 font-bold' : 'hover:bg-stone-50 border-stone-200 text-stone-700'
                      }`}
                    >
                      {r}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Create User Modal */}
        {createModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-stone-200">
              <div className="flex items-center justify-between pb-3 border-b border-stone-200">
                <h3 className="font-bold text-base text-stone-900">Add New Team Member</h3>
                <button onClick={() => setCreateModalOpen(false)} className="text-stone-400 hover:text-stone-600">
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-3 py-4 text-xs">
                <div>
                  <label className="block font-semibold text-stone-700 uppercase mb-1">Full Name</label>
                  <Input
                    value={newUserForm.name}
                    onChange={(e) => setNewUserForm({ ...newUserForm, name: e.target.value })}
                    placeholder="e.g. Mateo Rossi"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-stone-700 uppercase mb-1">Email Address</label>
                  <Input
                    type="email"
                    value={newUserForm.email}
                    onChange={(e) => setNewUserForm({ ...newUserForm, email: e.target.value })}
                    placeholder="mateo@brewcrate.coffee"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-stone-700 uppercase mb-1">Temporary Password</label>
                  <Input
                    type="password"
                    value={newUserForm.password}
                    onChange={(e) => setNewUserForm({ ...newUserForm, password: e.target.value })}
                    placeholder="••••••••"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-stone-700 uppercase mb-1">Assigned Role</label>
                  <select
                    value={newUserForm.role}
                    onChange={(e) => setNewUserForm({ ...newUserForm, role: e.target.value as UserRole })}
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 text-xs bg-white text-stone-900"
                  >
                    {Object.values(UserRole).map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-stone-200">
                <Button variant="ghost" size="sm" onClick={() => setCreateModalOpen(false)}>
                  Cancel
                </Button>
                <Button
                  size="sm"
                  onClick={() => createUserMutation.mutate(newUserForm)}
                  disabled={!newUserForm.name || !newUserForm.email || !newUserForm.password || createUserMutation.isPending}
                >
                  {createUserMutation.isPending ? 'Creating...' : 'Create Account'}
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
    </AppLayout>
  );
}
