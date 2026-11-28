"use client";

import { useMutation } from "convex/react";
import { ArrowLeft, ArrowRight, CalendarRange, Camera, Check, Repeat2, Search, ShieldCheck, Trees, TriangleAlert } from "lucide-react";
import Image from "next/image";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { api } from "../../../convex/_generated/api";
import { Wordmark } from "@/components/brand/Wordmark";
import { Avatar } from "@/components/ui/Avatar";
import { Sheet } from "@/components/ui/Sheet";
import handoff from "@/images/handoff.webp";
import fence from "@/images/fence.webp";
import shutters from "@/images/shutters.webp";
import { AREA_META, type Area } from "@/lib/areas";
import { cn } from "@/lib/cn";
import { errorMessage } from "@/lib/errors";
import { useUpload } from "@/lib/mutations";
import { useSession, type Me } from "@/lib/session";

/** Skipping hides the flow for this browser session only; the next session asks again. */
const SKIP_KEY = "lendloop-onboarding-skipped";
const PHOTOS = [handoff, shutters, fence];
/** Where each photo is cropped in the tall frame: the faces and hands, not the middle. */
const FOCUS = ["24% 50%", "50% 50%", "50% 50%"];
const STEPS = 3;

/**
 * First sign-in: shows the three-step welcome until `users.completeOnboarding` has run.
 * Mounted once in the app shell.
 */
export function OnboardingGate() {
  const { me } = useSession();
  const [open, setOpen] = useState(false);
  const shown = useRef(false);

  useEffect(() => {
    if (shown.current || !me || me.onboardedAt !== null) return;
    if (sessionStorage.getItem(SKIP_KEY) === "1") return;
    shown.current = true;
    const t = setTimeout(() => setOpen(true), 0);
    return () => clearTimeout(t);
  }, [me]);

  if (!me) return null;
  return (
    <Sheet
      open={open}
      onClose={() => {
        sessionStorage.setItem(SKIP_KEY, "1");
        setOpen(false);
      }}
      label="Welcome to LendLoop"
      className="onb-sheet"
      panelClassName="onb"
    >
      <Flow
        me={me}
        onSkip={() => {
          sessionStorage.setItem(SKIP_KEY, "1");
          setOpen(false);
        }}
        onDone={() => setOpen(false)}
      />
    </Sheet>
  );
}

function Flow({ me, onSkip, onDone }: { me: Me; onSkip: () => void; onDone: () => void }) {
  const [step, setStep] = useState(0);
  const [area, setArea] = useState<Area | null>(me.area);
  const [firstName, setFirstName] = useState(me.firstName);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const complete = useMutation(api.users.completeOnboarding);

  const next = () => {
    setError(null);
    if (step === 1 && !area) return setError("Pick your block to go on.");
    setStep((s) => Math.min(STEPS - 1, s + 1));
  };

  const finish = async () => {
    if (!area) {
      setStep(1);
      return setError("Pick your block to go on.");
    }
    if (!firstName.trim()) return setError("Tell your neighbours your first name.");
    setBusy(true);
    setError(null);
    try {
      await complete({ area, firstName: firstName.trim() });
      onDone();
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  };

  return (
    <>
      <div className="onb-photo">
        <span className="onb-mark">
          <Wordmark className="logo-text" title="LendLoop" />
        </span>
        {PHOTOS.map((src, i) => (
          <Image key={i} src={src} alt="" fill sizes="(max-width: 760px) 100vw, 460px" className={i === step ? "on" : ""} style={{ "--focus": FOCUS[i] } as CSSProperties} priority={i === 0} />
        ))}
      </div>
      <form
        className="onb-body"
        onSubmit={(e) => {
          e.preventDefault();
          if (step < STEPS - 1) next();
          else void finish();
        }}
      >
        <div className="onb-head">
          <div className="onb-bars" role="progressbar" aria-label="Welcome steps" aria-valuemin={1} aria-valuemax={STEPS} aria-valuenow={step + 1}>
            {Array.from({ length: STEPS }, (_, i) => (
              <i key={i} className={i === step ? "on" : i < step ? "done" : ""} />
            ))}
          </div>
          <button type="button" className="onb-skip" onClick={onSkip}>
            Skip for now
          </button>
        </div>

        {step === 0 ? <HowItWorks key="how" /> : null}
        {step === 1 ? <PickBlock key="block" area={area} onPick={(a) => {
          setArea(a);
          setError(null);
        }} /> : null}
        {step === 2 ? <SayHi key="hi" me={me} firstName={firstName} onName={setFirstName} onError={setError} /> : null}

        {error ? (
          <div className="err" role="alert" style={{ marginBottom: 12 }}>
            <TriangleAlert className="lucide" aria-hidden />
            {error}
          </div>
        ) : null}
        <div className="onb-foot">
          {step > 0 ? (
            <button type="button" className="btn btn-soft btn-lg" onClick={() => {
                setError(null);
                setStep(step - 1);
              }}>
              <ArrowLeft className="lucide" aria-hidden />
              Back
            </button>
          ) : null}
          <span className="grow" />
          {step < STEPS - 1 ? (
            <button type="submit" className="btn btn-primary btn-lg">
              Next
              <ArrowRight className="lucide" aria-hidden />
            </button>
          ) : (
            <button type="submit" className="btn btn-primary btn-lg" disabled={busy}>
              <Check className="lucide" aria-hidden />
              Start browsing
            </button>
          )}
        </div>
      </form>
    </>
  );
}

function HowItWorks() {
  const rows = [
    { Icon: Search, title: "Find it nearby", text: "Ladders, tents, drills. On your block or the next." },
    { Icon: CalendarRange, title: "Pick your dates", text: "Ask for the days you need. The owner says yes." },
    { Icon: Repeat2, title: "Hand over, bring back", text: "Meet at a public spot or their gate. Return it, done." },
  ];
  return (
    <div className="onb-step">
      <h2 className="onb-h">borrow from next door.</h2>
      <p className="onb-sub">Free, between neighbours in Palmetto Park.</p>
      <div className="onb-how">
        {rows.map(({ Icon, title, text }) => (
          <div key={title}>
            <span className="n" aria-hidden>
              <Icon className="lucide" />
            </span>
            <span>
              <b>{title}</b>
              <small>{text}</small>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function PickBlock({ area, onPick }: { area: Area | null; onPick: (a: Area) => void }) {
  return (
    <div className="onb-step">
      <h2 className="onb-h">pick your block.</h2>
      <div className="picks" role="radiogroup" aria-label="Your block">
        {AREA_META.map((a) => (
          <label key={a.key} className="pick">
            <input type="radio" name="area" value={a.key} checked={area === a.key} onChange={() => onPick(a.key)} />
            <span className="icirc" aria-hidden>
              <Trees className="lucide" />
            </span>
            {a.label}
          </label>
        ))}
      </div>
      <div className="onb-safe">
        <span className="icirc" aria-hidden>
          <ShieldCheck className="lucide" />
        </span>
        Neighbours see your block, never your address. We never ask for it.
      </div>
    </div>
  );
}

function SayHi({ me, firstName, onName, onError }: { me: Me; firstName: string; onName: (v: string) => void; onError: (e: string | null) => void }) {
  const upload = useUpload();
  const setAvatar = useMutation(api.users.setAvatar);
  const input = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    onError(null);
    try {
      await setAvatar({ storageId: await upload(file) });
    } catch (e) {
      onError(errorMessage(e));
    } finally {
      setUploading(false);
      if (input.current) input.current.value = "";
    }
  };

  return (
    <div className="onb-step">
      <h2 className="onb-h">say hi.</h2>
      <div className="onb-me">
        <span className="onb-av">
          <Avatar member={{ firstName: firstName || me.firstName, avatarUrl: me.avatarUrl, accent: me.accent }} size="xl" alt="" />
          <button
            type="button"
            className={cn("rbtn go", uploading && "busy")}
            aria-label={me.avatarUrl ? "Change photo" : "Add a photo"}
            data-tip="Optional"
            onClick={() => input.current?.click()}
            disabled={uploading}
          >
            <Camera className="lucide" aria-hidden />
          </button>
        </span>
        <span className="t">
          <b>{me.avatarUrl ? "Looking good" : "Add a photo"}</b>
          <small>Optional. Neighbours lend more easily to a face.</small>
        </span>
        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => void pick(e.target.files?.[0])} />
      </div>
      <div className="onb-field">
        <label className="hand-lbl" htmlFor="onb-name">
          <span>First name</span>
        </label>
        <input id="onb-name" className="input" maxLength={40} autoComplete="given-name" value={firstName} onChange={(e) => onName(e.target.value)} />
      </div>
    </div>
  );
}
