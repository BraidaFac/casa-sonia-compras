"use client";

import dynamic from "next/dynamic";
import { Skeleton } from "@mantine/core";
import s from "@/components/layout/Shell.module.css";

function SidebarSkeleton() {
  return (
    <aside className={s.sidebarEsqueleto}>
      {/* Logo row */}
      <div className={s.sidebarEsqueletoLogo}>
        <Skeleton height={24} width={100} radius="sm" />
      </div>
      {/* Nav items */}
      <div className={s.sidebarEsqueletoItems}>
        {[80, 90, 70, 75, 65].map((w, i) => (
          <Skeleton key={i} height={36} width={`${w}%`} radius="sm" />
        ))}
      </div>
    </aside>
  );
}

const Sidebar = dynamic(
  () => import("@/components/layout/Sidebar").then((m) => m.Sidebar),
  { ssr: false, loading: SidebarSkeleton },
);

export function SidebarClient({ initialRole, initialName }: { initialRole?: string; initialName?: string }) {
  return <Sidebar initialRole={initialRole} initialName={initialName} />;
}
