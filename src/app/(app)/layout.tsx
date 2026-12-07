import { cookies } from "next/headers";
import { verifyToken } from "@/lib/auth";
import { SidebarClient } from "@/components/layout/SidebarClient";
import { AppInitGate } from "@/components/layout/AppInitGate";
import { COOKIE_BIENVENIDA } from "@/lib/arranque";
import s from "@/components/layout/Shell.module.css";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  let initialRole: string | undefined;
  let initialName: string | undefined;
  let bienvenida = false;
  try {
    const cookieStore = await cookies();
    bienvenida = cookieStore.has(COOKIE_BIENVENIDA);
    const token = cookieStore.get("auth_token")?.value;
    if (token) {
      const payload = await verifyToken(token);
      initialRole = payload.role as string;
      initialName = payload.name as string;
    }
  } catch {
    // invalid token — proxy handles redirect
  }

  return (
    <div className={s.app}>
      <SidebarClient initialRole={initialRole} initialName={initialName} />
      <main className={s.main}>
        <AppInitGate rol={initialRole} bienvenida={bienvenida}>{children}</AppInitGate>
      </main>
    </div>
  );
}
