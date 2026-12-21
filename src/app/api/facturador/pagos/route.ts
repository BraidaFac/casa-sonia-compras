import { NextRequest, NextResponse } from "next/server";
import { withAuth } from "@/lib/withAuth";
import { filtrosDe, listarPagos } from "@/lib/facturadorListado";

export const GET = withAuth(async (req: NextRequest) => NextResponse.json(await listarPagos(filtrosDe(req.nextUrl.searchParams))), { roles: ["ADMIN"] });
