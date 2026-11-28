"use client";

import { Plus } from "lucide-react";
import { useId, useState } from "react";
import { cn } from "@/lib/cn";

const QUESTIONS: [string, string][] = [
  ["Is lending really free?", "Yes. No fees, no deposits, no subscriptions. Neighbours lend to neighbours; nobody pays to borrow."],
  ["What if something breaks?", "Tell the lender and sort it out together. Lenders see who has their tool and when it is due back, and LendLoop sends the reminders."],
  ["Who can see what about me?", "Signed-in neighbours see your first name, photo and your block of the neighbourhood. Never your address, phone number, e-mail or exact location."],
  ["How do I get the Trusted Lender badge?", "Lend reliably on your block. The badge is set by the neighbourhood admins and can't be bought."],
  ["What happens if a tool comes back late?", "The borrower gets a friendly reminder every morning it is overdue, and the lender sees each reminder on the loan."],
];

/** Accordion: one open at a time, height animates through a grid row (no layout jump). */
export function Faq() {
  const [open, setOpen] = useState(0);
  const id = useId();
  return (
    <div className="acc">
      {QUESTIONS.map(([q, a], i) => (
        <div key={q} className={cn("qa rv", open === i && "open")}>
          <h3>
            <button type="button" aria-expanded={open === i} aria-controls={`${id}-${i}`} onClick={() => setOpen(open === i ? -1 : i)}>
              {q}
              <span className="pm" aria-hidden>
                <Plus className="lucide" />
              </span>
            </button>
          </h3>
          <div className="a" id={`${id}-${i}`} role="region" aria-hidden={open !== i}>
            <div>
              <p>{a}</p>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
