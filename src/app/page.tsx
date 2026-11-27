import { PublicToolList } from "@/components/PublicToolList";

/** Placeholder landing page; the real UI is built in a later phase. */
export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 px-6 py-16">
      <h1 className="text-3xl font-semibold">LendLoop</h1>
      <p>Borrow what you need. Lend what you don&apos;t.</p>
      <PublicToolList />
    </main>
  );
}
