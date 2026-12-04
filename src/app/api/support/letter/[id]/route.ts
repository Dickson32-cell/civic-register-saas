// GET /api/support/letter/[id] — the uploaded handover letter, support-only.
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { supportSession } from "@/lib/supportAuth";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await supportSession())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  const row = await prisma.adminChangeRequest.findUnique({
    where: { id },
    select: { letterData: true, letterType: true, letterName: true },
  });
  if (!row) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return new NextResponse(new Uint8Array(row.letterData), {
    headers: {
      "Content-Type": row.letterType || "application/pdf",
      "Content-Disposition": `inline; filename="${(row.letterName || "letter").replace(/[^a-zA-Z0-9._-]/g, "_")}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
