import type { ReactNode } from 'react'
import { redirect } from 'next/navigation'
import { auth } from '@/lib/auth'

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const session = await auth()
  if (!session) redirect('/api/auth/signin')

  return (
    <div className="admin-layout">
      <nav className="admin-nav">
        <a href="/admin">Dashboard</a>
        <a href="/admin/submission">Find submission</a>
        <a href="/admin/kill-switch">Kill switch</a>
        <a href="/admin/analytics">Analytics</a>
        <a href="/api/auth/signout">Sign out</a>
      </nav>
      <main className="admin-main">{children}</main>
    </div>
  )
}
