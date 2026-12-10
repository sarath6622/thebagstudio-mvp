/** User roles (plain strings, D-060). Safe for client components. */
export const ROLE_LABEL: Record<string, string> = { CUSTOMER: "Customer", ADMIN: "Admin", OWNER: "Owner" };

/** Admins and the owner can open the admin panel; only the owner manages admins. */
export const isAdminRole = (role: string | null | undefined) => role === "ADMIN" || role === "OWNER";
