'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Coffee, Lock, Mail, AlertCircle, CheckCircle2 } from 'lucide-react';
import { LoginSchema, UserRole, type LoginDto } from '@brewcrate/shared';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { apiClient, setAccessToken, setUser } from '@/lib/api-client';

const DEMO_ACCOUNTS = [
  { role: UserRole.ADMIN, name: 'Admin', email: 'admin@brewcrate.coffee' },
  { role: UserRole.SALES_MANAGER, name: 'Sales Mgr', email: 'sales.manager@brewcrate.coffee' },
  { role: UserRole.SALES_REP, name: 'Sales Rep', email: 'sales.rep@brewcrate.coffee' },
  { role: UserRole.INVENTORY_MANAGER, name: 'Inventory', email: 'inventory@brewcrate.coffee' },
  { role: UserRole.ACCOUNTANT, name: 'Accountant', email: 'accountant@brewcrate.coffee' },
];

export default function LoginPage() {
  const router = useRouter();
  const [authError, setAuthError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<LoginDto>({
    resolver: zodResolver(LoginSchema),
    defaultValues: {
      email: 'admin@brewcrate.coffee',
      password: 'BrewCrate2026!',
    },
  });

  const onSubmit = async (data: LoginDto) => {
    try {
      setIsLoading(true);
      setAuthError(null);
      const res = await apiClient.post('/auth/login', data);
      const { accessToken, user } = res.data;

      // Access token stored in memory only (no localStorage)
      setAccessToken(accessToken);
      setUser(user);
      localStorage.setItem('brewcrate_user', JSON.stringify(user));

      setSuccessMsg(`Welcome back, ${user.name}! Redirecting...`);
      setTimeout(() => {
        router.push('/dashboard');
      }, 700);
    } catch (err: any) {
      const msg = err.response?.data?.message || 'Invalid email or password';
      setAuthError(Array.isArray(msg) ? msg.join(', ') : msg);
    } finally {
      setIsLoading(false);
    }
  };

  const fillDemo = (email: string) => {
    setValue('email', email, { shouldValidate: true });
    setValue('password', 'BrewCrate2026!', { shouldValidate: true });
    setAuthError(null);
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center p-4 bg-gradient-to-br from-amber-50 via-stone-50 to-orange-50/30">
      <div className="w-full max-w-md">
        {/* Brand Header */}
        <div className="flex flex-col items-center mb-8">
          <div className="flex items-center justify-center w-14 h-14 rounded-2xl bg-amber-900 text-amber-50 shadow-lg shadow-amber-950/20 mb-3">
            <Coffee className="w-7 h-7" />
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight text-stone-900">BrewCrate</h1>
          <p className="text-sm font-medium text-amber-800/80">Specialty Coffee ERP & CRM</p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Sign in to your account</CardTitle>
            <CardDescription>Enter your credentials to access the wholesale workspace</CardDescription>
          </CardHeader>

          <CardContent>
            {authError && (
              <div className="mb-4 flex items-center gap-2 rounded-lg bg-rose-50 p-3 text-sm text-rose-700 border border-rose-200">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{authError}</span>
              </div>
            )}

            {successMsg && (
              <div className="mb-4 flex items-center gap-2 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700 border border-emerald-200">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{successMsg}</span>
              </div>
            )}

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-stone-600 mb-1.5">
                  Email Address
                </label>
                <div className="relative">
                  <Input
                    type="email"
                    placeholder="name@brewcrate.coffee"
                    {...register('email')}
                    error={errors.email?.message}
                    className="pl-9"
                  />
                  <Mail className="absolute left-3 top-2.5 h-4 w-4 text-stone-400" />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-stone-600">
                    Password
                  </label>
                </div>
                <div className="relative">
                  <Input
                    type="password"
                    placeholder="••••••••••••"
                    {...register('password')}
                    error={errors.password?.message}
                    className="pl-9"
                  />
                  <Lock className="absolute left-3 top-2.5 h-4 w-4 text-stone-400" />
                </div>
              </div>

              <Button type="submit" className="w-full" disabled={isLoading}>
                {isLoading ? 'Signing in...' : 'Sign in'}
              </Button>
            </form>

            {/* Demo Quick-Fill Roles */}
            <div className="mt-6 pt-5 border-t border-stone-200">
              <p className="text-xs font-semibold text-stone-500 uppercase tracking-wider text-center mb-3">
                Quick-Fill Demo Role Credentials
              </p>
              <div className="grid grid-cols-3 gap-2">
                {DEMO_ACCOUNTS.map((acc) => (
                  <button
                    key={acc.role}
                    type="button"
                    onClick={() => fillDemo(acc.email)}
                    className="text-xs font-medium py-1.5 px-2 rounded-md border border-stone-200 hover:border-amber-700/50 hover:bg-amber-50 text-stone-700 transition"
                  >
                    {acc.name}
                  </button>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
