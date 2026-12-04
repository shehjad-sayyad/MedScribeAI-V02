"use client";

import { useEffect } from "react";

export function DraftGuard() {
  useEffect(() => {
    const form = document.querySelector<HTMLFormElement>(
      "[data-clinical-draft]",
    );
    if (!form) return;
    let dirty = false;
    const mark = () => {
      dirty = true;
    };
    const submitted = () => {
      dirty = false;
    };
    const unload = (event: BeforeUnloadEvent) => {
      if (dirty) event.preventDefault();
    };
    const leave = (event: MouseEvent) => {
      if (
        !dirty ||
        event.defaultPrevented ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      )
        return;
      const link = (event.target as Element | null)?.closest?.("a[href]");
      if (
        link &&
        link.getAttribute("target") !== "_blank" &&
        !window.confirm("Leave this encounter with unsaved changes?")
      ) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    form.addEventListener("input", mark);
    form.addEventListener("submit", submitted);
    window.addEventListener("beforeunload", unload);
    document.addEventListener("click", leave, true);
    return () => {
      form.removeEventListener("input", mark);
      form.removeEventListener("submit", submitted);
      window.removeEventListener("beforeunload", unload);
      document.removeEventListener("click", leave, true);
    };
  }, []);
  return null;
}
