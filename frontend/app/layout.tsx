import type { Metadata } from 'next';
import './globals.css';
import LenisProvider from '@/components/providers/LenisProvider';
import Cursor from '@/components/providers/Cursor';
import AppShell from '@/components/layout/AppShell';

export const metadata: Metadata = {
  title: 'Attribution IQ | Multi-Touch Marketing Attribution',
  description:
    'Marketing intelligence platform with Markov and Shapley-style attribution, ROAS and funnel analytics.',
};

export default function RootLayout(props: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body className="bg-background text-foreground antialiased">
        <LenisProvider>
          <Cursor />
          <AppShell>{props.children}</AppShell>
        </LenisProvider>
      </body>
    </html>
  );
}
