import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Lock } from "lucide-react";
import { LogoMark } from "@/components/navigation/LogoMark";
import { LoginForm } from "@/components/crm/LoginForm";
import { getSession, isAdminConfigured } from "@/lib/crm/auth/session";

export const metadata: Metadata = { title: "Sign in" };
export const dynamic = "force-dynamic";

/** Only same-site admin paths are allowed as a post-login destination (no open redirects). */
function safeNext(next: unknown) {
  return typeof next === "string" && /^\/admin(\/[\w\-/?=&%.]*)?$/.test(next) && !next.startsWith("//") ? next : "/admin/crm";
}

export default async function LoginPage({ searchParams }: { searchParams: { next?: string } }) {
  const next = safeNext(searchParams.next);
  if (await getSession().catch(() => null)) redirect(next);
  const configured = isAdminConfigured();

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-ivory px-4 py-16">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-1/3 h-[520px] w-[520px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgba(180,154,114,0.22),transparent_65%)]"
      />
      <div className="relative w-full max-w-[420px]">
        <div className="mb-8 flex flex-col items-center text-center">
          <LogoMark size={40} className="text-ink" />
          <h1 className="mt-4 text-[38px] leading-none">
            Ellora <span className="italic text-accent-dark">CRM</span>
          </h1>
          <p className="mt-3 text-[14px] text-muted">Private area. Sign in to manage contacts and leads.</p>
        </div>

        <div className="rounded-xl border border-line bg-white p-7 shadow-lift sm:p-8">
          {configured ? (
            <LoginForm next={next} />
          ) : (
            <div className="text-[14px] leading-relaxed text-ink">
              <p className="flex items-center gap-2 font-medium">
                <Lock size={16} className="text-accent-dark" aria-hidden="true" /> Admin login is not set up yet
              </p>
              <p className="mt-3 text-muted">
                There is no default password. On your computer, in the project folder, run{" "}
                <code className="rounded bg-ivory px-1.5 py-0.5 text-[13px] text-ink">npm run crm:setup</code>, choose your
                password, then copy the <code className="text-[13px]">CRM_*</code> values to the server&apos;s environment
                variables. See the README section &ldquo;CRM admin login&rdquo;.
              </p>
            </div>
          )}
        </div>

        <p className="mt-6 text-center text-[13px] text-muted">
          <a href="/" className="underline-offset-4 hover:text-ink hover:underline">
            ← Back to the website
          </a>
        </p>
      </div>
    </div>
  );
}
