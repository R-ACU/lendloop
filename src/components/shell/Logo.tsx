import Link from "next/link";
import { Wordmark } from "@/components/brand/Wordmark";

/** Forest pill with the lime ring mark and the wordmark. */
export function Logo({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="logo" aria-label="LendLoop home">
      <Wordmark mark className="logo-mark" />
      <Wordmark className="logo-text" />
    </Link>
  );
}
