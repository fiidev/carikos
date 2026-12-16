export type ActorRef = {
  id: string;
  role: string;
  type?: "TENANT" | "OWNER" | "GUARDIAN" | "ADMIN" | "SYSTEM";
};

export function isStaff(actor: ActorRef): boolean {
  return actor.role === "ADMIN";
}
