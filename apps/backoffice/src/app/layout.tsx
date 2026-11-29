import type { Metadata } from 'next';
// Self-hosted fonts (refresh-backoffice-ui design D2): no build-time or runtime call to Google.
import '@fontsource-variable/manrope';
import '@fontsource-variable/bricolage-grotesque';
import '@fontsource-variable/jetbrains-mono';
import './globals.css';

export const metadata: Metadata = {
  title: 'Lending Ops · Whitebank Lending',
  description: 'Staff console for loan origination, decisioning and booking (MVP).',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-cloud text-slate-600 antialiased">{children}</body>
    </html>
  );
}
