"use client";
import { usePathname, useRouter } from "next/navigation";
import { useState, useEffect } from "react";
import { Tooltip } from "@mantine/core";
import { ClipboardList, Store, Package, Search, ChevronLeft, ChevronRight, Users, LogOut, Settings, Tag, Landmark, Contact, ReceiptText } from "lucide-react";
import { ROLE_LABELS } from "@/lib/auth";
import { MQ_TABLET } from "@/lib/breakpoints";
import s from "./Sidebar.module.css";

const NAV_ITEMS_TOP = [
  { href: "/existencias", label: "Existencias", icon: Search },
  { href: "/contactos", label: "Contactos", icon: Contact },
  { href: "/promociones-vigentes", label: "Promociones", icon: Tag },
  { href: "/orders", label: "Órdenes", icon: ClipboardList },
  { href: "/inventario", label: "Inventario", icon: Package },
  { href: "/tesoreria", label: "Tesorería", icon: Landmark },
  { href: "/facturador", label: "Facturador", icon: ReceiptText },
] as const;

const NAV_ITEMS_BOTTOM = [
  { href: "/odoo-orders", label: "Historial Odoo", icon: Store },
] as const;

/** Etiqueta del menú para una ruta (para nombrar el destino al terminar la carga). */
export function etiquetaDeRuta(pathname: string): string | null {
  const items = [...NAV_ITEMS_TOP, ...NAV_ITEMS_BOTTOM, { href: "/empleados", label: "Empleados" }, { href: "/configuracion", label: "Configuración" }];
  const it = items.find((i) => pathname === i.href || pathname.startsWith(i.href + "/"));
  return it?.label ?? null;
}

const COLLAPSED_KEY = "sidebar_collapsed";

function readStoredCollapsed(): boolean {
  try {
    return localStorage.getItem(COLLAPSED_KEY) === "1";
  } catch {
    return false;
  }
}

export function Sidebar({ initialRole, initialName }: { initialRole?: string; initialName?: string }) {
  const pathname = usePathname();
  const router = useRouter();
  const [collapsed, setCollapsed] = useState<boolean>(
    () => window.matchMedia(MQ_TABLET).matches || readStoredCollapsed(),
  );
  const [showText, setShowText] = useState<boolean>(true);
  const [loggingOut, setLoggingOut] = useState(false);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.push("/login");
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  }
  const role = initialRole;
  const canManageEmployees = role === "ADMIN" || role === "MANAGER";

  useEffect(() => {
    const mq = window.matchMedia(MQ_TABLET);
    const handler = (e: MediaQueryListEvent) => {
      if (e.matches) setCollapsed(true);
      else setCollapsed(readStoredCollapsed());
    };
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, []);

  useEffect(() => {
    if (collapsed) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setShowText(false); // immediate hide on collapse (no delay needed)
    } else {
      const t = setTimeout(() => setShowText(true), 160);
      return () => clearTimeout(t);
    }
  }, [collapsed]);

  function toggleCollapsed() {
    const next = !collapsed;
    setCollapsed(next);
    document.documentElement.style.setProperty("--sidebar-width", `${next ? 56 : 220}px`);
    try {
      localStorage.setItem(COLLAPSED_KEY, next ? "1" : "0");
    } catch {
      // ignore
    }
  }

  const width = collapsed ? 56 : 220;

  useEffect(() => {
    document.documentElement.style.setProperty("--sidebar-width", `${width}px`);
  }, [width]);

  // showText drives layout: collapsed visual state until text is ready to appear
  const exp = showText; // shorthand: true = expanded layout
  const esActiva = (href: string) => pathname === href || pathname.startsWith(href + "/");

  const item = (href: string, label: string, Icon: React.ElementType) => (
    <Tooltip key={href} label={label} disabled={!collapsed} position="right" withArrow>
      <button onClick={() => router.push(href)} className={s.item} data-activo={esActiva(href) || undefined}>
        <Icon size={16} />
        {exp && label}
      </button>
    </Tooltip>
  );

  return (
    <aside className={s.aside} data-colapsado={collapsed || undefined} data-expandido={exp || undefined}>
      {/* Logo + toggle */}
      <div className={s.cabecera}>
        {exp && <img src="/CS.png" alt="Casa Sonia" className={s.logo} />}
        <button onClick={toggleCollapsed} aria-label={collapsed ? "Expandir menú" : "Colapsar menú"} className={s.alternar}>
          {collapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
        </button>
      </div>

      {/* Nav items */}
      <nav className={s.nav}>
        {NAV_ITEMS_TOP.filter((it) => {
          if (role === "EMPLEADO_BASICO") {
            return it.href === "/existencias" || it.href === "/promociones-vigentes" || it.href === "/contactos";
          }
          if (role === "TESORERO") return it.href === "/tesoreria" || it.href === "/contactos";
          if (it.href === "/tesoreria") return role === "ADMIN";
          if (it.href === "/facturador") return role === "ADMIN";
          return true;
        }).map(({ href, label, icon }) => item(href, label, icon))}

        {canManageEmployees && item("/empleados", "Empleados", Users)}
        {canManageEmployees && item("/configuracion", "Configuración", Settings)}

        {role !== "EMPLEADO_BASICO" && role !== "TESORERO" && NAV_ITEMS_BOTTOM.map(({ href, label, icon }) => item(href, label, icon))}

        <div className={s.separador} />
      </nav>

      {/* Footer */}
      <div className={s.pie}>
        {initialName && (
          exp ? (
            <div className={s.usuario}>
              <div className={s.avatar}>{initialName.charAt(0).toUpperCase()}</div>
              <div className={s.datosUsuario}>
                <div className={s.nombre}>{initialName}</div>
                <div className={s.rol}>{(initialRole && ROLE_LABELS[initialRole]) ?? initialRole}</div>
              </div>
            </div>
          ) : (
            <div className={s.usuarioColapsado}>
              <div className={s.avatar}>{initialName.charAt(0).toUpperCase()}</div>
            </div>
          )
        )}
        <Tooltip label="Cerrar sesión" position="right" withArrow disabled={exp}>
          <button onClick={handleLogout} disabled={loggingOut} className={s.salir}>
            <LogOut size={14} />
            {exp && (loggingOut ? "Saliendo..." : "Cerrar sesión")}
          </button>
        </Tooltip>
      </div>
    </aside>
  );
}
