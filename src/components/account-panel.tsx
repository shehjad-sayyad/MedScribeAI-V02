import type { ReactNode } from "react";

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
    <section className="wrap py-12 sm:py-20">
      <div className="mx-auto max-w-md rounded-xl border border-border bg-white p-6 sm:p-8">
        <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          {description}
        </p>
        {children}
      </div>
    </section>
  );
}
