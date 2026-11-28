"use client";

/* eslint-disable @next/next/no-img-element -- photos come from Convex storage URLs */
import { useMutation } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import {
  ArrowDownLeft,
  ArrowLeft,
  ArrowUpRight,
  BadgeCheck,
  CalendarHeart,
  Camera,
  Check,
  HandHelping,
  History,
  Image as ImageIcon,
  LoaderCircle,
  Map as MapIcon,
  Package,
  Palette,
  Pencil,
  Trash2,
  Trees,
  TriangleAlert,
  Upload,
  UserRound,
} from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useRef, useState } from "react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { ToolTile } from "@/components/tools/ToolTile";
import { Avatar } from "@/components/ui/Avatar";
import { Dropdown } from "@/components/ui/Dropdown";
import { CountUp } from "@/components/ui/CountUp";
import { Rise } from "@/components/ui/Rise";
import { Thumb } from "@/components/ui/Thumb";
import { useToast } from "@/components/ui/Toast";
import { ACCENTS, accentClass, type Accent } from "@/lib/accents";
import { AREA_META, area, type Area } from "@/lib/areas";
import { cn } from "@/lib/cn";
import { fmtDay, yearOf } from "@/lib/dates";
import { errorMessage } from "@/lib/errors";
import { EntranceContext, useDelayed, useFirstVisit } from "@/lib/motion";
import { useUpload } from "@/lib/mutations";
import { useAppQuery, useSession } from "@/lib/session";

const BIO_MAX = 160;

/** /members/[id]: a neighbour's page (or your own, when the id is yours). */
export function MemberPageView() {
  const params = useParams<{ id: string }>();
  const userId = params.id as Id<"users">;
  const first = useFirstVisit(`member:${userId}`);
  return (
    <EntranceContext.Provider value={first}>
      <Member key={userId} userId={userId} />
    </EntranceContext.Provider>
  );
}

/** /me: your own page, editable. */
export function MyPageView() {
  const { me } = useSession();
  const first = useFirstVisit("me");
  if (!me) return null;
  return (
    <EntranceContext.Provider value={first}>
      <Member userId={me._id} />
    </EntranceContext.Provider>
  );
}

type Profile = NonNullable<FunctionReturnType<typeof api.users.profile>>;

function Member({ userId }: { userId: Id<"users"> }) {
  const profile = useAppQuery(api.users.profile, { userId });
  const slow = useDelayed(profile === undefined);
  const [editing, setEditing] = useState(false);
  if (profile === undefined) {
    return slow ? <div className="sk" style={{ height: 460, borderRadius: 30, marginTop: 74 }} aria-busy="true" /> : null;
  }
  if (profile === null) {
    return (
      <div className="card state-card" style={{ marginTop: 24 }}>
        <span className="icirc">
          <UserRound className="lucide" aria-hidden />
        </span>
        <b>No such neighbour</b>
        <Link href="/browse" className="btn btn-soft">
          <ArrowLeft className="lucide" aria-hidden />
          Browse
        </Link>
      </div>
    );
  }
  return editing && profile.isMe ? (
    <EditPage profile={profile} onDone={() => setEditing(false)} />
  ) : (
    <MemberPage profile={profile} onEdit={() => setEditing(true)} />
  );
}

function Stats({ profile }: { profile: Profile }) {
  const stats = [
    { label: "Tools", value: profile.counts.listed, Icon: Package },
    { label: "Lent", value: profile.counts.lent, Icon: ArrowUpRight },
    { label: "Borrowed", value: profile.counts.borrowed, Icon: ArrowDownLeft },
  ];
  return (
    <div className="mstats">
      {stats.map(({ label, value, Icon }) => (
        <div key={label} className="inner mstat">
          <span className="icirc">
            <Icon className="lucide" aria-hidden />
          </span>
          <div>
            <CountUp className="big num" value={value} />
            <div className="lab">{label}</div>
          </div>
        </div>
      ))}
    </div>
  );
}

function RecentlyLent({ profile }: { profile: Profile }) {
  return (
    <Rise className="card" delay={140}>
      <div className="card-h">
        <span className="icirc">
          <History className="lucide" aria-hidden />
        </span>
        <h2>Recently lent</h2>
      </div>
      <div className="histc">
        {profile.recentlyLent.length === 0 ? (
          <div className="done-note">Nothing yet</div>
        ) : (
          profile.recentlyLent.map((row) => (
            <Link key={row._id} href={`/tools/${row.tool._id}`} className="hrow">
              <Thumb url={row.tool.photoUrl} name={row.tool.name} cat={row.tool.category} />
              <span className="t">
                <b>{row.tool.name}</b>
                <small>
                  <Avatar member={row.borrower} size="xs" alt="" />
                  {row.borrower.firstName}
                </small>
              </span>
              <span className="when">{fmtDay(row.startDate)}</span>
            </Link>
          ))
        )}
      </div>
    </Rise>
  );
}

function Cover({ url, children, editing }: { url: string | null; children?: React.ReactNode; editing?: boolean }) {
  return (
    <div className={cn("cover", editing && "editing-ring")}>
      {url ? (
        <img src={url} alt="" />
      ) : (
        <span className="cover-art" aria-hidden>
          <Trees className="lucide" />
        </span>
      )}
      {children}
    </div>
  );
}

function MemberPage({ profile, onEdit }: { profile: Profile; onEdit: () => void }) {
  const borrowable = profile.tools.find((t) => t.availability.state === "available") ?? profile.tools[0];
  return (
    <div className={accentClass(profile.accent)}>
      <div className="crumbs">
        <Link href="/browse" className="back">
          <span className="icirc">
            <ArrowLeft className="lucide" aria-hidden />
          </span>
          {profile.isMe ? "Home" : "Neighbours"}
        </Link>
      </div>
      <Rise className="card mhead">
        <Cover url={profile.coverUrl} />
        <div className="mrow">
          <div className="mav">
            <Avatar member={profile} size="xl" />
          </div>
          <div className="mname">
            <h1>
              {profile.firstName}
              {profile.trustedLender ? (
                <span className="badge-t lg">
                  <BadgeCheck className="lucide" aria-hidden />
                  Trusted Lender
                </span>
              ) : null}
            </h1>
            <div className="meta">
              <span className="chip">
                <Trees className="lucide" aria-hidden />
                {profile.area ? `${area(profile.area).label}, ${profile.neighbourhood}` : profile.neighbourhood}
              </span>
              <span className="chip">
                <CalendarHeart className="lucide" aria-hidden />
                Since {yearOf(profile.memberSince)}
              </span>
            </div>
            {profile.bio ? <p className="bio">{profile.bio}</p> : null}
          </div>
          <div className="mactions">
            {profile.isMe ? (
              <button type="button" className="btn btn-soft" onClick={onEdit}>
                <Pencil className="lucide" aria-hidden />
                Edit profile
              </button>
            ) : borrowable ? (
              <Link href={`/tools/${borrowable._id}`} className="btn btn-primary">
                <HandHelping className="lucide" aria-hidden />
                Borrow
              </Link>
            ) : null}
          </div>
        </div>
        <Stats profile={profile} />
      </Rise>
      <div className="mlay" style={{ marginTop: 16 }}>
        <div>
          <ToolsGrid profile={profile} />
        </div>
        <div className="stack-16">
          <RecentlyLent profile={profile} />
        </div>
      </div>
    </div>
  );
}

function ToolsGrid({ profile }: { profile: Profile }) {
  return (
    <>
      <div className="sec-h" style={{ margin: "4px 0 0" }}>
        <h2>
          {profile.isMe ? "Your tools" : `${profile.firstName}'s tools`} <span className="count-pill">{profile.tools.length}</span>
        </h2>
      </div>
      {profile.tools.length === 0 ? (
        <div className="card state-card" style={{ marginTop: 16 }}>
          <b>No tools listed</b>
          {profile.isMe ? (
            <Link href="/listings?new=1" className="btn btn-soft">
              Add one
            </Link>
          ) : null}
        </div>
      ) : (
        <div className="shop">
          {profile.tools.map((tool, i) => (
            <ToolTile key={tool._id} tool={tool} showLender={false} showCount delay={100 + Math.min(i, 9) * 40} />
          ))}
        </div>
      )}
    </>
  );
}

/* ------------------------------------------------------------------ own page, edit mode */

function EditPage({ profile, onDone }: { profile: Profile; onDone: () => void }) {
  const toast = useToast();
  const upload = useUpload();
  const updateProfile = useMutation(api.users.updateProfile);
  const setAvatar = useMutation(api.users.setAvatar);
  const setCover = useMutation(api.users.setCover);
  const [bio, setBio] = useState(profile.bio ?? "");
  const [accent, setAccent] = useState<Accent>(profile.accent);
  const [block, setBlock] = useState<Area | null>(profile.area);
  const [busy, setBusy] = useState<null | "save" | "avatar" | "cover">(null);
  const [error, setError] = useState<string | null>(null);
  const avatarInput = useRef<HTMLInputElement>(null);
  const coverInput = useRef<HTMLInputElement>(null);

  const replace = async (kind: "avatar" | "cover", file: File | undefined) => {
    if (!file) return;
    setBusy(kind);
    setError(null);
    try {
      const storageId = await upload(file);
      await (kind === "avatar" ? setAvatar : setCover)({ storageId });
      toast(kind === "avatar" ? "Photo updated" : "Cover updated", { icon: ImageIcon });
    } catch (e) {
      setError(e instanceof Error && !("data" in e) ? e.message : errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const save = async () => {
    if (bio.trim().length > BIO_MAX) {
      setError(`Bio can be at most ${BIO_MAX} characters.`);
      return;
    }
    setBusy("save");
    setError(null);
    try {
      await updateProfile({ bio: bio.trim() || null, accent, area: block });
      toast("Profile saved");
      onDone();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const preview = { ...profile, accent };
  return (
    <div className={accentClass(accent)}>
      <div className="page-h">
        <div className="grow">
          <div className="eyebrow">
            <Pencil className="lucide" aria-hidden />
            Editing
          </div>
          <h1>Your page</h1>
        </div>
        <div className="editbar">
          <button type="button" className="btn btn-card" onClick={onDone}>
            Cancel
          </button>
          <button type="button" className="btn btn-primary" onClick={save} disabled={busy !== null}>
            <Check className="lucide" aria-hidden />
            Save
          </button>
        </div>
      </div>
      <input ref={avatarInput} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => replace("avatar", e.target.files?.[0])} />
      <input ref={coverInput} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => replace("cover", e.target.files?.[0])} />
      <Rise className="card mhead">
        <Cover url={profile.coverUrl} editing>
          <div className="cover-edit">
            <button type="button" className="btn" onClick={() => coverInput.current?.click()} disabled={busy === "cover"}>
              {busy === "cover" ? <LoaderCircle className="lucide spin" aria-hidden /> : <ImageIcon className="lucide" aria-hidden />}
              <span>Change cover</span>
            </button>
          </div>
        </Cover>
        <div className="mrow">
          <div className="mav">
            <Avatar member={preview} size="xl" />
            <button type="button" className="rbtn" data-tip="Change photo" aria-label="Change photo" onClick={() => avatarInput.current?.click()} disabled={busy === "avatar"}>
              {busy === "avatar" ? <LoaderCircle className="lucide spin" aria-hidden /> : <Camera className="lucide" aria-hidden />}
            </button>
          </div>
          <div className="mname">
            <h1>{profile.firstName}</h1>
            <div className="meta">
              <span className="chip">
                <Trees className="lucide" aria-hidden />
                {profile.neighbourhood}
              </span>
              <span className="chip">
                <CalendarHeart className="lucide" aria-hidden />
                Since {yearOf(profile.memberSince)}
              </span>
            </div>
            <div className="biofield">
              <textarea
                className={cn("input", bio.length > BIO_MAX && "invalid")}
                rows={1}
                value={bio}
                placeholder="A line about you"
                aria-label="Bio"
                onChange={(e) => setBio(e.target.value)}
              />
              <div className="bio-count">
                {bio.length} / {BIO_MAX}
              </div>
            </div>
          </div>
        </div>
        <Stats profile={profile} />
      </Rise>
      {error ? (
        <div className="err" role="alert" style={{ marginTop: 16 }}>
          <TriangleAlert className="lucide" aria-hidden />
          {error}
        </div>
      ) : null}
      <div className="mlay" style={{ marginTop: 16 }}>
        <div>
          <ToolsGrid profile={profile} />
        </div>
        <div className="stack-16">
          <Rise className="card editpanel" delay={100}>
            <div className="card-h">
              <span className="icirc">
                <Palette className="lucide" aria-hidden />
              </span>
              <h2>Page accent</h2>
            </div>
            <div className="swatches" role="radiogroup" aria-label="Page accent">
              {ACCENTS.map((a) => (
                <button
                  key={a.key}
                  type="button"
                  role="radio"
                  aria-checked={a.key === accent}
                  aria-label={a.label}
                  data-tip={a.label}
                  className={cn("sw", `sw-${a.key}`, a.key === accent && "on")}
                  onClick={() => setAccent(a.key)}
                >
                  <Check className="lucide" aria-hidden />
                </button>
              ))}
            </div>
            <div>
              <span className="lbl">Profile photo</span>
              <div className="photo-row">
                <Avatar member={preview} size="lg" />
                <button type="button" className="btn btn-soft" onClick={() => avatarInput.current?.click()} disabled={busy === "avatar"}>
                  <Upload className="lucide" aria-hidden />
                  Upload
                </button>
                {profile.avatarUrl ? (
                  <button
                    type="button"
                    className="rbtn danger"
                    data-tip="Remove"
                    aria-label="Remove photo"
                    onClick={async () => {
                      try {
                        await setAvatar({ storageId: null });
                        toast("Photo removed", { icon: Trash2 });
                      } catch (e) {
                        setError(errorMessage(e));
                      }
                    }}
                  >
                    <Trash2 className="lucide" aria-hidden />
                  </button>
                ) : null}
              </div>
            </div>
            <div>
              <span className="lbl">Your block</span>
              <Dropdown
                variant="field"
                align="left"
                label="Your block"
                placeholder="Pick your block"
                leading={<MapIcon className="lucide" aria-hidden />}
                options={AREA_META.map((a) => ({ value: a.key, label: a.label }))}
                value={block}
                onChange={setBlock}
              />
            </div>
            <div>
              <span className="lbl">Shown to neighbours</span>
              <div className="incl">
                <span className="chip">
                  <UserRound className="lucide" aria-hidden />
                  First name
                </span>
                <span className="chip">
                  <ImageIcon className="lucide" aria-hidden />
                  Photo
                </span>
                <span className="chip">
                  <Trees className="lucide" aria-hidden />
                  Neighbourhood
                </span>
                <span className="chip">
                  <MapIcon className="lucide" aria-hidden />
                  Block, never the address
                </span>
              </div>
            </div>
          </Rise>
          <RecentlyLent profile={profile} />
        </div>
      </div>
    </div>
  );
}
