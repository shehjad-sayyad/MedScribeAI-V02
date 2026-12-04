"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

export function QueueRefresh({ automatic }: { automatic: boolean }) {
  const router = useRouter();
  useEffect(() => {
    if (!automatic) return;
    const timer = window.setInterval(() => {
      if (
        document.visibilityState === "visible" &&
        !document.activeElement?.closest("form")
      )
        router.refresh();
    }, 20000);
    return () => window.clearInterval(timer);
  }, [automatic, router]);

  return (
    <Button type="button" variant="outline" onClick={() => router.refresh()}>
      Refresh queue
    </Button>
  );
}
