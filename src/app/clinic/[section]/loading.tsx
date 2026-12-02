export default function ClinicLoading() {
  return (
    <section className="wrap min-h-[50vh] py-10" aria-busy="true">
      <p role="status" className="text-muted-foreground">
        Loading clinic workspace…
      </p>
    </section>
  );
}
