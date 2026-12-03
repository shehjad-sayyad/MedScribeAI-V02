import { ProductJourney } from "./journey";

export const metadata = {
  title: "Product walkthrough",
  description:
    "Explore an isolated synthetic MedScribeAI visit from registration to record release.",
};

export default function ProductTour() {
  return (
    <section className="wrap space-y-7 py-10 sm:py-16">
      <header>
        <h1 className="text-4xl font-bold tracking-tight">
          Product walkthrough
        </h1>
        <p className="mt-3 max-w-xl leading-7 text-muted-foreground">
          Follow a synthetic visit from registration to the patient’s released
          record. The tour runs entirely in this page.
        </p>
      </header>
      <ProductJourney />
    </section>
  );
}
