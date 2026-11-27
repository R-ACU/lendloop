import { Repeat2 } from "lucide-react";
import Link from "next/link";

export function Logo({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="logo" aria-label="LendLoop home">
      <span className="logo-mark">
        <Repeat2 className="lucide" aria-hidden />
      </span>
      <span className="logo-text">LendLoop</span>
    </Link>
  );
}
