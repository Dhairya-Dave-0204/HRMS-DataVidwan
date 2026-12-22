import { UserRound } from "lucide-react";
import styles from "@/shared/components/PageLoadingFallback/PageLoadingFallback.module.css";

export default function PageLoadingFallback() {
  return (
    <div
      role="status"
      className="flex min-h-screen flex-col items-center justify-center bg-background"
    >
      <div aria-hidden="true" className={styles.badge}>
        <div className="relative flex h-20 w-16 flex-col items-center rounded-xl border border-border bg-surface shadow-sm">
          <div className="h-4 w-full rounded-t-xl bg-primary" />
          <div className="absolute -top-2 h-5 w-2 rounded-full bg-secondary ring-2 ring-surface" />
          <div className="mt-2 grid size-7 place-items-center rounded-full bg-accent-background text-primary">
            <UserRound size={18} />
          </div>
          <div className="mt-1.5 h-1 w-7 rounded-full bg-primary/30" />
          <div className="mt-1 h-1 w-4 rounded-full bg-border" />
          <svg
            viewBox="0 0 24 24"
            className="absolute -right-2 -bottom-1 size-6 rounded-full bg-secondary text-white ring-2 ring-surface"
          >
            <path
              className={styles.check}
              d="m6 12 4 4 8-8"
              pathLength="1"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>
      </div>
      <p className="mt-6 text-sm font-medium text-text-primary">
        Loading workspace
      </p>
    </div>
  );
}
