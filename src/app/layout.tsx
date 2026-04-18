import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import './globals.css'

export const metadata: Metadata = {
  title: 'FKEM',
  description: 'Something happened. Release it.',
  openGraph: {
    title: 'FKEM',
    description: 'Something happened. Release it.',
    siteName: 'FKEM',
  },
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}
