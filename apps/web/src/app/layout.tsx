import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'BrewCrate ERP/CRM | B2B Specialty Coffee Wholesaler',
  description: 'Enterprise ERP and CRM built for specialty coffee roasters and wholesalers',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-stone-50 text-stone-900 antialiased">
        {children}
      </body>
    </html>
  );
}
