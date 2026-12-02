import Link from "next/link";

export function Brand() {
  return (
    <Link
      href="/"
      className="inline-flex items-center gap-2.5 text-xl font-bold tracking-tight"
    >
      <svg
        width="34"
        height="34"
        viewBox="0 0 34 34"
        fill="none"
        aria-hidden="true"
      >
        <rect width="34" height="34" rx="9" fill="#2563EB" />
        <path
          d="M6 17h6l3-7 4 14 3-7h6"
          stroke="white"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span>
        MedScribe<span className="text-primary">AI</span>
      </span>
    </Link>
  );
}
