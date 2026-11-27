"use client";

/* eslint-disable @next/next/no-img-element -- previews of uploaded photos (Convex storage or local object URLs) */
import { useMutation } from "convex/react";
import { Camera, ImagePlus, LoaderCircle, Pencil, Plus, Send, TriangleAlert, X } from "lucide-react";
import { forwardRef, useEffect, useRef, useState } from "react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { Dropdown } from "@/components/ui/Dropdown";
import { Segmented } from "@/components/ui/Segmented";
import { useToast } from "@/components/ui/Toast";
import { CATEGORY_META, CONDITION_META, type Category, type Condition } from "@/lib/categories";
import { cn } from "@/lib/cn";
import { errorMessage } from "@/lib/errors";
import { useUpload } from "@/lib/mutations";
import { useAppQuery } from "@/lib/session";

const MAX_PHOTOS = 5;
const NAME = { min: 2, max: 60 };
const DESC_MAX = 500;

type Photo = { storageId: Id<"_storage">; url: string };

/** Add or edit a listing: up to five photos (the first is the cover), name, category, condition, description. */
export const ToolForm = forwardRef<HTMLDivElement, { editId: Id<"tools"> | null; flash: boolean; onDone: () => void }>(function ToolForm(
  { editId, flash, onDone },
  ref,
) {
  const editing = useAppQuery(api.tools.get, editId ? { toolId: editId } : "skip");
  return (
    <div ref={ref} className={cn("card form", flash && "flash")} id="tool-form">
      {editId && editing === undefined ? null : (
        <FormBody key={editId ?? "new"} editId={editId} initial={editId && editing ? editing : null} onDone={onDone} />
      )}
    </div>
  );
});

type Initial = {
  name: string;
  category: Category;
  condition: Condition;
  description: string;
  photos: { url: string | null; storageId?: Id<"_storage"> }[];
};

function FormBody({ editId, initial, onDone }: { editId: Id<"tools"> | null; initial: Initial | null; onDone: () => void }) {
  const create = useMutation(api.tools.create);
  const update = useMutation(api.tools.update);
  const upload = useUpload();
  const toast = useToast();
  const [name, setName] = useState(initial?.name ?? "");
  const [cat, setCat] = useState<Category | null>(initial?.category ?? null);
  const [cond, setCond] = useState<Condition>(initial?.condition ?? "good");
  const [desc, setDesc] = useState(initial?.description ?? "");
  const [photos, setPhotos] = useState<Photo[]>(
    () => (initial?.photos ?? []).filter((p): p is Photo => !!p.url && !!p.storageId).map((p) => ({ storageId: p.storageId, url: p.url })),
  );
  const [uploading, setUploading] = useState(0);
  const [touched, setTouched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const nameInput = useRef<HTMLInputElement>(null);
  const local = useRef<string[]>([]);

  useEffect(() => {
    const urls = local.current;
    return () => urls.forEach((u) => URL.revokeObjectURL(u));
  }, []);

  const nameError = name.trim().length < NAME.min ? "Give it a name." : name.trim().length > NAME.max ? `At most ${NAME.max} characters.` : null;
  const catError = cat ? null : "Pick a category.";
  const descError = desc.trim().length > DESC_MAX ? `At most ${DESC_MAX} characters.` : null;

  const addFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    const room = MAX_PHOTOS - photos.length - uploading;
    const list = Array.from(files).slice(0, Math.max(0, room));
    if (files.length > room) setError(`At most ${MAX_PHOTOS} photos.`);
    setUploading((n) => n + list.length);
    for (const f of list) {
      try {
        const storageId = await upload(f);
        const url = URL.createObjectURL(f);
        local.current.push(url);
        setPhotos((p) => [...p, { storageId, url }]);
      } catch (e) {
        setError(e instanceof Error && !("data" in e) ? e.message : errorMessage(e));
      } finally {
        setUploading((n) => n - 1);
      }
    }
    if (file.current) file.current.value = "";
  };

  const submit = async () => {
    setTouched(true);
    setError(null);
    if (nameError || catError || descError || !cat) {
      if (nameError) nameInput.current?.focus();
      return;
    }
    setBusy(true);
    try {
      const fields = { name: name.trim(), category: cat, condition: cond, description: desc.trim(), photoIds: photos.map((p) => p.storageId) };
      if (editId) await update({ toolId: editId, ...fields });
      else await create(fields);
      toast(editId ? "Saved" : `${fields.name} is live`, { icon: Send });
      onDone();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const slots = Array.from({ length: MAX_PHOTOS }, (_, i) => photos[i] ?? null);
  const firstEmpty = photos.length + uploading;
  return (
    <>
      <div className="card-h">
        <span className="icirc">{editId ? <Pencil className="lucide" aria-hidden /> : <Plus className="lucide" aria-hidden />}</span>
        <h2>{editId ? "Edit tool" : "New tool"}</h2>
        {editId ? (
          <button type="button" className="rbtn" data-tip="Cancel" aria-label="Cancel editing" onClick={onDone}>
            <X className="lucide" aria-hidden />
          </button>
        ) : null}
      </div>
      <div>
        <span className="field-l">Photos</span>
        <input ref={file} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={(e) => addFiles(e.target.files)} />
        <div className="slots">
          {slots.map((photo, i) =>
            photo ? (
              <div key={photo.storageId} className="slot" role="group" aria-label={i === 0 ? "Cover photo" : `Photo ${i + 1}`}>
                <img src={photo.url} alt="" />
                {i === 0 ? <span className="cov">Cover</span> : null}
                <button
                  type="button"
                  className="x"
                  aria-label={`Remove photo ${i + 1}`}
                  data-tip="Remove"
                  onClick={() => setPhotos((p) => p.filter((x) => x.storageId !== photo.storageId))}
                >
                  <X className="lucide" aria-hidden />
                </button>
              </div>
            ) : (
              <button
                key={`empty-${i}`}
                type="button"
                className="slot"
                aria-label={i === 0 ? "Add cover photo" : "Add photo"}
                onClick={() => file.current?.click()}
                disabled={i !== firstEmpty && i < firstEmpty}
              >
                {i < firstEmpty ? (
                  <span className="busy">
                    <LoaderCircle className="lucide spin" aria-hidden />
                  </span>
                ) : (
                  <>
                    <span className="icirc">{i === 0 ? <Camera className="lucide" aria-hidden /> : <ImagePlus className="lucide" aria-hidden />}</span>
                    {i === 0 ? "Cover" : null}
                  </>
                )}
              </button>
            ),
          )}
        </div>
      </div>
      <div>
        <label className="field-l" htmlFor="tool-name">
          Name
        </label>
        <input
          ref={nameInput}
          id="tool-name"
          className={cn("input", touched && nameError && "invalid")}
          value={name}
          maxLength={80}
          placeholder="e.g. Tile cutter"
          autoComplete="off"
          aria-invalid={touched && !!nameError}
          aria-describedby={touched && nameError ? "tool-name-err" : undefined}
          onChange={(e) => setName(e.target.value)}
        />
        {touched && nameError ? (
          <div className="field-err" id="tool-name-err">
            {nameError}
          </div>
        ) : null}
      </div>
      <div>
        <span className="field-l" id="tool-cat-l">
          Category
        </span>
        <Dropdown<Category>
          id="tool-cat"
          label="Category"
          variant="field"
          align="left"
          value={cat}
          onChange={setCat}
          invalid={touched && !!catError}
          options={CATEGORY_META.map((c) => ({ value: c.key, label: c.label, icon: <c.Icon className="lucide" aria-hidden /> }))}
        />
        {touched && catError ? <div className="field-err">{catError}</div> : null}
      </div>
      <div>
        <span className="field-l">Condition</span>
        <Segmented<Condition>
          label="Condition"
          className="on-inner soft full"
          value={cond}
          onChange={setCond}
          items={[...CONDITION_META].reverse().map((c) => ({ value: c.key, label: c.label }))}
        />
      </div>
      <div>
        <label className="field-l" htmlFor="tool-desc">
          Description
        </label>
        <textarea
          id="tool-desc"
          className={cn("input", descError && "invalid")}
          rows={2}
          value={desc}
          placeholder="What's included?"
          onChange={(e) => setDesc(e.target.value)}
        />
        {descError ? <div className="field-err">{descError}</div> : null}
      </div>
      {error ? (
        <div className="err" role="alert">
          <TriangleAlert className="lucide" aria-hidden />
          {error}
        </div>
      ) : null}
      <button type="button" className="btn btn-primary btn-lg btn-block" onClick={submit} disabled={busy || uploading > 0}>
        <Send className="lucide" aria-hidden />
        {editId ? "Save" : "Publish"}
      </button>
    </>
  );
}
