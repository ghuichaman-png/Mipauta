/** Material Symbols Outlined (la fuente se carga en el layout raíz). */
export function Icon({ name, size = 20, className = '' }: { name: string; size?: number; className?: string }) {
  return (
    <span aria-hidden="true" className={`material-symbols-outlined shrink-0 ${className}`} style={{ fontSize: size }}>
      {name}
    </span>
  );
}
