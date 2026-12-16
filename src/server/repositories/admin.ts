import { getDb, type Database } from "@/server/db";
import {
  bookings,
  disputes,
  escrowEntries,
  listings,
  ownerProfiles,
  tenantProfiles,
  users,
  type BookingStatus,
  type DisputeStatus,
  type UserRole,
} from "@/server/db/schema";

export type AdminOverview = {
  userCounts: Record<UserRole, number>;
  userTotal: number;
  listingTotal: number;
  activeListingCount: number;
  importedListingCount: number;
  ownerListingCount: number;
  fictionalListingCount: number;
  verifiedListingCount: number;
  bookingTotal: number;
  bookingStatusCounts: Record<string, number>;
  disputeTotal: number;
  openDisputeCount: number;
  disputeStatusCounts: Record<string, number>;
  heldTotal: number;
  releasedTotal: number;
  refundedTotal: number;
};

export async function getAdminOverview(db: Database = getDb()): Promise<AdminOverview> {
  const [userRows, listingRows, bookingRows, disputeRows, ledgerRows] = await Promise.all([
    db.select({ role: users.role }).from(users),
    db
      .select({
        source: listings.source,
        isActive: listings.isActive,
        verificationStatus: listings.verificationStatus,
      })
      .from(listings),
    db.select({ status: bookings.status }).from(bookings),
    db.select({ status: disputes.status }).from(disputes),
    db
      .select({
        type: escrowEntries.type,
        amount: escrowEntries.amount,
        direction: escrowEntries.direction,
      })
      .from(escrowEntries),
  ]);

  const userCounts: Record<UserRole, number> = { TENANT: 0, OWNER: 0, ADMIN: 0, GUARDIAN: 0 };
  for (const row of userRows) userCounts[row.role] += 1;

  const bookingStatusCounts: Record<string, number> = {};
  for (const row of bookingRows) bookingStatusCounts[row.status] = (bookingStatusCounts[row.status] ?? 0) + 1;

  const disputeStatusCounts: Record<string, number> = {};
  for (const row of disputeRows) disputeStatusCounts[row.status] = (disputeStatusCounts[row.status] ?? 0) + 1;

  let heldTotal = 0;
  let releasedTotal = 0;
  let refundedTotal = 0;
  for (const entry of ledgerRows) {
    if (entry.direction === "IN") heldTotal += entry.amount;
    else heldTotal -= entry.amount;
    if (entry.type === "RELEASE" && entry.direction === "OUT") releasedTotal += entry.amount;
    if (entry.type === "REFUND" && entry.direction === "OUT") refundedTotal += entry.amount;
  }

  return {
    userCounts,
    userTotal: userRows.length,
    listingTotal: listingRows.length,
    activeListingCount: listingRows.filter((row) => row.isActive).length,
    importedListingCount: listingRows.filter((row) => row.source.startsWith("IMPORTED_")).length,
    ownerListingCount: listingRows.filter((row) => row.source === "OWNER_CREATED").length,
    fictionalListingCount: listingRows.filter((row) => row.source === "FICTIONAL_SEED").length,
    verifiedListingCount: listingRows.filter((row) => row.verificationStatus === "VERIFIED").length,
    bookingTotal: bookingRows.length,
    bookingStatusCounts,
    disputeTotal: disputeRows.length,
    openDisputeCount: disputeRows.filter((row) => row.status === "OPEN" || row.status === "UNDER_REVIEW").length,
    disputeStatusCounts,
    heldTotal,
    releasedTotal,
    refundedTotal,
  };
}

export async function getPublicListingStats(db: Database = getDb()): Promise<{
  activeCount: number;
  fictionalCount: number;
  importedCount: number;
  ownerCount: number;
}> {
  const rows = await db.select({ source: listings.source, isActive: listings.isActive }).from(listings);
  const active = rows.filter((row) => row.isActive);
  return {
    activeCount: active.length,
    fictionalCount: active.filter((row) => row.source === "FICTIONAL_SEED").length,
    importedCount: active.filter((row) => row.source.startsWith("IMPORTED_")).length,
    ownerCount: active.filter((row) => row.source === "OWNER_CREATED").length,
  };
}

export type AdminUserRow = {
  id: string;
  displayName: string;
  email: string | null;
  phone: string | null;
  role: UserRole;
  createdAt: Date;
  schoolName: string | null;
  dateOfBirth: string | null;
  guardianName: string | null;
  ownerVerificationStatus: string | null;
  bankName: string | null;
};

export async function listUsersForAdmin(db: Database = getDb()): Promise<AdminUserRow[]> {
  const [userRows, tenantRows, ownerRows] = await Promise.all([
    db
      .select({
        id: users.id,
        displayName: users.displayName,
        email: users.email,
        phone: users.phone,
        role: users.role,
        createdAt: users.createdAt,
      })
      .from(users),
    db
      .select({
        userId: tenantProfiles.userId,
        schoolName: tenantProfiles.schoolName,
        dateOfBirth: tenantProfiles.dateOfBirth,
      })
      .from(tenantProfiles),
    db
      .select({
        userId: ownerProfiles.userId,
        verificationStatus: ownerProfiles.verificationStatus,
        bankName: ownerProfiles.bankName,
      })
      .from(ownerProfiles),
  ]);
  const tenantByUser = new Map(tenantRows.map((row) => [row.userId, row] as const));
  const ownerByUser = new Map(ownerRows.map((row) => [row.userId, row] as const));
  const nameById = new Map(userRows.map((row) => [row.id, row.displayName] as const));
  const guardianRows = await db
    .select({ userId: tenantProfiles.userId, guardianUserId: tenantProfiles.guardianUserId })
    .from(tenantProfiles);
  const guardianByTenant = new Map(guardianRows.map((row) => [row.userId, row.guardianUserId] as const));
  const roleOrder: Record<UserRole, number> = { ADMIN: 0, GUARDIAN: 1, OWNER: 2, TENANT: 3 };
  return userRows
    .map((row) => {
      const tenant = tenantByUser.get(row.id);
      const owner = ownerByUser.get(row.id);
      const guardianUserId = guardianByTenant.get(row.id) ?? null;
      return {
        ...row,
        schoolName: tenant?.schoolName ?? null,
        dateOfBirth: tenant?.dateOfBirth ?? null,
        guardianName: guardianUserId ? (nameById.get(guardianUserId) ?? null) : null,
        ownerVerificationStatus: owner?.verificationStatus ?? null,
        bankName: owner?.bankName ?? null,
      };
    })
    .sort((a, b) => roleOrder[a.role] - roleOrder[b.role] || a.displayName.localeCompare(b.displayName));
}

export type { BookingStatus, DisputeStatus };
