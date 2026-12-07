import s from "@/components/layout/Shell.module.css";

export default function AppLoading() {
  return (
    <div className={s.carga}>
      <div className={s.cargaBloque}>
        {/* Spinner CSS-only — no deps, renderiza en server */}
        <div className={s.spinner} />
        <span className={s.cargaTexto}>Cargando...</span>
      </div>
    </div>
  );
}
