import { redirect } from "next/navigation";
import { getFullUser } from "@/lib/db";
import { getSession } from "@/lib/auth";
import FirstPasswordClient from "./FirstPasswordClient";

export const metadata = { title: "Set your password — CivicData" };

export default async function FirstPasswordPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  const me = await getFullUser(session);
  if (!me || !me.active) redirect("/login");
  if (!me.mustChangePassword) redirect("/");
  return <FirstPasswordClient fullName={me.fullName} username={me.username} />;
}
