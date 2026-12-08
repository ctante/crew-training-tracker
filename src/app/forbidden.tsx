export default function ForbiddenPage() {
  return (
    <main className="mx-auto max-w-lg px-6 py-16">
      <h1 className="font-display text-3xl">Not Allowed</h1>
      <p className="mt-2 text-sm text-ink/70">Only an Owner or Admin can change the Employee Roster.</p>
    </main>
  );
}
