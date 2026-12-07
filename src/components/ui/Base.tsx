import type { ReactNode } from "react";
import s from "./Base.module.css";

const cx = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(" ");

/** Encabezado de página: título, subtítulo opcional, contenido junto al título y acciones a la derecha. */
export function PageHeader({ titulo, subtitulo, junto, acciones, children, className, compacto }: {
  titulo: ReactNode;
  subtitulo?: ReactNode;
  /** Va en la misma línea que el título (badges, estado). */
  junto?: ReactNode;
  acciones?: ReactNode;
  /** Va debajo del título (pasos, pestañas). */
  children?: ReactNode;
  className?: string;
  /** Sin margen inferior (cuando el contenedor ya separa con gap). */
  compacto?: boolean;
}) {
  return (
    <header className={cx(s.encabezado, compacto && s.compacto, className)}>
      <div className={s.bloque}>
        {junto ? <div className={s.fila}><h1 className={s.tituloPagina}>{titulo}</h1>{junto}</div> : <h1 className={s.tituloPagina}>{titulo}</h1>}
        {subtitulo && <Subtitle>{subtitulo}</Subtitle>}
        {children}
      </div>
      {acciones && <div className={s.acciones}>{acciones}</div>}
    </header>
  );
}

/** Solo el título de página (para encabezados con estructura propia). */
export function PageTitle({ children, className }: { children: ReactNode; className?: string }) {
  return <h1 className={cx(s.tituloPagina, className)}>{children}</h1>;
}

export function SectionTitle({ children, as: Tag = "h2", className }: { children: ReactNode; as?: "h2" | "h3" | "div"; className?: string }) {
  return <Tag className={cx(s.tituloSeccion, className)}>{children}</Tag>;
}

export function Subtitle({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cx(s.subtitulo, className)}>{children}</p>;
}

/** Superficie con borde, radio y sombra del tema. `className` solo para layout. */
export function Card({ children, className, sinPadding }: { children: ReactNode; className?: string; sinPadding?: boolean }) {
  return <div className={cx(s.card, sinPadding && s.sinPadding, className)}>{children}</div>;
}
