import { PageTitle } from "@/components/admin/page-title";
import { ProfileForm } from "@/components/admin/profile-form";
import { requireAdminPage } from "@/lib/auth-guard";
import { adminProfile } from "@/lib/admin-data";

export const metadata = { title: "Profile" };

export default async function ProfilePage() {
  await requireAdminPage();
  const profile = await adminProfile();
  return (
    <>
      <PageTitle title="Profile" description="Everything shown on the About and Contact pages." />
      <ProfileForm profile={profile} />
    </>
  );
}
