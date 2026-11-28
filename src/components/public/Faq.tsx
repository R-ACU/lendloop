"use client";

import { Plus } from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";

/** Short questions; the key words of each answer carry a flat highlighter mark so it can be skimmed. */
const QUESTIONS: [string, ReactNode][] = [
  [
    "Is lending really free?",
    <>
      Yes. <mark>No fees, no deposits</mark>, no subscriptions. Neighbours lend to neighbours; <mark>nobody pays to borrow</mark>.
    </>,
  ],
  [
    "What if something breaks?",
    <>
      Tell the lender and <mark>sort it out together</mark>. Lenders see who has their tool and when it is due back, and <mark>LendLoop sends the reminders</mark>.
    </>,
  ],
  [
    "Who sees what about me?",
    <>
      Signed-in neighbours see your <mark>first name, photo and block</mark>. <mark>Never</mark> your address, phone number, e-mail or exact location.
    </>,
  ],
  [
    "How do I get the Trusted Lender badge?",
    <>
      <mark>Lend reliably on your block.</mark> Neighbourhood admins set the badge, and it <mark>can&apos;t be bought</mark>.
    </>,
  ],
  [
    "What if a tool comes back late?",
    <>
      The borrower gets a <mark>friendly reminder every morning</mark> it is overdue, and <mark>the lender sees each one</mark> on the loan.
    </>,
  ],
];

/**
 * Accordion, one item open at a time. The height animates through a grid row in both directions;
 * the plus turns into an x and stays visible in every state; closed answers are inert.
 */
export function Faq() {
  const [open, setOpen] = useState(0);
  const id = useId();
  return (
    <div className="lp-acc">
      {QUESTIONS.map(([q, a], i) => (
        <div key={q} className={cn("lp-qa lp-rv", open === i && "is-open")}>
          <h3>
            <button type="button" id={`${id}-q${i}`} aria-expanded={open === i} aria-controls={`${id}-a${i}`} onClick={() => setOpen(open === i ? -1 : i)}>
              <span>{q}</span>
              <span className="lp-pm" aria-hidden>
                <Plus className="lucide" />
              </span>
            </button>
          </h3>
          <div className="lp-a" id={`${id}-a${i}`} role="region" aria-labelledby={`${id}-q${i}`} inert={open !== i}>
            <div>
              <p>{a}</p>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
