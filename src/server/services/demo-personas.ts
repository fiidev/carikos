import { fail, ok, type ActionResult } from "@/lib/errors/result";
import type { SelectPersonaInput } from "@/lib/validation/persona";
import {
  findPersonaRowById,
  listPersonaRows,
  type PersonaRow,
} from "@/server/repositories/demo-personas";
import type { UserRole, VerificationStatus } from "@/server/db/schema";

export type DemoPersona = {
  id: string;
  displayName: string;
  email: string | null;
  phone: string | null;
  role: UserRole;
  createdAt: Date;
  tenant: {
    dateOfBirth: string;
    schoolName: string | null;
    guardianUserId: string | null;
    guardianName: string | null;
  } | null;
  owner: {
    verificationStatus: VerificationStatus;
    bankAccountName: string;
    bankName: string | null;
  } | null;
};

function toDemoPersona(row: PersonaRow, namesById: Map<string, string>): DemoPersona {
  return {
    id: row.id,
    displayName: row.displayName,
    email: row.email,
    phone: row.phone,
    role: row.role,
    createdAt: row.createdAt,
    tenant:
      row.tenantDateOfBirth !== null
        ? {
            dateOfBirth: row.tenantDateOfBirth,
            schoolName: row.tenantSchoolName,
            guardianUserId: row.tenantGuardianUserId,
            guardianName: row.tenantGuardianUserId
              ? (namesById.get(row.tenantGuardianUserId) ?? null)
              : null,
          }
        : null,
    owner:
      row.ownerBankAccountName !== null && row.ownerVerificationStatus !== null
        ? {
            verificationStatus: row.ownerVerificationStatus,
            bankAccountName: row.ownerBankAccountName,
            bankName: row.ownerBankName,
          }
        : null,
  };
}

export async function listDemoPersonas(): Promise<DemoPersona[]> {
  const rows = await listPersonaRows();
  const namesById = new Map(rows.map((row) => [row.id, row.displayName] as const));
  return rows.map((row) => toDemoPersona(row, namesById));
}

export async function selectDemoPersona(
  input: SelectPersonaInput,
): Promise<ActionResult<DemoPersona>> {
  const row = await findPersonaRowById(input.personaId);
  if (!row) {
    return fail("NOT_FOUND", "Persona demo tidak ditemukan.");
  }

  const namesById = new Map<string, string>();
  if (row.tenantGuardianUserId) {
    const guardian = await findPersonaRowById(row.tenantGuardianUserId);
    if (guardian) {
      namesById.set(guardian.id, guardian.displayName);
    }
  }

  return ok(toDemoPersona(row, namesById));
}
