import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { UserModel } from "@/lib/models";

const credentialsSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(200),
  password: z.string().min(1).max(200),
});

// A valid bcrypt hash used to keep timing similar when the user does not exist.
const DUMMY_HASH = "$2b$12$lhqPv9LG9FyyvAqrmD4/Ru4Lo2viuCmqiEfZCQ/XF/mGjIso.73h6";

class InvalidLogin extends CredentialsSignin {
  code = "invalid";
}

/**
 * The first login can bootstrap the admin account from ADMIN_EMAIL and
 * ADMIN_PASSWORD when no user exists yet. After that, only the database
 * password is accepted (it can be changed in Settings).
 */
async function bootstrapAdmin(email: string, password: string) {
  const envEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const envPassword = process.env.ADMIN_PASSWORD;
  if (!envEmail || !envPassword || envPassword.length < 10) return null;
  if ((await UserModel.estimatedDocumentCount()) > 0) return null;
  if (email !== envEmail || password !== envPassword) return null;
  return UserModel.create({ email, passwordHash: await bcrypt.hash(password, 12) });
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  trustHost: true,
  session: { strategy: "jwt", maxAge: 60 * 60 * 24 * 7 },
  pages: { signIn: "/admin/login" },
  logger: {
    // A wrong password is expected behaviour, not a server error.
    error(error) {
      if (error.name === "CredentialsSignin" || error.name === "InvalidLogin") return;
      console.error(error);
    },
  },
  providers: [
    Credentials({
      credentials: { email: {}, password: {} },
      async authorize(raw) {
        const parsed = credentialsSchema.safeParse(raw);
        if (!parsed.success) throw new InvalidLogin();
        const { email, password } = parsed.data;
        await connectDB();
        const user = await UserModel.findOne({ email }).lean();
        if (!user) {
          const created = await bootstrapAdmin(email, password);
          if (created) return { id: String(created._id), email: created.email };
        }
        const ok = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
        if (!user || !ok) throw new InvalidLogin();
        return { id: String(user._id), email: user.email };
      },
    }),
  ],
  callbacks: {
    jwt({ token, user }) {
      if (user?.id) token.uid = user.id;
      return token;
    },
    session({ session, token }) {
      if (session.user && typeof token.uid === "string") session.user.id = token.uid;
      return session;
    },
  },
});
