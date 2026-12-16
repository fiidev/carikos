import { AlertCircle, CheckCircle2 } from "lucide-react";
import { errorMessage, noticeMessage } from "@/lib/messages";

export function FlashMessage({ error, notice }: { error?: string; notice?: string }) {
  const errorText = errorMessage(error);
  const noticeText = noticeMessage(notice);
  if (!errorText && !noticeText) {
    return null;
  }
  return (
    <div className="space-y-2" aria-live="polite">
      {errorText ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-lg border border-destructive/30 bg-destructive/8 px-4 py-3 text-sm text-destructive"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p>{errorText}</p>
        </div>
      ) : null}
      {noticeText ? (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-lg border border-primary/25 bg-secondary px-4 py-3 text-sm text-foreground"
        >
          <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
          <p>{noticeText}</p>
        </div>
      ) : null}
    </div>
  );
}
