import type { ReactNode } from "react";
import { ShieldCheck } from "lucide-react";

export function AccountPanel({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <section className="wrap py-10 sm:py-16">
      <div className="brand-panel mx-auto grid max-w-4xl overflow-hidden md:grid-cols-[0.85fr_1fr]">
        <div className="brand-night hidden flex-col justify-between gap-10 p-10 md:flex">
          <div>
            <ShieldCheck className="text-emerald-200" aria-hidden="true" />
            <p className="mt-6 text-3xl font-semibold tracking-tight">
              One account for your care workspace
            </p>
            <p className="mt-3 text-sm leading-6 text-slate-200">
              Access depends on your verified role and organization. Patients
              can see records released to their account.
            </p>
          </div>
          <p className="text-sm text-emerald-200">
            Academic prototype · Synthetic data only
          </p>
        </div>
        <div className="p-6 sm:p-10">
          <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            {description}
          </p>
          {children}
        </div>
      </div>
    </section>
  );
}
