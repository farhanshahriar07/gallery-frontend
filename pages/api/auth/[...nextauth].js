import NextAuth from 'next-auth';
import GoogleProvider from 'next-auth/providers/google';
import axios from 'axios';

export default NextAuth({
  providers: [
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    }),
  ],
  secret: process.env.NEXTAUTH_SECRET,
  callbacks: {
    async jwt({ token, user, account }) {
      // This callback is called when a JWT is created (i.e., on sign in).
      // We want to exchange the Google user info for our Django API token.

      // `account` is only available on the first sign-in
      if (account && user) {
        try {
          // Make a POST request to our Django backend
          const response = await axios.post(
            `${process.env.NEXT_PUBLIC_API_URL}/api/auth/google/`,
            {
              email: user.email,
              // Get full name and split it
              given_name: user.name?.split(' ')[0] || '',
              family_name: user.name?.split(' ').slice(1).join(' ') || '',
            }
          );

          // Save our custom Django token into the NextAuth token
          token.djangoToken = response.data.token;
          token.userEmail = user.email; // Keep email for reference
          
        } catch (error) {
          console.error("Error exchanging token with Django", error.response?.data || error.message);
          // Return an error or null to indicate failure
          return null; 
        }
      }
      return token;
    },

    async session({ session, token }) {
      // This makes the Django token available on the client-side session object
      session.djangoToken = token.djangoToken;
      session.user.email = token.userEmail;
      return session;
    },
  },
});
