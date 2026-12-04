// Finance-console auth bridge: re-exports the console-scoping helper and the
// permission tiers so the finance routes resolve both from one import.
export { consoleFor, financeDeptId } from "@/lib/console";
export { permsFor, ADMIN_LEVELS } from "@/lib/perms";
export type { Perms, AdminLevel } from "@/lib/perms";
