import { Badge } from "@/components/ui/badge";
import {
  BOOKING_STATUS_LABELS,
  SOURCE_LABELS,
  VERIFICATION_LABELS,
} from "@/lib/format";
import type { BookingStatus, ListingSource, VerificationStatus } from "@/server/db/schema";

type BadgeVariant = "default" | "secondary" | "destructive" | "outline";

const BOOKING_VARIANTS: Record<BookingStatus, BadgeVariant> = {
  PENDING_GUARDIAN: "outline",
  PENDING_OWNER: "outline",
  PENDING_PAYMENT: "default",
  CONFIRMED: "default",
  WAITING_MOVE_IN: "secondary",
  CHECKED_IN: "secondary",
  DISPUTED: "destructive",
  COMPLETED: "secondary",
  CANCELLED: "outline",
  REFUNDED: "secondary",
  REJECTED: "destructive",
  EXPIRED: "outline",
};

export function BookingStatusBadge({ status }: { status: BookingStatus }) {
  return <Badge variant={BOOKING_VARIANTS[status]}>{BOOKING_STATUS_LABELS[status]}</Badge>;
}

export function VerificationBadge({ status }: { status: VerificationStatus }) {
  const variant: BadgeVariant =
    status === "VERIFIED" ? "default" : status === "REJECTED" ? "destructive" : "outline";
  return <Badge variant={variant}>{VERIFICATION_LABELS[status]}</Badge>;
}

export function SourceBadge({ source }: { source: ListingSource }) {
  const variant: BadgeVariant = source === "FICTIONAL_SEED" ? "secondary" : source === "OWNER_CREATED" ? "default" : "outline";
  return <Badge variant={variant}>{SOURCE_LABELS[source]}</Badge>;
}
