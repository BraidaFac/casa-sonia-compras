import { NextRequest, NextResponse } from "next/server";
import { jwtVerify } from "jose";

const PUBLIC_PATHS = ["/login"];

const SKIP_PATHS = ["/_next/", "/uploads/", "/favicon.", "/CS.png", "/manifest.webmanifest", "/icons/", "/screenshots/", "/sw.js"];

/** Solo ADMIN. Excepción a "MANAGER ve todo". */
const SOLO_ADMIN = ["/facturador", "/api/facturador", "/api/config/facturacion"];

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Skip static assets — handled here instead of matcher regex (Turbopack doesn't support lookaheads)
  if (SKIP_PATHS.some((p) => pathname.startsWith(p))) {
    return NextResponse.next();
  }

  // Skip public auth endpoints
  if (pathname.startsWith("/api/auth/")) {
    return NextResponse.next();
  }

  // Proceso automático del Facturador: se autentica con su propio token (lo valida la ruta), sin sesión
  if (pathname === "/api/facturador/procesar") {
    return NextResponse.next();
  }

  if (PUBLIC_PATHS.some((p) => pathname.startsWith(p))) {
    return NextResponse.next();
  }

  const token = request.cookies.get("auth_token")?.value;

  if (token) {
    try {
      const secret = new TextEncoder().encode(process.env.JWT_SECRET);
      const { payload } = await jwtVerify(token, secret);
      // Intereses, Créditos y Recategorización de Contactos: solo Admin y Manager (las APIs las cubre withAuth)
      if (["/contactos/intereses", "/contactos/creditos", "/contactos/recategorizacion"].some((p) => pathname.startsWith(p)) && payload.role !== "ADMIN" && payload.role !== "MANAGER") {
        return NextResponse.redirect(new URL("/contactos", request.url));
      }

      if (payload.role !== "ADMIN" && SOLO_ADMIN.some((p) => pathname.startsWith(p))) {
        if (pathname.startsWith("/api/")) {
          return NextResponse.json({ error: "Sin permisos" }, { status: 403 });
        }
        const inicio = payload.role === "TESORERO" ? "/tesoreria" : payload.role === "EMPLEADO" ? "/orders/new" : "/existencias";
        return NextResponse.redirect(new URL(inicio, request.url));
      }
      // Guard para rol Empleado Básico (Existencias, Promociones y Contactos)
      if (payload.role === "EMPLEADO_BASICO") {
        const allowed = ["/existencias", "/promociones-vigentes", "/contactos", "/api/existencias", "/api/config/vigentes", "/api/search-history", "/api/contactos", "/api/auth/"].some(
          (prefix) => pathname.startsWith(prefix)
        );
        if (!allowed) {
          if (pathname.startsWith("/api/")) {
            return NextResponse.json({ error: "Sin permisos" }, { status: 403 });
          }
          return NextResponse.redirect(new URL("/existencias", request.url));
        }
      }

      // Guard para rol Tesorero (Tesorería y Contactos)
      if (payload.role === "TESORERO") {
        const allowed = ["/tesoreria", "/api/tesoreria", "/contactos", "/api/contactos", "/api/auth/"].some((prefix) => pathname.startsWith(prefix));
        if (!allowed) {
          if (pathname.startsWith("/api/")) {
            return NextResponse.json({ error: "Sin permisos" }, { status: 403 });
          }
          return NextResponse.redirect(new URL("/tesoreria", request.url));
        }
      }

      // Guard para rol Manager (sin Tesorería)
      if (payload.role === "MANAGER") {
        const blocked = ["/tesoreria", "/api/tesoreria", "/api/config/estilos"].some((prefix) => pathname.startsWith(prefix));
        if (blocked) {
          if (pathname.startsWith("/api/")) {
            return NextResponse.json({ error: "Sin permisos" }, { status: 403 });
          }
          return NextResponse.redirect(new URL("/existencias", request.url));
        }
      }

      // Guard para rol Empleado (sin gestión de empleados ni Tesorería)
      if (payload.role === "EMPLEADO") {
        const blocked = ["/empleados", "/api/employees", "/tesoreria", "/api/tesoreria", "/api/config/estilos"].some((prefix) => pathname.startsWith(prefix));
        if (blocked) {
          if (pathname.startsWith("/api/")) {
            return NextResponse.json({ error: "Sin permisos" }, { status: 403 });
          }
          return NextResponse.redirect(new URL("/orders/new", request.url));
        }
      }

      return NextResponse.next();
    } catch {
      // Token inválido o expirado — fall through
    }
  }

  // API routes → 401 JSON (no redirect, para no romper fetch del browser)
  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  }

  // Páginas → redirect a login, limpiar cookie inválida
  const loginUrl = new URL("/login", request.url);
  loginUrl.searchParams.set("from", pathname);
  const response = NextResponse.redirect(loginUrl);
  response.cookies.set("auth_token", "", { maxAge: 0, path: "/" });
  return response;
}

export const config = {
  matcher: ["/:path*"],
};
