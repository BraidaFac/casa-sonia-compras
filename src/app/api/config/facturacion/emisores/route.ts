import { NextRequest, NextResponse } from "next/server";
import { withAuth } from "@/lib/withAuth";
import { prisma } from "@/lib/prisma";
import { datosEmisor, emisorDto, esCuitRepetido, type EmisorBody } from "@/lib/facturadorConfig";

export const POST = withAuth(async (req: NextRequest, payload) => {
  const r = datosEmisor((await req.json()) as EmisorBody);
  if ("error" in r) return NextResponse.json({ error: r.error }, { status: 400 });
  try {
    const e = await prisma.facturadorEmisor.create({ data: { ...r.datos, creadoPorId: payload.employeeId } });
    return NextResponse.json({ emisor: emisorDto(e) });
  } catch (e) {
    if (esCuitRepetido(e)) return NextResponse.json({ error: "Ya existe un emisor con ese CUIT" }, { status: 409 });
    throw e;
  }
}, { roles: ["ADMIN"] });
