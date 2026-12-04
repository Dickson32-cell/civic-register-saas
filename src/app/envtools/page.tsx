import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { sTid, getSession } from "@/lib/auth";
import { getFullUser } from "@/lib/db";
import EnvClient from "./EnvClient";
import TopBar from "../TopBar";

export const metadata: Metadata = {
  title: "Environmental services — CivicData",
};

export default async function EnvPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  const me = await getFullUser(session);
  if (!me || !me.active) redirect("/login");
  if (me.mustChangePassword) redirect("/first-password");

  // The Finance department works in the Finance console — Environmental
  // records are not part of that department. Send its people there instead.
  if (me.departmentId) {
    const own = await prisma.department.findUnique({
      where: { id: me.departmentId },
      select: { type: true },
    });
    if (own?.type === "FINANCE") redirect("/finance");
  }

  const tenant = (await prisma.tenant.findUnique({
    where: { id: sTid(session) },
    select: { name: true, logoDataUrl: true, areas: true },
  })) ?? null;
  const tenantAreas = (tenant as unknown as { areas?: unknown } | null)?.areas;
  const areas: string[] = Array.isArray(tenantAreas)
    ? (tenantAreas as { area: string }[]).map((a) => a.area)
    : [];

  return (
    <div className="shell">
      <TopBar
        username={me.username}
        role={me.role}
        canReviewPasswords={false}
        logoDataUrl={tenant?.logoDataUrl ?? null}
        tenantName={(tenant as { name?: string } | null)?.name ?? null}
        adminLevel={me.adminLevel} departmentId={me.departmentId ?? null}
      />
      <EnvClient
        areas={areas}
        tenantName={(tenant as { name?: string } | null)?.name ?? ""}
        role={me.role}
        username={me.username}
        adminLevel={me.adminLevel}
      />
    </div>
  );
}
