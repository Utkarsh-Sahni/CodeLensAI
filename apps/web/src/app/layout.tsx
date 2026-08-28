import type { Metadata } from 'next';
import type React from 'react';
import '../styles/globals.css';

export const metadata: Metadata = {
  title: 'CodeLens AI',
  description: 'AI-powered code analysis platform',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
