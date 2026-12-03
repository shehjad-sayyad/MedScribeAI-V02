import Link from "next/link";
import { clinicalIntelligence } from "@/lib/clinical-intelligence";

export const metadata = {
  title: "Clinical intelligence",
  description:
    "Eight areas of clinical intelligence and their current academic prototype status.",
};

export default function ClinicalIntelligence() {
  return (
    <>
      <header className="brand-night">
        <div className="wrap py-14 sm:py-20">
          <h1 className="text-4xl font-bold tracking-tight sm:text-6xl">
            Clinical intelligence
          </h1>
          <p className="mt-4 max-w-xl text-base leading-7 text-slate-200">
            See what clinicians can do in the prototype today and where
            evaluated models may assist in the future.
          </p>
          <Link href="/product-tour" className="button mt-6">
            Explore a synthetic visit
          </Link>
        </div>
      </header>
      <div className="wrap space-y-12 py-12">
        {[clinicalIntelligence.slice(0, 4), clinicalIntelligence.slice(4)].map(
          (items, index) => (
            <section key={index}>
              <h2 className="text-2xl font-semibold">
                {index === 0 ? "Clinical foundations" : "Extended capabilities"}
              </h2>
              <div className="mt-6 grid gap-4 md:grid-cols-2">
                {items.map(({ slug, title, current, planned }) => (
                  <article id={slug} className="brand-panel p-6" key={slug}>
                    <h3 className="text-lg font-semibold">{title}</h3>
                    <dl className="mt-4 space-y-3 text-sm leading-6">
                      <div>
                        <dt className="font-semibold text-primary">
                          Available today
                        </dt>
                        <dd>{current}</dd>
                      </div>
                      <div>
                        <dt className="font-semibold">Planned</dt>
                        <dd className="text-muted-foreground">{planned}</dd>
                      </div>
                    </dl>
                  </article>
                ))}
              </div>
            </section>
          ),
        )}
      </div>
    </>
  );
}
