import { Brand } from "@/components/brand";
import Link from "next/link";
import type { ReactNode } from "react";
import { requirePlatform } from "@/lib/supabase/require-platform";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Platform administration",
  robots: { index: false },
};

const links = [
  ["/platform/dashboard", "Dashboard"],
  ["/platform/organizations", "Organizations"],
  ["/platform/plans", "Plans"],
  ["/platform/users", "Users"],
  ["/platform/inquiries", "Inquiries"],
  ["/platform/billing", "Billing"],
  ["/platform/subscriptions", "Subscriptions"],
  ["/platform/audit", "Audit log"],
];

export default async function Layout({ children }: { children: ReactNode }) {
  await requirePlatform();
  return (
    <div className="wrap grid min-h-[62vh] gap-8 py-8 sm:grid-cols-[11rem_minmax(0,1fr)] sm:py-12">
      <aside className="brand-panel self-start space-y-4 p-4">
        <Brand size="small" />
        <p className="font-semibold">Platform</p>
        <nav
          aria-label="Platform navigation"
          className="flex flex-wrap gap-1 text-sm sm:flex-col"
        >
          {links.map(([href, label]) => (
            <Link
              className="block rounded-md px-3 py-2 font-medium text-primary hover:bg-emerald-50"
              href={href}
              key={href}
            >
              {label}
            </Link>
          ))}
          <Link
            className="block text-muted-foreground hover:underline"
            href="/workspace"
          >
            Account workspace
          </Link>
        </nav>
      </aside>
      <div>{children}</div>
    </div>
  );
}
