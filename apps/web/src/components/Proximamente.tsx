export function Proximamente({ titulo }: { titulo: string }) {
  return (
    <section className="flex flex-col gap-gutter-xs">
      <h1 className="font-headline text-headline-lg max-sm:text-[40px] text-on-surface">{titulo}</h1>
      <p className="text-body-md text-on-surface-variant">Próximamente.</p>
    </section>
  );
}
