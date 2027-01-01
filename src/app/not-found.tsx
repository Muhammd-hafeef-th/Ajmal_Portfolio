import Link from "next/link";
import { ArrowUpRight } from "@/components/site/icons";

export default function NotFound() {
  return (
    <main className="frame flex min-h-svh flex-col justify-between py-8">
      <Link href="/" className="text-[13px] font-medium tracking-[0.12em]">
        Home
      </Link>
      <div>
        <p className="meta text-mute">404</p>
        <h1 className="display mt-4 text-[18vw] md:text-[10.4vw]">Not found.</h1>
      </div>
      <Link href="/projects" className="link-static w-fit text-[14px]">
        View projects <ArrowUpRight size={11} className="inline-block" />
      </Link>
    </main>
  );
}
