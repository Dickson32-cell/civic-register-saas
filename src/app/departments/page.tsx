import { redirect } from "next/navigation";
import { getFullUser } from "@/lib/db";
import { getSession } from "@/lib/auth";

// /departments merged into the single Staff & units console.
export const metadata = { title: "Staff & units — CivicData" };

export default async function DepartmentsRedirect() {
  const session = await getSession();
  if (!session) redirect("/login");
  const me = await getFullUser(session);
  if (!me || me.active === false) redirect("/login");
  if (me.mustChangePassword) redirect("/first-password");
  redirect("/admin/users");
}
