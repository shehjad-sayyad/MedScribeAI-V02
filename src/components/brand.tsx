import Image from "next/image";
import Link from "next/link";

export function Brand({
  compact = false,
  mode = "light",
  size = "regular",
}: {
  compact?: boolean;
  mode?: "light" | "dark";
  size?: "small" | "regular";
} = {}) {
  const pixels = size === "small" ? 28 : 36;
  return (
    <Link
      href="/"
      aria-label="MedScribeAI"
      className={`inline-flex items-center gap-2.5 font-bold tracking-tight ${size === "small" ? "text-base" : "text-xl"} ${mode === "dark" ? "text-white" : "text-foreground"}`}
    >
      <Image
        src={
          mode === "dark"
            ? "/branding/medscribeai-compact.svg"
            : "/branding/medscribeai-symbol.svg"
        }
        width={pixels}
        height={pixels}
        alt=""
        unoptimized
      />
      {!compact && (
        <span>
          MedScribe
          <span className={mode === "dark" ? "text-cyan-300" : "text-primary"}>
            AI
          </span>
        </span>
      )}
    </Link>
  );
}
