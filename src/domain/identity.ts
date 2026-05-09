export interface UserBinding {
  wecomUserId: string;
  openclawUserId: string;
  bindStatus: "active" | "disabled";
}

export interface IdentityRepository {
  findActiveBindingByWecomUserId(wecomUserId: string): Promise<UserBinding | null>;
}

export type IdentityResolution =
  | { status: "bound"; wecomUserId: string; openclawUserId: string }
  | { status: "requires_binding"; wecomUserId: string };

export async function resolveIdentity(
  repo: IdentityRepository,
  wecomUserId: string
): Promise<IdentityResolution> {
  const binding = await repo.findActiveBindingByWecomUserId(wecomUserId);

  if (!binding || binding.bindStatus !== "active") {
    return { status: "requires_binding", wecomUserId };
  }

  return {
    status: "bound",
    wecomUserId,
    openclawUserId: binding.openclawUserId
  };
}
