import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'WhiteBank Lending',
  description: 'Staff console for loan origination, decisioning and booking (MVP).',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">{children}</body>
    </html>
  );
}
