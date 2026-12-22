"use client";
import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Button, Badge, Tooltip, Group } from "@mantine/core";
import { Plus, Pencil, ToggleLeft, ToggleRight } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCurrentEmployee } from "@/hooks/useCurrentEmployee";
import { LoadingSpinner } from "@/components/ui/LoadingSpinner";
import { EmployeeModal } from "@/components/empleados/EmployeeModal";
import type { EmployeeFormData, EmployeeRecord } from "@/components/empleados/EmployeeModal";
import { PageHeader } from "@/components/ui/Base";
import css from "./page.module.css";

const ROLE_LABEL: Record<string, string> = {
  ADMIN: "Admin",
  MANAGER: "Manager",
  EMPLEADO: "Encargado",
  EMPLEADO_BASICO: "Empleado",
  TESORERO: "Tesorero",
};

const ROLE_COLOR: Record<string, string> = {
  ADMIN: "red",
  MANAGER: "blue",
  EMPLEADO: "gray",
  EMPLEADO_BASICO: "gray", // "dark" es la escala de los tokens: en tema claro queda ilegible
  TESORERO: "teal",
};

async function fetchEmployees(): Promise<EmployeeRecord[]> {
  const res = await fetch("/api/employees");
  if (!res.ok) throw new Error("Error al cargar empleados");
  return res.json();
}

export default function EmpleadosPage() {
  const queryClient = useQueryClient();
  const router = useRouter();
  const { data: currentEmployee, isLoading: loadingMe } = useCurrentEmployee();

  useEffect(() => {
    if (!loadingMe && (currentEmployee?.role === "EMPLEADO" || currentEmployee?.role === "EMPLEADO_BASICO")) {
      router.replace("/orders");
    }
  }, [currentEmployee, loadingMe, router]);

  const { data: employees = [], isLoading } = useQuery<EmployeeRecord[]>({
    queryKey: ["employees"],
    queryFn: fetchEmployees,
    enabled: !!currentEmployee && currentEmployee.role !== "EMPLEADO" && currentEmployee.role !== "EMPLEADO_BASICO",
  });

  const [modalOpen, setModalOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<EmployeeRecord | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);

  const saveMutation = useMutation({
    mutationFn: async (data: EmployeeFormData & { id?: number }) => {
      const { id, ...body } = data;
      const url = id ? `/api/employees/${id}` : "/api/employees";
      const method = id ? "PUT" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error ?? "Error al guardar");
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["employees"] });
      setModalOpen(false);
      setEditTarget(null);
      setModalError(null);
    },
    onError: (e: Error) => {
      setModalError(e.message);
    },
  });

  const toggleMutation = useMutation({
    mutationFn: async (id: number) => {
      const res = await fetch(`/api/employees/${id}/toggle`, { method: "PATCH" });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error ?? "Error");
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["employees"] });
    },
  });

  function openCreate() {
    setEditTarget(null);
    setModalError(null);
    setModalOpen(true);
  }

  function openEdit(emp: EmployeeRecord) {
    setEditTarget(emp);
    setModalError(null);
    setModalOpen(true);
  }

  async function handleSave(data: EmployeeFormData) {
    saveMutation.mutate({ ...data, id: editTarget?.id });
  }

  function canActOn(emp: EmployeeRecord): boolean {
    if (!currentEmployee) return false;
    if (currentEmployee.role === "ADMIN") return true;
    return emp.role !== "ADMIN" && emp.role !== "TESORERO";
  }

  if (loadingMe || isLoading) {
    return <LoadingSpinner size={20} label="Cargando..." />;
  }

  if (!currentEmployee || currentEmployee.role === "EMPLEADO" || currentEmployee.role === "EMPLEADO_BASICO") return null;

  return (
    <div className={css.div1}>
      <PageHeader titulo="Empleados" acciones={
        <Button leftSection={<Plus size={16} />} onClick={openCreate}>
          Nuevo empleado
        </Button>
      } />

      <div
        className={css.div2}
      >
        <table className={css.table1}>
          <thead>
            <tr
              className={css.tr1}
            >
              {["Nombre", "Username", "Rol", "Estado", "Acciones"].map((h) => (
                <th
                  key={h}
                  className={css.th1}
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {employees.map((emp) => {
              const canAct = canActOn(emp);
              return (
                <tr
                  key={emp.id}
                  className={css.tr2} style={{ opacity: emp.active ? 1 : 0.5 }}
                >
                  <td
                    className={css.td1}
                  >
                    {emp.name}
                  </td>
                  <td
                    className={css.td2}
                  >
                    {emp.username}
                  </td>
                  <td className={css.td3}>
                    <Badge color={ROLE_COLOR[emp.role] ?? "gray"} variant="light" size="sm">
                      {ROLE_LABEL[emp.role] ?? emp.role}
                    </Badge>
                  </td>
                  <td className={css.td3}>
                    <Badge color={emp.active ? "green" : "gray"} variant="dot" size="sm">
                      {emp.active ? "Activo" : "Inactivo"}
                    </Badge>
                  </td>
                  <td className={css.td3}>
                    <Group gap={8}>
                      <Tooltip
                        label={canAct ? "Editar" : "Sin permisos"}
                        withArrow
                        position="top"
                      >
                        <button
                          onClick={() => canAct && openEdit(emp)}
                          disabled={!canAct}
                          className={css.button1} style={{ cursor: canAct ? "pointer" : "not-allowed", color: canAct ? "var(--cs-texto-secundario)" : "var(--cs-texto-atenuado)" }}
                        >
                          <Pencil size={15} />
                        </button>
                      </Tooltip>
                      <Tooltip
                        label={
                          !canAct
                            ? "Sin permisos"
                            : emp.id === currentEmployee.employeeId
                              ? "No podés desactivar tu propia cuenta"
                              : emp.active
                                ? "Desactivar"
                                : "Activar"
                        }
                        withArrow
                        position="top"
                      >
                        <button
                          onClick={() =>
                            canAct &&
                            emp.id !== currentEmployee.employeeId &&
                            toggleMutation.mutate(emp.id)
                          }
                          disabled={!canAct || emp.id === currentEmployee.employeeId}
                          className={css.button1} style={{ cursor:
                              canAct && emp.id !== currentEmployee.employeeId
                                ? "pointer"
                                : "not-allowed", color:
                              canAct && emp.id !== currentEmployee.employeeId
                                ? "var(--cs-texto-secundario)"
                                : "var(--cs-texto-atenuado)" }}
                        >
                          {emp.active ? <ToggleRight size={16} /> : <ToggleLeft size={16} />}
                        </button>
                      </Tooltip>
                    </Group>
                  </td>
                </tr>
              );
            })}
            {employees.length === 0 && (
              <tr>
                <td
                  colSpan={5}
                  className={css.td4}
                >
                  No hay empleados
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <EmployeeModal
        opened={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditTarget(null);
          setModalError(null);
        }}
        onSave={handleSave}
        employee={editTarget}
        currentEmployee={currentEmployee}
        saving={saveMutation.isPending}
        error={modalError}
      />
    </div>
  );
}
