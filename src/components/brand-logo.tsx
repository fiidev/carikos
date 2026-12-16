import { cn } from "cn";

export function BrandLogo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <span
        className="inline-flex size-8 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground"
        aria-hidden="true"
      >
        <svg viewBox="0 0 24 24" className="size-4" fill="none">
          <path
            d="M3.5 11L12 3.75L20.5 11V19.25C20.5 19.9404 19.9404 20.5 19.25 20.5H4.75C4.05964 20.5 3.5 19.9404 3.5 19.25V11Z"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <circle cx="12" cy="14" r="2.6" stroke="#86EFAC" strokeWidth="2" />
        </svg>
      </span>
      <span className="text-lg font-semibold tracking-tight text-foreground">CariKos</span>
    </span>
  );
}
