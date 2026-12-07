import { Loader } from "@mantine/core";
import s from "@/components/layout/Shell.module.css";

interface Props {
  size?: number;
  label?: string;
}

export function LoadingSpinner({ size = 16, label }: Props) {
  if (label) {
    return (
      <div className={s.spinnerConTexto}>
        <Loader size={size} color="amber" />
        {label}
      </div>
    );
  }
  return <Loader size={size} color="amber" />;
}
