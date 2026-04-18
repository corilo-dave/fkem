import NextAuth from 'next-auth'
import MicrosoftEntraId from 'next-auth/providers/microsoft-entra-id'

export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [
    MicrosoftEntraId({
      clientId: process.env.AUTH_MICROSOFT_ENTRA_ID_ID ?? '',
      clientSecret: process.env.AUTH_MICROSOFT_ENTRA_ID_SECRET ?? '',
      issuer: process.env.AUTH_MICROSOFT_ENTRA_ID_ISSUER ?? '',
    }),
  ],
  pages: {
    signIn: '/admin/login',
  },
})
