export function EmptyState({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-border px-6 py-14 text-center">
      <p className="font-display text-2xl font-semibold">{title}</p>
      {children ? <div className="mx-auto mt-2 max-w-md text-muted-foreground">{children}</div> : null}
    </div>
  );
}
