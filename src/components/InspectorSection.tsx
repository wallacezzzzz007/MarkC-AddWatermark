import type { ReactNode } from "react";

export function InspectorSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="inspector-section">
      <div className="section-title">
        <span>{title}</span>
      </div>
      {children}
    </section>
  );
}
