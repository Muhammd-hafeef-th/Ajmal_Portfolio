"use server";

import { AuthError } from "next-auth";
import { signIn, signOut } from "@/auth";

export async function login(_prev: string | null, formData: FormData): Promise<string | null> {
  try {
    await signIn("credentials", {
      email: String(formData.get("email") ?? ""),
      password: String(formData.get("password") ?? ""),
      redirectTo: "/admin",
    });
    return null;
  } catch (err) {
    if (err instanceof AuthError) {
      // Slow down repeated guesses.
      await new Promise((r) => setTimeout(r, 600));
      return "Incorrect email or password.";
    }
    throw err; // redirect after a successful sign-in
  }
}

export async function logout() {
  await signOut({ redirectTo: "/admin/login" });
}
