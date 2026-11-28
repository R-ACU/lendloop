import {
  ArrowRight,
  ArrowUpFromLine,
  BadgeCheck,
  CircleHelp,
  Drill,
  House,
  Image as ImageIcon,
  LayoutGrid,
  LocateOff,
  LogIn,
  MailX,
  MapPin,
  MapPinOff,
  MessageCircleHeart,
  PackageOpen,
  PhoneOff,
  PiggyBank,
  Repeat2,
  ShieldCheck,
  Sprout,
  Star,
  Trees,
  UserRound,
  Wind,
  Zap,
  type LucideIcon,
} from "lucide-react";
import Image, { type StaticImageData } from "next/image";
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { Wordmark } from "@/components/brand/Wordmark";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import camping from "@/images/camping-tent.webp";
import drill from "@/images/cordless-drill.webp";
import drillSky from "@/images/drill-sky.webp";
import fence from "@/images/fence.webp";
import handTruck from "@/images/hand-truck.webp";
import hedge from "@/images/hedge-trimmer.webp";
import ladder from "@/images/extension-ladder.webp";
import lawn from "@/images/lawn.webp";
import lea from "@/images/p-lea.webp";
import maya from "@/images/p-maya.webp";
import paddle from "@/images/paddleboard.webp";
import party from "@/images/party-tent.webp";
import priya from "@/images/p-priya.webp";
import sam from "@/images/p-sam.webp";
import shutters from "@/images/shutters.webp";
import sky from "@/images/sky.webp";
import mixer from "@/images/stand-mixer.webp";
import tom from "@/images/p-tom.webp";
import washer from "@/images/pressure-washer.webp";
import { Available } from "./Available";
import { Cloud } from "./Cloud";
import { Faq } from "./Faq";
import { CloudEdge, FooterLand, Horizon, Ribbon } from "./Landscape";
import { LandingMotion } from "./LandingMotion";

/*
 * Public landing page (signed out): one flowing landscape, sections separated by layered hills
 * instead of boxes. Marketing copy, numbers, reviews and people are invented for a fictional
 * company; the footer says so. The only live data is the list of listed tools (name and
 * category, `tools.listPublic`). Category and kit photos are brand images, not member listings.
 */

const SIGN_IN = "/sign-in";

const CATS: { label: string; img: StaticImageData; n: number }[] = [
  { label: "Power tools", img: drill, n: 412 },
  { label: "Garden", img: hedge, n: 388 },
  { label: "Ladders", img: ladder, n: 205 },
  { label: "Cleaning", img: washer, n: 176 },
  { label: "Camping", img: camping, n: 264 },
  { label: "Kitchen", img: mixer, n: 231 },
  { label: "Parties", img: party, n: 148 },
  { label: "Sports", img: paddle, n: 119 },
];

const KIT: { name: string; cat: string; img: StaticImageData; near: number; rot: number; tag: string }[] = [
  { name: "Extension ladder", cat: "Ladders & access", img: ladder, near: 9, rot: -8, tag: "ladder" },
  { name: "Cordless drill", cat: "Power tools", img: drill, near: 14, rot: 6, tag: "shutter drill" },
  { name: "Pressure washer", cat: "Cleaning", img: washer, near: 6, rot: 5, tag: "pressure washer" },
  { name: "Hand truck", cat: "Moving & transport", img: handTruck, near: 5, rot: -5, tag: "hand truck" },
];

const QUOTES: { img: StaticImageData; q: string; name: string; meta: string }[] = [
  { img: priya, q: "Borrowed shutters and a drill the night before the storm. Tom was at my door in ten minutes.", name: "Priya", meta: "Lake Loop · borrowed a drill" },
  { img: sam, q: "My pressure washer used to sit in the shed all year. Now it has a fan club.", name: "Sam", meta: "Canal Side · lent 41 times" },
  { img: lea, q: "We camped for a week with Maya's tent and stove. Spent nothing but gas money.", name: "Lea", meta: "Bayview · borrowed a tent" },
];

const SEE: { Icon: LucideIcon; label: string; r: number }[] = [
  { Icon: UserRound, label: "First name", r: -1.5 },
  { Icon: ImageIcon, label: "Profile photo", r: 1 },
  { Icon: Trees, label: "Your block", r: -0.5 },
  { Icon: BadgeCheck, label: "Trusted Lender badge", r: 1.5 },
];
const NEVER: { Icon: LucideIcon; label: string; r: number }[] = [
  { Icon: MapPinOff, label: "Street address", r: 1 },
  { Icon: PhoneOff, label: "Phone number", r: -1.5 },
  { Icon: LocateOff, label: "Exact location", r: 0.5 },
  { Icon: MailX, label: "E-mail", r: -1 },
];

/* Official Simple Icons paths (CC0), inline: the page loads nothing from other origins. */
const SOCIAL: { label: string; d: string }[] = [
  {
    label: "Instagram",
    d: "M7.0301.084c-1.2768.0602-2.1487.264-2.911.5634-.7888.3075-1.4575.72-2.1228 1.3877-.6652.6677-1.075 1.3368-1.3802 2.127-.2954.7638-.4956 1.6365-.552 2.914-.0564 1.2775-.0689 1.6882-.0626 4.947.0062 3.2586.0206 3.6671.0825 4.9473.061 1.2765.264 2.1482.5635 2.9107.308.7889.72 1.4573 1.388 2.1228.6679.6655 1.3365 1.0743 2.1285 1.38.7632.295 1.6361.4961 2.9134.552 1.2773.056 1.6884.069 4.9462.0627 3.2578-.0062 3.668-.0207 4.9478-.0814 1.28-.0607 2.147-.2652 2.9098-.5633.7889-.3086 1.4578-.72 2.1228-1.3881.665-.6682 1.0745-1.3378 1.3795-2.1284.2957-.7632.4966-1.636.552-2.9124.056-1.2809.0692-1.6898.063-4.948-.0063-3.2583-.021-3.6668-.0817-4.9465-.0607-1.2797-.264-2.1487-.5633-2.9117-.3084-.7889-.72-1.4568-1.3876-2.1228C21.2982 1.33 20.628.9208 19.8378.6165 19.074.321 18.2017.1197 16.9244.0645 15.6471.0093 15.236-.005 11.977.0014 8.718.0076 8.31.0215 7.0301.0839m.1402 21.6932c-1.17-.0509-1.8053-.2453-2.2287-.408-.5606-.216-.96-.4771-1.3819-.895-.422-.4178-.6811-.8186-.9-1.378-.1644-.4234-.3624-1.058-.4171-2.228-.0595-1.2645-.072-1.6442-.079-4.848-.007-3.2037.0053-3.583.0607-4.848.05-1.169.2456-1.805.408-2.2282.216-.5613.4762-.96.895-1.3816.4188-.4217.8184-.6814 1.3783-.9003.423-.1651 1.0575-.3614 2.227-.4171 1.2655-.06 1.6447-.072 4.848-.079 3.2033-.007 3.5835.005 4.8495.0608 1.169.0508 1.8053.2445 2.228.408.5608.216.96.4754 1.3816.895.4217.4194.6816.8176.9005 1.3787.1653.4217.3617 1.056.4169 2.2263.0602 1.2655.0739 1.645.0796 4.848.0058 3.203-.0055 3.5834-.061 4.848-.051 1.17-.245 1.8055-.408 2.2294-.216.5604-.4763.96-.8954 1.3814-.419.4215-.8181.6811-1.3783.9-.4224.1649-1.0577.3617-2.2262.4174-1.2656.0595-1.6448.072-4.8493.079-3.2045.007-3.5825-.006-4.848-.0608M16.953 5.5864A1.44 1.44 0 1 0 18.39 4.144a1.44 1.44 0 0 0-1.437 1.4424M5.8385 12.012c.0067 3.4032 2.7706 6.1557 6.173 6.1493 3.4026-.0065 6.157-2.7701 6.1506-6.1733-.0065-3.4032-2.771-6.1565-6.174-6.1498-3.403.0067-6.156 2.771-6.1496 6.1738M8 12.0077a4 4 0 1 1 4.008 3.9921A3.9996 3.9996 0 0 1 8 12.0077",
  },
  {
    label: "Facebook",
    d: "M9.101 23.691v-7.98H6.627v-3.667h2.474v-1.58c0-4.085 1.848-5.978 5.858-5.978.401 0 .955.042 1.468.103a8.68 8.68 0 0 1 1.141.195v3.325a8.623 8.623 0 0 0-.653-.036 26.805 26.805 0 0 0-.733-.009c-.707 0-1.259.096-1.675.309a1.686 1.686 0 0 0-.679.622c-.258.42-.374.995-.374 1.752v1.297h3.919l-.386 2.103-.287 1.564h-3.246v8.245C19.396 23.238 24 18.179 24 12.044c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.628 3.874 10.35 9.101 11.647Z",
  },
  {
    label: "YouTube",
    d: "M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z",
  },
];

/* Organic clip shapes (objectBoundingBox), shared by the photos. */
const BLOBS: Record<string, string> = {
  "lp-blob1": "M.52,.02C.76,.01,.95,.15,.98,.42C1.01,.68,.88,.93,.6,.98C.33,1.02,.06,.9,.02,.62C-.02,.36,.2,.03,.52,.02Z",
  "lp-blob2": "M.44,.03C.66,-.02,.92,.09,.97,.33C1.02,.55,.96,.82,.74,.94C.52,1.05,.22,.98,.08,.78C-.05,.58,.02,.3,.16,.16C.24,.08,.33,.05,.44,.03Z",
  "lp-blob3": "M.5,.04C.7,.02,.84,.12,.92,.27C1.01,.43,1,.64,.9,.8C.79,.96,.6,1.01,.42,.97C.22,.93,.05,.79,.02,.58C-.01,.37,.08,.18,.24,.1C.32,.06,.41,.05,.5,.04Z",
  "lp-blob4": "M.06,.3C.1,.1,.3,.01,.55,.02C.82,.03,.98,.2,.97,.48C.96,.74,.84,.95,.56,.98C.28,1.01,.04,.86,.02,.6C.01,.5,.03,.4,.06,.3Z",
  "lp-blobw": "M.04,.36C.06,.14,.2,.05,.38,.06C.5,.07,.58,.02,.7,.02C.86,.02,.98,.14,.98,.36C.98,.52,.95,.62,.97,.74C.99,.9,.86,.99,.68,.97C.56,.96,.46,.99,.33,.99C.14,.99,.02,.88,.02,.68C.02,.57,.03,.46,.04,.36Z",
};
const clip = (id: string): CSSProperties => ({ clipPath: `url(#${id})` });
const rot = (deg: number): CSSProperties => ({ ["--rot" as string]: `${deg}deg` });

function CtaPill() {
  return (
    <Link href={SIGN_IN} className="lp-pill lp-lime lp-big">
      Sign in to lend or borrow
      <span className="lp-arr" aria-hidden>
        <ArrowRight className="lucide" />
      </span>
    </Link>
  );
}

function Eyebrow({ Icon, children }: { Icon: LucideIcon; children: ReactNode }) {
  return (
    <span className="lp-eyebrow lp-rv">
      <Icon className="lucide" aria-hidden />
      {children}
    </span>
  );
}

function Stars() {
  return (
    <span className="lp-stars" role="img" aria-label="5 of 5 stars">
      {[0, 1, 2, 3, 4].map((i) => (
        <Star key={i} className="lucide" aria-hidden />
      ))}
    </span>
  );
}

/** Text on a circle (stickers and the Trusted Lender badge). */
function RingText({ id, r, length, text }: { id: string; r: number; length: number; text: string }) {
  return (
    <svg className="lp-ring" viewBox="0 0 200 200" aria-hidden focusable="false">
      <defs>
        <path id={id} d={`M100,100 m-${r},0 a${r},${r} 0 1,1 ${2 * r},0 a${r},${r} 0 1,1 -${2 * r},0`} />
      </defs>
      <text>
        <textPath href={`#${id}`} textLength={length} lengthAdjust="spacing">
          {text}
        </textPath>
      </text>
    </svg>
  );
}

export function PublicPage() {
  return (
    <div className="landing">
      <svg width="0" height="0" className="lp-defs" aria-hidden focusable="false">
        <defs>
          {Object.entries(BLOBS).map(([id, d]) => (
            <clipPath key={id} id={id} clipPathUnits="objectBoundingBox">
              <path d={d} />
            </clipPath>
          ))}
        </defs>
      </svg>

      {/* ------------------------------------------------------------ hero */}
      <header className="lp-hero" id="top">
        <div className="lp-hero-bg" aria-hidden>
          <Image src={lawn} alt="" fill preload sizes="100vw" quality={55} style={{ objectFit: "cover", objectPosition: "center 40%" }} />
        </div>
        <nav className="lp-nav" aria-label="Main">
          <Link href="/" className="lp-logo" aria-label="LendLoop home">
            <Wordmark mark className="lp-logo-rings" />
            <Wordmark className="lp-logo-word" />
          </Link>
          <div className="lp-links">
            <a href="#how">how it works</a>
            <a href="#tools">tools</a>
            <a href="#storm">hurricane kit</a>
            <a href="#trust">trusted lenders</a>
            <a href="#faq">faq</a>
          </div>
          <div className="lp-nav-end">
            <ThemeToggle />
            <Link href={SIGN_IN} className="lp-pill lp-lime">
              <LogIn className="lucide" aria-hidden />
              Sign in
            </Link>
          </div>
        </nav>

        <div className="lp-sticker" aria-hidden>
          <RingText id="lp-st-ring" r={76} length={470} text="FREE TO BORROW · EST. 2019 · ST. PETE, FL ·" />
          <div className="lp-mid">
            <b>free.</b>
            <small>always</small>
          </div>
        </div>

        <h1 className="lp-h1">
          <span className="sr-only">LendLoop. Borrow what you need. Lend what you don&apos;t.</span>
          <Wordmark animate />
        </h1>
        <p className="lp-hero-sub">tools for every block in florida</p>

        <Horizon className="lp-hz-hero" fills={["h-moss", "h-sage", "cream"]} seed={11} ssrHeight={300} eager />
        <Ribbon />
      </header>

      <section className="lp-sec lp-cream">
        <div className="lp-wrap lp-hero-foot">
          <div>
            <p className="lp-tag lp-rv" aria-hidden>
              borrow what you need.
              <br />
              <span>lend what you don&apos;t.</span>
            </p>
            <p className="lp-small lp-rv lp-d1">Free tool-lending between neighbours.</p>
            <div className="lp-rv lp-d2">
              <CtaPill />
            </div>
          </div>
          <div className="lp-faces-row lp-rv lp-d2">
            <span className="lp-faces">
              {[maya, tom, priya, sam].map((p, i) => (
                <Image key={i} src={p} alt="" width={52} height={52} sizes="52px" />
              ))}
            </span>
            <span>
              <b className="lp-num">11,400</b>neighbours lending
            </span>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------ how it works */}
      <section className="lp-sec lp-cream lp-how" id="how">
        <div className="lp-wrap">
          <div className="lp-sec-head">
            <div>
              <Eyebrow Icon={Repeat2}>How it works</Eyebrow>
              <h2 className="lp-disp lp-rv lp-d1">
                three steps,
                <br />
                zero receipts.
              </h2>
            </div>
            <p className="lp-lead lp-rv lp-d2">Your neighbour&apos;s drill is closer than the hardware store.</p>
          </div>
          <div className="lp-steps">
            <article className="lp-step lp-rv">
              <div className="lp-shape">
                <div className="lp-clip" style={clip("lp-blob1")}>
                  <Image src={drillSky} alt="A hand holding a cordless drill against the sky" fill sizes="(max-width: 860px) 82vw, 400px" style={{ objectFit: "cover", objectPosition: "center 35%" }} />
                </div>
                <span className="lp-n">1</span>
              </div>
              <h3>find it nearby</h3>
              <p>Search your block. Drills, ladders, tents, mixers.</p>
            </article>
            <article className="lp-step lp-rv lp-d1">
              <div className="lp-shape">
                <div className="lp-clip" style={clip("lp-blob2")}>
                  <div className="lp-fill-sage" />
                </div>
                <div className="lp-cal" aria-hidden>
                  <div className="lp-mh">
                    <span>Pick your days</span>
                    <span>3 days</span>
                  </div>
                  <div className="lp-g">
                    {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => (
                      <i key={i}>{d}</i>
                    ))}
                    {Array.from({ length: 21 }, (_, i) => i + 1).map((d) => (
                      <b key={d} className={d === 12 ? "s0" : d === 14 ? "s1" : d === 13 ? "s" : undefined}>
                        {d}
                      </b>
                    ))}
                  </div>
                </div>
                <span className="lp-n">2</span>
              </div>
              <h3>pick your dates</h3>
              <p>Ask for a range. The lender says yes in a tap.</p>
            </article>
            <article className="lp-step lp-rv lp-d2">
              <div className="lp-shape">
                <div className="lp-clip" style={clip("lp-blob3")}>
                  <Image src={fence} alt="A toolbox handed over a white fence" fill sizes="(max-width: 860px) 82vw, 400px" style={{ objectFit: "cover" }} />
                </div>
                <span className="lp-n">3</span>
              </div>
              <h3>borrow, bring back</h3>
              <p>Over the fence and back again. We send the reminders.</p>
            </article>
          </div>
        </div>
      </section>

      <Horizon from="cream" fills={["h-mist", "h-sage", "h-leaf", "forest"]} seed={4} />

      {/* ------------------------------------------------------------ available right now (live, name + category only) */}
      <section className="lp-sec lp-forest lp-avail" id="tools">
        <Available />
      </section>

      <Horizon from="forest" fills={["h-forest-2", "h-fern", "h-moss", "cream"]} seed={21} grass />

      {/* ------------------------------------------------------------ story: lawn across the boundary */}
      <section className="lp-sec lp-cream lp-story">
        <div className="lp-lawnblob lp-rv">
          <div className="lp-clip" style={clip("lp-blobw")}>
            <div className="lp-par" data-par="0.07" style={{ height: "120%" }}>
              <Image src={lawn} alt="" fill sizes="(max-width: 860px) 100vw, 94vw" quality={55} style={{ objectFit: "cover" }} />
            </div>
          </div>
          <span className="lp-ltag lp-t1 lp-pop" style={rot(-9)} aria-hidden>
            since 2019
          </span>
          <span className="lp-ltag lp-t2 lp-pop" style={rot(7)} aria-hidden>
            no yard sale needed
          </span>
          <Cloud>
            <p>
              LendLoop started on <b>one street in St. Pete</b>: a borrowed ladder and a group chat. Today <b>214 neighbourhoods</b> share what sits in
              their garages, so nobody buys a drill they use twice a year.
            </p>
            <div className="lp-sig">
              <Image src={sam} alt="" width={44} height={44} sizes="44px" />
              <span>
                <strong>Sam</strong>, lent the first ladder
              </span>
            </div>
          </Cloud>
        </div>
      </section>

      {/* ------------------------------------------------------------ numbers */}
      <section className="lp-sec lp-cream lp-stats-sec">
        <div className="lp-wrap">
          <div className="lp-sec-head">
            <div>
              <Eyebrow Icon={Sprout}>Since 2019</Eyebrow>
              <h2 className="lp-disp lp-rv lp-d1">
                small loans,
                <br />
                big numbers.
              </h2>
            </div>
          </div>
          <div className="lp-stats">
            <div className="lp-stat lp-rv">
              <span className="lp-ic">
                <Repeat2 className="lucide" aria-hidden />
              </span>
              <div className="lp-v lp-num" data-count="38000">
                38,000
              </div>
              <div className="lp-k">
                loans between neighbours<span>and counting, every day</span>
              </div>
            </div>
            <div className="lp-stat lp-rv lp-d1">
              <span className="lp-ic">
                <House className="lucide" aria-hidden />
              </span>
              <div className="lp-v lp-num" data-count="214">
                214
              </div>
              <div className="lp-k">neighbourhoods in Florida</div>
            </div>
            <div className="lp-stat lp-rv lp-d2">
              <span className="lp-ic">
                <PiggyBank className="lucide" aria-hidden />
              </span>
              <div className="lp-v lp-num" data-count="1.2" data-fmt="money">
                $1.2M
              </div>
              <div className="lp-k">kept in wallets</div>
            </div>
          </div>
        </div>
      </section>

      <Horizon from="cream" fills={["h-mist", "h-moss", "sage"]} seed={8} grass />

      {/* ------------------------------------------------------------ categories */}
      <section className="lp-sec lp-sage lp-cats-sec">
        <div className="lp-wrap">
          <div className="lp-sec-head">
            <div>
              <Eyebrow Icon={LayoutGrid}>Categories</Eyebrow>
              <h2 className="lp-disp lp-rv lp-d1">
                what&apos;s in
                <br />
                the garages.
              </h2>
            </div>
            <Link href={SIGN_IN} className="lp-pill lp-soft lp-rv lp-d2">
              All 12 categories
              <ArrowRight className="lucide" aria-hidden />
            </Link>
          </div>
          <div className="lp-cats">
            {CATS.map((c, i) => (
              <Link key={c.label} href={SIGN_IN} className={`lp-cat lp-rv${i % 4 ? ` lp-d${i % 4}` : ""}`} aria-label={`${c.label}: sign in to browse`}>
                <div className="lp-arch">
                  <Image src={c.img} alt="" fill sizes="(max-width: 860px) 46vw, 300px" style={{ objectFit: "cover" }} />
                </div>
                <div className="lp-lab">
                  <b>{c.label}</b>
                  <span className="lp-num">{c.n} tools</span>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <Horizon from="sage" fills={["h-moss", "h-mist", "cream"]} seed={31} />

      {/* ------------------------------------------------------------ hurricane story */}
      <section className="lp-sec lp-cream lp-storm" id="storm">
        <div className="lp-wrap lp-grid">
          <div className="lp-shape lp-rv lp-from-l">
            <div className="lp-clip" style={clip("lp-blob4")}>
              <div className="lp-par" data-par="0.05" style={{ height: "115%" }}>
                <Image src={shutters} alt="Neighbours putting up hurricane shutters with a ladder" fill sizes="(max-width: 860px) 100vw, 640px" style={{ objectFit: "cover" }} />
              </div>
            </div>
            <div className="lp-when lp-pop" style={rot(6)}>
              <b className="lp-num">6 min</b>
              <span>
                median walk
                <br />
                to a ladder
              </span>
            </div>
          </div>
          <div>
            <Eyebrow Icon={Wind}>Hurricane season · Jun to Nov</Eyebrow>
            <h2 className="lp-disp lp-rv lp-d1">
              hurricane season? <em>the ladder&apos;s two doors down.</em>
            </h2>
            <p className="lp-body lp-rv lp-d2">
              When a storm is on the map, every block needs the same five things at once. LendLoop spreads them out, so shutters go up on every house, not just
              the ones with a garage full of gear.
            </p>
            <div className="lp-chips lp-rv lp-d3">
              <span className="lp-schip">
                <span className="lp-ic">
                  <ArrowUpFromLine className="lucide" aria-hidden />
                </span>
                <span className="lp-num">2,900</span> ladders
              </span>
              <span className="lp-schip">
                <span className="lp-ic">
                  <Drill className="lucide" aria-hidden />
                </span>
                <span className="lp-num">4,100</span> drills
              </span>
              <span className="lp-schip">
                <span className="lp-ic">
                  <Zap className="lucide" aria-hidden />
                </span>
                <span className="lp-num">640</span> generators
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------ the kit */}
      <section className="lp-sec lp-cream lp-kit-sec">
        <div className="lp-wrap lp-grid">
          <div className="lp-collage" aria-hidden>
            {KIT.map((k, i) => (
              <div key={k.name} className={`lp-pk lp-p${i + 1} lp-pop${i ? ` lp-d${i}` : ""}`} style={rot(k.rot)}>
                <div className="lp-pkc" style={i === 1 ? clip("lp-blob2") : i === 2 ? clip("lp-blob3") : undefined}>
                  <Image src={k.img} alt="" fill sizes="(max-width: 860px) 44vw, 270px" style={{ objectFit: "cover" }} />
                </div>
                <b>{k.tag}</b>
              </div>
            ))}
            <div className="lp-stk lp-pop" style={rot(10)}>
              borrow
              <br />
              them
              <br />
              all!
            </div>
          </div>
          <div>
            <Eyebrow Icon={PackageOpen}>The LendLoop kit</Eyebrow>
            <h2 className="lp-disp lp-bigtitle lp-rv lp-d1">
              the
              <br />
              hurricane
              <br />
              kit
            </h2>
            <p className="lp-try lp-rv lp-d2">Four tools, one request, back after the storm.</p>
            <div className="lp-kit">
              {KIT.map((k, i) => (
                <div key={k.name} className={`lp-kit-it lp-rv${i ? ` lp-d${i}` : ""}`}>
                  <Image src={k.img} alt="" width={56} height={56} sizes="56px" />
                  <div>
                    <b>{k.name}</b>
                    <span>{k.cat}</span>
                  </div>
                  <span className="lp-near">
                    <MapPin className="lucide" aria-hidden />
                    {k.near} near
                  </span>
                </div>
              ))}
            </div>
            <div className="lp-rv">
              <CtaPill />
            </div>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------ testimonials */}
      <section className="lp-sec lp-cream lp-quotes-sec">
        <div className="lp-wrap">
          <div className="lp-sec-head">
            <div>
              <Eyebrow Icon={MessageCircleHeart}>Neighbours</Eyebrow>
              <h2 className="lp-disp lp-rv lp-d1">
                over the
                <br />
                fence talk.
              </h2>
            </div>
            <div className="lp-rating lp-rv lp-d2">
              <span className="lp-disp">4.9</span>
              <span>
                <Stars />
                from 9,800 reviews
              </span>
            </div>
          </div>
          <div className="lp-quotes">
            {QUOTES.map((q, i) => (
              <figure key={q.name} className={`lp-q lp-rv${i ? ` lp-d${i}` : ""}`}>
                <Image className="lp-face" src={q.img} alt="" width={92} height={92} sizes="92px" />
                <Stars />
                <blockquote>&ldquo;{q.q}&rdquo;</blockquote>
                <figcaption>
                  <b>{q.name}</b>
                  <span>{q.meta}</span>
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      </section>

      <Horizon from="cream" fills={["h-mist", "h-moss", "sage"]} seed={44} grass />

      {/* ------------------------------------------------------------ trusted lenders */}
      <section className="lp-sec lp-sage lp-trust" id="trust">
        <div className="lp-wrap lp-grid">
          <div className="lp-badge-big lp-pop" style={rot(-6)} aria-hidden>
            <RingText id="lp-tr-ring" r={82} length={508} text="TRUSTED LENDER · TRUSTED LENDER · TRUSTED LENDER ·" />
            <div className="lp-mid">
              <BadgeCheck className="lucide" />
            </div>
          </div>
          <div>
            <Eyebrow Icon={BadgeCheck}>Trusted Lenders</Eyebrow>
            <h2 className="lp-disp lp-rv lp-d1">
              the green badge
              <br />
              means something.
            </h2>
            <p className="lp-lead lp-rv lp-d2">Lenders earn it on their block, and lose it if they stop showing up. Nobody can buy it.</p>
            <div className="lp-crit lp-rv lp-d2">
              <div>
                <b className="lp-num">10+</b>
                <span>loans completed</span>
              </div>
              <div>
                <b className="lp-num">4.8</b>
                <span>stars or more</span>
              </div>
              <div>
                <b className="lp-num">0</b>
                <span>no-shows in a year</span>
              </div>
            </div>
            <div className="lp-lenders lp-rv lp-d3">
              {[
                { img: maya, name: "Maya", n: 38 },
                { img: tom, name: "Tom", n: 52 },
                { img: priya, name: "Priya", n: 27 },
              ].map((l) => (
                <span key={l.name} className="lp-tl">
                  <Image src={l.img} alt="" width={42} height={42} sizes="42px" />
                  <span>
                    <b>
                      {l.name}
                      <BadgeCheck className="lucide" aria-label="Trusted Lender" />
                    </b>
                    <span>lent {l.n} times</span>
                  </span>
                </span>
              ))}
            </div>
          </div>
        </div>
      </section>

      <Horizon from="sage" fills={["h-moss", "h-leaf", "forest"]} seed={52} />

      {/* ------------------------------------------------------------ privacy */}
      <section className="lp-sec lp-forest lp-priv">
        <div className="lp-wrap lp-grid">
          <div>
            <Eyebrow Icon={ShieldCheck}>Privacy promise</Eyebrow>
            <h2 className="lp-disp lp-rv lp-d1">
              we never show your address. <em>ever.</em>
            </h2>
            <p className="lp-body lp-rv lp-d2">You agree on the meeting spot yourselves. Neighbours only ever see a first name, a photo and your block.</p>
          </div>
          <div>
            <div className="lp-pcard lp-rv lp-from-r">
              <Image src={maya} alt="" width={72} height={72} sizes="72px" />
              <div>
                <b>maya</b>
                <span>
                  <Trees className="lucide" aria-hidden />
                  Hibiscus Row, Palmetto Park
                </span>
              </div>
              <BadgeCheck className="lucide lp-bd" aria-label="Trusted Lender" />
            </div>
            <div className="lp-plh lp-rv">Neighbours see</div>
            <ul className="lp-plist lp-rv lp-d1">
              {SEE.map(({ Icon, label, r }) => (
                <li key={label} className="lp-yes" style={{ ["--r" as string]: `${r}deg` }}>
                  <span className="lp-ic">
                    <Icon className="lucide" aria-hidden />
                  </span>
                  {label}
                </li>
              ))}
            </ul>
            <div className="lp-plh lp-rv">Nobody sees</div>
            <ul className="lp-plist lp-rv lp-d1">
              {NEVER.map(({ Icon, label, r }) => (
                <li key={label} className="lp-no" style={{ ["--r" as string]: `${r}deg` }}>
                  <span className="lp-ic">
                    <Icon className="lucide" aria-hidden />
                  </span>
                  <s>{label}</s>
                </li>
              ))}
            </ul>
          </div>
        </div>
        <div className="lp-psticker lp-pop" style={rot(8)} aria-hidden>
          <RingText id="lp-pv-ring" r={76} length={470} text="NO ADDRESS · NO PHONE · NO EXACT SPOT ·" />
          <b>ever.</b>
        </div>
      </section>

      <Horizon from="forest" fills={["h-forest-2", "h-fern", "h-moss", "cream"]} seed={63} grass />

      {/* ------------------------------------------------------------ faq */}
      <section className="lp-sec lp-cream lp-faq-sec" id="faq">
        <div className="lp-wrap lp-grid">
          <div>
            <Eyebrow Icon={CircleHelp}>FAQ</Eyebrow>
            <h2 className="lp-disp loop-rings lp-rv lp-d1">
              good
              <br />
              questions.
            </h2>
            <p className="lp-lead lp-rv lp-d2">Short answers. The rest is between neighbours.</p>
          </div>
          <Faq />
        </div>
      </section>

      {/* ------------------------------------------------------------ final call to action and footer landscape */}
      <section className="lp-final" id="final">
        <div className="lp-sky" aria-hidden>
          <Image src={sky} alt="" fill sizes="100vw" quality={65} style={{ objectFit: "cover", objectPosition: "center 30%" }} />
        </div>
        <CloudEdge />
        <div className="lp-final-in">
          <h2 className="lp-disp lp-rv">your neighbour&apos;s drill is closer than the hardware store.</h2>
          <p className="lp-rv lp-d1">Free to join. Free to borrow. Always.</p>
          <div className="lp-rv lp-d2">
            <CtaPill />
          </div>
        </div>
        <FooterLand />
        <footer className="lp-lfoot">
          <div className="lp-wrap">
            <div className="lp-fgrid">
              <div className="lp-fabout">
                <Wordmark mark className="lp-fabout-rings" />
                <p>
                  Neighbourhood tool-lending.
                  <br />
                  Est. 2019 · St. Petersburg, FL.
                </p>
              </div>
              <div>
                <h4>Borrow</h4>
                <a href="#tools">Available now</a>
                <a href="#storm">Hurricane kit</a>
                <a href="#how">How it works</a>
              </div>
              <div>
                <h4>Lend</h4>
                <a href="#trust">Trusted Lenders</a>
                <Link href={SIGN_IN}>List a tool</Link>
                <a href="#faq">If it breaks</a>
              </div>
              <div>
                <h4>LendLoop</h4>
                <a href="#faq">Privacy</a>
                <Link href={SIGN_IN}>Sign in</Link>
              </div>
              <div className="lp-social">
                {SOCIAL.map((s) => (
                  <span key={s.label} className="lp-si" role="img" aria-label={`${s.label} (fictional brand, no account)`}>
                    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden focusable="false">
                      <path d={s.d} />
                    </svg>
                  </span>
                ))}
              </div>
            </div>
            <p className="lp-flegal">
              LendLoop is a fictional company for a coding assignment. Its story, numbers, reviews and people are invented; the listed tools above come from the
              app&apos;s demo data.
            </p>
          </div>
        </footer>
      </section>
      <LandingMotion />
    </div>
  );
}
