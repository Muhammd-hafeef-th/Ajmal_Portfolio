import "server-only";
import { redirect } from "next/navigation";
import { auth } from "@/auth";

/** For admin pages: redirects to the login page when there is no session. */
export async function requireAdminPage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/admin/login");
  return session;
}

/** For server actions and route handlers: throws when there is no session. */
export async function requireAdmin() {
  const session = await auth();
  if (!session?.user?.id) throw new Error("Unauthorized");
  return session;
}
