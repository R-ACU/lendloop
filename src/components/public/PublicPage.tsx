import {
  ArrowRight,
  ArrowUpFromLine,
  Asterisk,
  BadgeCheck,
  CircleHelp,
  Drill,
  EyeOff,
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
import { AvailableList, ToolCount } from "./AvailableList";
import { Cloud } from "./Cloud";
import { Faq } from "./Faq";
import { LandingMotion } from "./LandingMotion";

/*
 * Public landing page (signed out). Marketing copy, numbers, reviews and people on this page are
 * invented for a fictional company; the footer says so. The only live data is the list of
 * listed tools (name and category, `tools.listPublic`). Category and kit photos are brand
 * images, not member listings.
 */

const SIGN_IN = "/sign-in";

const TICKER = [
  "your neighbour's drill is closer than the hardware store",
  "hurricane season? the ladder's two doors down",
  "borrow what you need",
  "lend what you don't",
  "free since 2019",
];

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

const QUOTES: { img: StaticImageData; q: string; name: string; meta: string; tone: string }[] = [
  { img: priya, q: "Borrowed shutters and a drill the night before the storm. Tom was at my door in ten minutes.", name: "Priya", meta: "Lake Loop · borrowed a drill", tone: "" },
  { img: sam, q: "My pressure washer used to sit in the shed all year. Now it has a fan club.", name: "Sam", meta: "Canal Side · lent 41 times", tone: "lime" },
  { img: lea, q: "We camped for a week with Maya's tent and stove. Spent nothing but gas money.", name: "Lea", meta: "Bayview · borrowed a tent", tone: "sage" },
];

const SEE: { Icon: LucideIcon; label: string }[] = [
  { Icon: UserRound, label: "First name" },
  { Icon: ImageIcon, label: "Profile photo" },
  { Icon: Trees, label: "Your block" },
  { Icon: BadgeCheck, label: "Trusted Lender badge" },
];
const NEVER: { Icon: LucideIcon; label: string }[] = [
  { Icon: MapPinOff, label: "Street address" },
  { Icon: PhoneOff, label: "Phone number" },
  { Icon: LocateOff, label: "Exact location" },
  { Icon: MailX, label: "E-mail" },
];

function CtaPill({ big = true }: { big?: boolean }) {
  return (
    <Link href={SIGN_IN} className={big ? "btn btn-primary btn-lg cta" : "btn btn-primary cta"}>
      Sign in to lend or borrow
      <span className="arr" aria-hidden>
        <ArrowRight className="lucide" />
      </span>
    </Link>
  );
}

function Eyebrow({ Icon, children, className }: { Icon?: LucideIcon; children: React.ReactNode; className?: string }) {
  return (
    <span className={className ? `tag-eyebrow ${className}` : "tag-eyebrow"}>
      {Icon ? <Icon className="lucide" aria-hidden /> : null}
      {children}
    </span>
  );
}

function Stars({ n = 5 }: { n?: number }) {
  return (
    <span className="stars" aria-label={`${n} of 5 stars`}>
      {Array.from({ length: n }, (_, i) => (
        <Star key={i} className="lucide" aria-hidden />
      ))}
    </span>
  );
}

export function PublicPage() {
  return (
    <div className="landing">
      {/* ------------------------------------------------------------ hero */}
      <header className="lhero" id="top">
        <div className="hero-bg" aria-hidden>
          <Image src={lawn} alt="" fill preload sizes="100vw" quality={55} style={{ objectFit: "cover", objectPosition: "center 40%" }} />
        </div>
        <nav className="hnav" aria-label="Main">
          <Link href="/" className="logo" aria-label="LendLoop home">
            <Wordmark mark className="logo-mark" />
            <Wordmark className="logo-text" />
          </Link>
          <div className="links">
            <a href="#how">how it works</a>
            <a href="#tools">tools</a>
            <a href="#storm">hurricane kit</a>
            <a href="#trust">trusted lenders</a>
            <a href="#faq">faq</a>
          </div>
          <div className="hnav-end">
            <ThemeToggle />
            <Link href={SIGN_IN} className="btn btn-primary signin-pill">
              <LogIn className="lucide" aria-hidden />
              Sign in
            </Link>
          </div>
        </nav>

        <div className="sticker" aria-hidden>
          <svg className="ring-text" viewBox="0 0 200 200">
            <defs>
              <path id="sticker-ring" d="M100,100 m-74,0 a74,74 0 1,1 148,0 a74,74 0 1,1 -148,0" />
            </defs>
            <text>
              <textPath href="#sticker-ring" textLength="462" lengthAdjust="spacing">FREE TO BORROW · EST. 2019 · ST. PETE, FL ·</textPath>
            </text>
          </svg>
          <div className="mid">
            <b>free.</b>
            <small>always</small>
          </div>
        </div>

        <h1 className="hero-word">
          <span className="sr-only">LendLoop. Borrow what you need. Lend what you don&apos;t.</span>
          <Wordmark animate className="wm" />
        </h1>
        <p className="hero-sub">tools for every block in florida</p>

        <div className="hero-foot">
          <div className="hero-card">
            <p aria-hidden>
              Borrow what you need.
              <br />
              Lend what you don&apos;t.
              <span>Free tool-lending between neighbours.</span>
            </p>
            <CtaPill />
          </div>
          <div className="hero-faces">
            <span className="faces">
              {[maya, tom, priya, sam].map((p, i) => (
                <Image key={i} src={p} alt="" width={38} height={38} sizes="38px" />
              ))}
            </span>
            <span>
              <b className="num">11,400</b> neighbours lending
            </span>
          </div>
        </div>
      </header>

      <div className="ticker" aria-hidden>
        <div className="ticker-track">
          {[0, 1].map((k) =>
            TICKER.map((line) => (
              <span key={`${k}-${line}`}>
                {line}
                <Asterisk className="lucide" />
              </span>
            )),
          )}
        </div>
      </div>

      {/* ------------------------------------------------------------ how it works */}
      <section className="blk" id="how">
        <div className="wrap">
          <div className="sec-head">
            <div className="grow">
              <Eyebrow Icon={Repeat2} className="rv">
                How it works
              </Eyebrow>
              <h2 className="disp rv">
                three steps,
                <br />
                zero receipts.
              </h2>
            </div>
            <p className="lead rv">Your neighbour&apos;s drill is closer than the hardware store.</p>
          </div>
          <div className="steps">
            <article className="step rv">
              <div className="ph sky">
                <Image src={drillSky} alt="A hand holding a cordless drill against the sky" fill sizes="(max-width: 760px) 100vw, 420px" style={{ objectFit: "cover", objectPosition: "center 30%" }} />
                <span className="n">1</span>
              </div>
              <div className="tx">
                <h3>find it nearby</h3>
                <p>Search your block. Drills, ladders, tents, mixers.</p>
              </div>
            </article>
            <article className="step rv">
              <div className="ph sage">
                <div className="step-cal" aria-hidden>
                  <div className="cal">
                    <div className="mh">
                      <span>Pick your days</span>
                      <span className="muted">3 days</span>
                    </div>
                    <div className="g">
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
                </div>
                <span className="n">2</span>
              </div>
              <div className="tx">
                <h3>pick your dates</h3>
                <p>Ask for a range. The lender says yes in a tap.</p>
              </div>
            </article>
            <article className="step rv">
              <div className="ph">
                <Image src={fence} alt="A toolbox handed over a white fence" fill sizes="(max-width: 760px) 100vw, 420px" style={{ objectFit: "cover" }} />
                <span className="n">3</span>
              </div>
              <div className="tx">
                <h3>borrow, bring back</h3>
                <p>Over the fence and back again. We send the reminders.</p>
              </div>
            </article>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------ listed tools (live, name + category only) */}
      <section className="blk tight" id="tools">
        <div className="wrap">
          <div className="avail island rv">
            <div className="sec-head">
              <div className="grow">
                <Eyebrow className="on-island">
                  <span className="live-dot" aria-hidden />
                  Live in Palmetto Park
                </Eyebrow>
                <h2 className="disp">
                  available
                  <br />
                  right now.
                </h2>
              </div>
              <p className="lead">
                <ToolCount /> tools listed on your side of town. Sign in to see who lends them.
              </p>
            </div>
            <AvailableList />
            <div className="foot">
              <CtaPill />
              <small>
                <EyeOff className="lucide" aria-hidden />
                Lenders and blocks stay private until you sign in.
              </small>
            </div>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------ story over the lawn */}
      <section className="lawn">
        <Image src={lawn} alt="" fill sizes="100vw" quality={55} data-par="0.08" style={{ objectFit: "cover" }} />
        <span className="tag t1 pop" style={{ ["--rot" as string]: "-9deg" }} aria-hidden>
          since 2019
        </span>
        <span className="tag t2 pop" style={{ ["--rot" as string]: "7deg" }} aria-hidden>
          no yard sale needed
        </span>
        <Cloud>
          <p>
            LendLoop started on <b>one street in St. Pete</b>: a borrowed ladder and a group chat. Today <b>214 neighbourhoods</b> share what sits in
            their garages, so nobody buys a drill they use twice a year.
          </p>
          <div className="sig">
            <Image src={sam} alt="" width={44} height={44} sizes="44px" />
            <span>
              <strong>Sam</strong>, lent the first ladder
            </span>
          </div>
        </Cloud>
      </section>

      {/* ------------------------------------------------------------ numbers */}
      <section className="blk">
        <div className="wrap">
          <div className="sec-head">
            <div className="grow">
              <Eyebrow Icon={Sprout} className="rv">
                Since 2019
              </Eyebrow>
              <h2 className="disp rv">
                small loans,
                <br />
                big numbers.
              </h2>
            </div>
          </div>
          <div className="stats">
            <div className="lstat lime rv">
              <span className="ic">
                <Repeat2 className="lucide" aria-hidden />
              </span>
              <div>
                <div className="v" data-count="38000">
                  38,000
                </div>
                <div className="k">
                  loans between neighbours<span>and counting, every day</span>
                </div>
              </div>
            </div>
            <div className="lstat rv">
              <span className="ic">
                <House className="lucide" aria-hidden />
              </span>
              <div>
                <div className="v" data-count="214">
                  214
                </div>
                <div className="k">neighbourhoods in Florida</div>
              </div>
            </div>
            <div className="lstat sage rv">
              <span className="ic">
                <PiggyBank className="lucide" aria-hidden />
              </span>
              <div>
                <div className="v" data-count="1.2" data-fmt="money">
                  $1.2M
                </div>
                <div className="k">kept in wallets</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------ categories */}
      <section className="blk tight">
        <div className="wrap">
          <div className="sec-head">
            <div className="grow">
              <Eyebrow Icon={LayoutGrid} className="rv">
                Categories
              </Eyebrow>
              <h2 className="disp rv">
                what&apos;s in
                <br />
                the garages.
              </h2>
            </div>
            <Link href={SIGN_IN} className="btn btn-soft rv">
              All 12 categories
              <ArrowRight className="lucide" aria-hidden />
            </Link>
          </div>
          <div className="cats">
            {CATS.map((c) => (
              <Link key={c.label} href={SIGN_IN} className="cat rv" aria-label={`${c.label}: sign in to browse`}>
                <Image src={c.img} alt="" fill sizes="(max-width: 760px) 50vw, (max-width: 1100px) 33vw, 320px" style={{ objectFit: "cover" }} />
                <span className="lab">
                  <b>{c.label}</b>
                  <span className="num">{c.n}</span>
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------ hurricane story */}
      <section className="storm island rv" id="storm">
        <div className="ph">
          <Image src={shutters} alt="Neighbours putting up hurricane shutters with a ladder" fill sizes="(max-width: 760px) 100vw, 52vw" data-par="0.05" style={{ objectFit: "cover" }} />
          <div className="when">
            <b className="num">6 min</b>
            <span>
              median walk
              <br />
              to a ladder
            </span>
          </div>
        </div>
        <div className="tx">
          <Eyebrow Icon={Wind} className="on-island">
            Hurricane season · Jun to Nov
          </Eyebrow>
          <h2 className="disp">
            hurricane season? <em>the ladder&apos;s two doors down.</em>
          </h2>
          <p>
            When a storm is on the map, every block needs the same five things at once. LendLoop spreads them out, so shutters go up on every house, not just
            the ones with a garage full of gear.
          </p>
          <div className="chips">
            <span className="schip">
              <span className="ic">
                <ArrowUpFromLine className="lucide" aria-hidden />
              </span>
              2,900 ladders
            </span>
            <span className="schip">
              <span className="ic">
                <Drill className="lucide" aria-hidden />
              </span>
              4,100 drills
            </span>
            <span className="schip">
              <span className="ic">
                <Zap className="lucide" aria-hidden />
              </span>
              640 generators
            </span>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------ the kit */}
      <section className="blk">
        <div className="wrap box">
          <div className="collage" aria-hidden>
            {KIT.map((k, i) => (
              <div key={k.name} className={`pk pop p${i + 1}`} style={{ ["--rot" as string]: `${k.rot}deg` }}>
                <Image src={k.img} alt="" width={260} height={260} sizes="(max-width: 760px) 40vw, 260px" />
                <b>{k.tag}</b>
              </div>
            ))}
            <div className="stk pop" style={{ ["--rot" as string]: "10deg" }}>
              borrow
              <br />
              them
              <br />
              all!
            </div>
          </div>
          <div>
            <Eyebrow Icon={PackageOpen} className="rv">
              The LendLoop kit
            </Eyebrow>
            <h2 className="disp bigtitle rv">
              the
              <br />
              hurricane
              <br />
              kit
            </h2>
            <p className="try rv">Four tools, one request, back after the storm.</p>
            <div className="kit">
              {KIT.map((k) => (
                <div key={k.name} className="it rv">
                  <Image src={k.img} alt="" width={64} height={64} sizes="64px" />
                  <div className="t">
                    <b>{k.name}</b>
                    <span>{k.cat}</span>
                  </div>
                  <span className="near">
                    <MapPin className="lucide" aria-hidden />
                    {k.near} near
                  </span>
                </div>
              ))}
            </div>
            <div className="cta-row rv">
              <CtaPill />
            </div>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------ testimonials */}
      <section className="blk tight">
        <div className="wrap">
          <div className="sec-head">
            <div className="grow">
              <Eyebrow Icon={MessageCircleHeart} className="rv">
                Neighbours
              </Eyebrow>
              <h2 className="disp rv">
                over the
                <br />
                fence talk.
              </h2>
            </div>
            <div className="rating rv">
              <span className="disp">4.9</span>
              <span>
                <Stars />
                from 9,800 reviews
              </span>
            </div>
          </div>
          <div className="quotes">
            {QUOTES.map((q) => (
              <figure key={q.name} className={q.tone ? `q ${q.tone} rv` : "q rv"}>
                <Stars />
                <blockquote>&ldquo;{q.q}&rdquo;</blockquote>
                <figcaption className="qwho">
                  <Image src={q.img} alt="" width={56} height={56} sizes="56px" />
                  <span>
                    <b>{q.name}</b>
                    <span>{q.meta}</span>
                  </span>
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------ trusted lenders */}
      <section className="blk tight" id="trust">
        <div className="wrap">
          <div className="trust rv">
            <div className="badge-big pop" style={{ ["--rot" as string]: "-6deg" }} aria-hidden>
              <svg className="ring-text" viewBox="0 0 200 200">
                <defs>
                  <path id="trust-ring" d="M100,100 m-80,0 a80,80 0 1,1 160,0 a80,80 0 1,1 -160,0" />
                </defs>
                <text>
                  <textPath href="#trust-ring" textLength="500" lengthAdjust="spacing">TRUSTED LENDER · TRUSTED LENDER · TRUSTED LENDER ·</textPath>
                </text>
              </svg>
              <div className="mid">
                <BadgeCheck className="lucide" />
              </div>
            </div>
            <div>
              <Eyebrow Icon={BadgeCheck} className="on-sage">
                Trusted Lenders
              </Eyebrow>
              <h2 className="disp">
                the green badge
                <br />
                means something.
              </h2>
              <p className="lead">Lenders earn it on their block, and lose it if they stop showing up. Nobody can buy it.</p>
              <div className="crit">
                <div>
                  <b className="num">10+</b>
                  <span>loans completed</span>
                </div>
                <div>
                  <b className="num">4.8</b>
                  <span>stars or more</span>
                </div>
                <div>
                  <b className="num">0</b>
                  <span>no-shows in a year</span>
                </div>
              </div>
              <div className="lenders">
                {[
                  { img: maya, name: "Maya", n: 38 },
                  { img: tom, name: "Tom", n: 52 },
                  { img: priya, name: "Priya", n: 27 },
                ].map((l) => (
                  <span key={l.name} className="tlender">
                    <Image src={l.img} alt="" width={40} height={40} sizes="40px" />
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
        </div>
      </section>

      {/* ------------------------------------------------------------ privacy */}
      <section className="blk tight">
        <div className="wrap priv">
          <div className="lhs island rv">
            <Eyebrow Icon={ShieldCheck} className="on-island">
              Privacy promise
            </Eyebrow>
            <h2 className="disp">
              we never show your address. <em>ever.</em>
            </h2>
            <p>You agree on the meeting spot yourselves. Neighbours only ever see a first name, a photo and your block of the neighbourhood.</p>
          </div>
          <div className="rhs rv">
            <div className="pcard">
              <Image src={maya} alt="" width={72} height={72} sizes="72px" />
              <div>
                <b>maya</b>
                <span>
                  <Trees className="lucide" aria-hidden />
                  Hibiscus Row, Palmetto Park
                </span>
              </div>
              <BadgeCheck className="lucide pbadge" aria-label="Trusted Lender" />
            </div>
            <div className="plh">Neighbours see</div>
            <ul className="plist">
              {SEE.map(({ Icon, label }) => (
                <li key={label} className="y">
                  <span className="ic">
                    <Icon className="lucide" aria-hidden />
                  </span>
                  {label}
                </li>
              ))}
            </ul>
            <div className="plh">Nobody sees</div>
            <ul className="plist">
              {NEVER.map(({ Icon, label }) => (
                <li key={label} className="n">
                  <span className="ic">
                    <Icon className="lucide" aria-hidden />
                  </span>
                  <s>{label}</s>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------ faq */}
      <section className="blk tight" id="faq">
        <div className="wrap faq">
          <div>
            <Eyebrow Icon={CircleHelp} className="rv">
              FAQ
            </Eyebrow>
            <h2 className="disp loop-rings rv">
              good
              <br />
              questions.
            </h2>
          </div>
          <Faq />
        </div>
      </section>

      {/* ------------------------------------------------------------ final call to action */}
      <section className="final">
        <Image src={sky} alt="" fill sizes="100vw" quality={65} data-par="0.06" style={{ objectFit: "cover" }} />
        <div className="final-in">
          <h2 className="disp rv">your neighbour&apos;s drill is closer than the hardware store.</h2>
          <p className="rv">Free to join. Free to borrow. Always.</p>
          <div className="rv">
            <CtaPill />
          </div>
        </div>
      </section>

      <footer className="lfoot">
        <div className="wrap">
          <div className="fgrid">
            <div className="fabout">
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
          </div>
          <div className="fword rv">
            <Wordmark className="wm" />
          </div>
          <p className="flegal">
            LendLoop is a fictional company for a coding assignment. Its story, numbers, reviews and people are invented; the listed tools above come from the
            app&apos;s demo data.
          </p>
        </div>
      </footer>
      <LandingMotion />
    </div>
  );
}
