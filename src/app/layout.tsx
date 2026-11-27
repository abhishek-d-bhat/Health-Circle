import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Health-Circle | Hospital Management & Care Continuity Platform',
  description:
    'Hospital-focused clinical consultation, e-prescribing, pharmacy inventory, and supply chain continuity platform.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-50 text-slate-900">
        {children}
      </body>
    </html>
  );
}
