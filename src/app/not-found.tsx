import { ArrowLeft, Search } from "lucide-react";
import Link from "next/link";

export default function NotFound() {
  return (
    <main className="wrap" style={{ paddingTop: 80 }}>
      <div className="card state-card">
        <span className="icirc">
          <Search className="lucide" aria-hidden />
        </span>
        <b>Nothing here</b>
        <Link href="/" className="btn btn-soft">
          <ArrowLeft className="lucide" aria-hidden />
          Back to LendLoop
        </Link>
      </div>
    </main>
  );
}
