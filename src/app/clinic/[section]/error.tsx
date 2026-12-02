"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function ClinicError({ reset }: { reset: () => void }) {
  return (
    <section className="wrap min-h-[50vh] space-y-4 py-10">
      <h1 className="text-2xl font-bold">Clinic workspace unavailable</h1>
      <p role="alert">
        The request could not be completed. Check the form values or try again.
      </p>
      <div className="flex flex-wrap items-center gap-4">
        <Button onClick={reset}>Try again</Button>
        <Link className="text-primary underline" href="/workspace">
          Account workspace
        </Link>
      </div>
    </section>
  );
}
