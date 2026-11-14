import { createFileRoute } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";

import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Overview · Digital Aarambh – Agency Workspace" },
      {
        name: "description",
        content: "The internal workspace for the Digital Aarambh creative agency team.",
      },
      { property: "og:title", content: "Overview · Digital Aarambh – Agency Workspace" },
      {
        property: "og:description",
        content: "The internal workspace for the Digital Aarambh creative agency team.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

const palette = [
  { name: "Deep Red", hex: "#A00000", swatch: "bg-primary", ink: "text-primary-foreground" },
  { name: "Cream", hex: "#FAF6F0", swatch: "bg-cream", ink: "text-foreground" },
  { name: "Beige", hex: "#F3E6D5", swatch: "bg-beige", ink: "text-foreground" },
  { name: "Dark Brown", hex: "#321E1A", swatch: "bg-brown", ink: "text-primary-foreground" },
] as const;

function Index() {
  return (
    <div className="mx-auto w-full max-w-6xl space-y-8 px-4 py-8 md:px-8 md:py-12">
      <section className="relative overflow-hidden rounded-3xl border bg-gradient-warm p-8 shadow-card md:p-12">
        <div
          className="pointer-events-none absolute -right-20 -top-20 size-72 rounded-full bg-primary/10 blur-3xl"
          aria-hidden="true"
        />
        <p className="text-eyebrow text-primary">Agency Workspace</p>
        <h1 className="mt-3 max-w-2xl text-4xl font-semibold leading-tight md:text-5xl">
          Welcome to <span className="italic text-primary">Digital Aarambh</span>.
        </h1>
        <p className="mt-4 max-w-xl text-base text-muted-foreground md:text-lg">
          Your team's home for running the agency. The workspace is ready — modules will be added
          here one by one.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Button variant="premium" size="lg">
            Getting started <ArrowRight />
          </Button>
          <Button variant="soft" size="lg">
            View design system
          </Button>
        </div>
      </section>

      <section className="rounded-2xl border bg-card p-6 shadow-card md:p-8">
        <p className="text-eyebrow text-muted-foreground">Brand palette</p>
        <div className="mt-5 grid grid-cols-2 gap-4 md:grid-cols-4">
          {palette.map((c) => (
            <div key={c.name} className="overflow-hidden rounded-xl border">
              <div className={`flex h-24 items-end p-3 ${c.swatch} ${c.ink}`}>
                <span className="text-xs font-semibold">{c.hex}</span>
              </div>
              <div className="px-3 py-2 text-sm font-medium">{c.name}</div>
            </div>
          ))}
        </div>
      </section>

      <section className="grid gap-6 md:grid-cols-2">
        <div className="rounded-2xl border bg-card p-6 shadow-card md:p-8">
          <p className="text-eyebrow text-muted-foreground">Typography</p>
          <p className="mt-4 font-display text-3xl font-semibold">Fraunces Display</p>
          <p className="mt-2 text-sm text-muted-foreground">Headings &amp; editorial moments</p>
          <p className="mt-6 text-xl font-semibold">Manrope Interface</p>
          <p className="mt-2 text-sm text-muted-foreground">
            Body text, labels and everyday interface copy.
          </p>
        </div>
        <div className="rounded-2xl border bg-card p-6 shadow-card md:p-8">
          <p className="text-eyebrow text-muted-foreground">Actions</p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Button>Primary</Button>
            <Button variant="premium">Premium</Button>
            <Button variant="soft">Soft</Button>
            <Button variant="outline">Outline</Button>
            <Button variant="ghost">Ghost</Button>
          </div>
        </div>
      </section>
    </div>
  );
}
