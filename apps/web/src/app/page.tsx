'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { restoreSession } from '@/lib/api-client';

export default function HomePage() {
  const router = useRouter();

  useEffect(() => {
    let mounted = true;
    restoreSession().then((session) => {
      if (!mounted) return;
      if (session) {
        router.replace('/dashboard');
      } else {
        router.replace('/login');
      }
    });

    return () => {
      mounted = false;
    };
  }, [router]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-stone-100">
      <div className="flex flex-col items-center gap-3">
        <div className="w-10 h-10 border-4 border-amber-800 border-t-transparent rounded-full animate-spin" />
        <p className="text-sm text-stone-600 font-medium">Loading BrewCrate ERP/CRM...</p>
      </div>
    </div>
  );
}
