import type { ReactNode } from "react";

import { Chip } from "../components/Chip";
import { PageHeader } from "../components/PageHeader";

/**
 * A report that isn't built yet: its title with a "Coming soon" chip, and a panel that says plainly
 * what it will show (J26). It reads no data, so it has no failed read and nothing to wait for.
 */
export function ComingSoonPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <>
      <PageHeader title={title}>
        <Chip tone="quietOnPage">Coming soon</Chip>
      </PageHeader>
      <div className="px-6 pb-6">
        <section className="rounded-panel bg-panel p-6">
          <h2>{title}</h2>
          <p className="mt-2 max-w-[60ch]">{children}</p>
        </section>
      </div>
    </>
  );
}
