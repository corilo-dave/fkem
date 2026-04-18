import { auth } from '@/lib/auth'
import { NextResponse } from 'next/server'

export default auth((req) => {
  // Protect all /admin routes — redirect unauthenticated users to sign-in
  if (req.nextUrl.pathname.startsWith('/admin') && !req.auth) {
    const signInUrl = new URL('/api/auth/signin', req.url)
    signInUrl.searchParams.set('callbackUrl', req.url)
    return NextResponse.redirect(signInUrl)
  }

  // Admin sessions bypass all user-facing rate limits (§4.5)
  // The rate-limit functions check for this header injected here
  if (req.nextUrl.pathname.startsWith('/api') && req.auth) {
    const res = NextResponse.next()
    res.headers.set('x-admin-session', '1')
    return res
  }
})

export const config = {
  matcher: ['/admin/:path*', '/api/:path*'],
}
