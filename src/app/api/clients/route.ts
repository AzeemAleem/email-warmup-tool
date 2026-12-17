import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireAuth } from "@/lib/session";
import { resolveClientCompany } from "@/lib/clientCompany";
import { z } from "zod";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const CreateClientSchema = z.object({
  name: z.string().min(1, "Name is required").max(200),
  email: z.string().email().optional().or(z.literal("")),
  phone: z.string().max(50).optional().or(z.literal("")),
  company: z.string().max(200).optional().or(z.literal("")),
  notes: z.string().max(2000).optional().or(z.literal("")),
});

export async function GET() {
  try {
    await requireAuth();
    const clients = await prisma.client.findMany({
      orderBy: { updatedAt: "desc" },
      include: {
        projects: {
          orderBy: { updatedAt: "desc" },
          select: {
            id: true,
            name: true,
            status: true,
            dealType: true,
            sizeText: true,
            printSides: true,
            quantities: true,
            requirements: true,
          },
        },
        _count: { select: { projects: true } },
      },
    });
    return NextResponse.json(clients);
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
}

export async function POST(req: NextRequest) {
  try {
    await requireAuth();
    const body = await req.json();
    const parsed = CreateClientSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const { name, email, phone, company, notes } = parsed.data;
    const emailNorm = email?.trim() || null;
    // Blank company → infer from work email domain (e.g. @sendoso.com → Sendoso)
    const companyNorm = resolveClientCompany({
      company,
      email: emailNorm,
    });
    const client = await prisma.client.create({
      data: {
        name: name.trim(),
        email: emailNorm,
        phone: phone?.trim() || null,
        company: companyNorm,
        notes: notes?.trim() || null,
      },
    });

    return NextResponse.json(client, { status: 201 });
  } catch (err) {
    console.error("[clients POST]", err);
    return NextResponse.json({ error: "Failed to create client" }, { status: 500 });
  }
}
