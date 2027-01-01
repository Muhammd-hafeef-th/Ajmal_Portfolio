import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { LoginForm } from "@/components/admin/login-form";

export const metadata = { title: "Sign in" };

export default async function LoginPage() {
  const session = await auth();
  if (session?.user?.id) redirect("/admin");
  return (
    <main className="frame flex min-h-svh flex-col py-8">
      <Link href="/" className="text-[13px] font-medium tracking-[0.12em]">
        ← Website
      </Link>
      <div className="mx-auto my-auto w-full max-w-sm py-16">
        <h1 className="heading text-[44px]">Sign in.</h1>
        <p className="mb-10 mt-3 text-[13px] text-mute">Manage projects, profile and website settings.</p>
        <LoginForm />
      </div>
    </main>
  );
}
