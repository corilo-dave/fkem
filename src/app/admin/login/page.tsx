import { signIn } from '@/lib/auth'

export default function LoginPage() {
  return (
    <div style={{ maxWidth: 400, margin: '80px auto', textAlign: 'center' }}>
      <h1>FKEM Admin</h1>
      <form
        action={async () => {
          'use server'
          await signIn('microsoft-entra-id')
        }}
      >
        <button type="submit">Sign in with Microsoft</button>
      </form>
    </div>
  )
}
