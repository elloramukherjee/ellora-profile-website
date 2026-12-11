export function LegalPage({ title, updated, children }: { title: string; updated: string; children: React.ReactNode }) {
  return (
    <section className="section bg-white pt-16 md:pt-24">
      <div className="container max-w-3xl">
        <p className="eyebrow">Legal</p>
        <h1 className="mt-6 text-5xl md:text-6xl">{title}</h1>
        <p className="mt-4 text-sm text-muted">Last updated: {updated}</p>
        <div className="mt-12 space-y-6 text-[16px] leading-[1.8] text-ink/80 [&_h2]:mt-12 [&_h2]:text-3xl [&_h2]:text-ink [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-6">
          {children}
        </div>
      </div>
    </section>
  );
}
