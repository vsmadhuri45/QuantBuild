"use client";
import { useRef, useState } from "react";
import { prepareImage, type PreparedImage } from "@/lib/image-client";

export function PhotoPicker({ images, onChange, max = 4, hint }: { images: PreparedImage[]; onChange: (imgs: PreparedImage[]) => void; max?: number; hint?: string }) {
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function add(files: FileList | null) {
    if (!files?.length) return;
    setErr(null);
    setBusy(true);
    try {
      const room = max - images.length;
      const picked = Array.from(files).filter((f) => f.type.startsWith("image/")).slice(0, room);
      const prepared = await Promise.all(picked.map(prepareImage));
      onChange([...images, ...prepared]);
      if (files.length > room) setErr(`Only ${max} photos can be used. Extra photos were left out.`);
    } catch {
      setErr("Couldn't read that photo. Try a JPG or PNG.");
    } finally {
      setBusy(false);
      if (cameraRef.current) cameraRef.current.value = "";
      if (galleryRef.current) galleryRef.current.value = "";
    }
  }

  return (
    <div className="photos">
      {images.length > 0 && (
        <div className="thumbs">
          {images.map((img, i) => (
            <figure key={i} className="thumb">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={img.previewUrl} alt={`Photo ${i + 1}`} />
              <button type="button" className="thumb-x" aria-label={`Remove photo ${i + 1}`} onClick={() => onChange(images.filter((_, j) => j !== i))}>
                ×
              </button>
            </figure>
          ))}
        </div>
      )}
      {images.length < max && (
        <div className="photo-buttons">
          <button type="button" className="btn btn-primary" disabled={busy} onClick={() => cameraRef.current?.click()}>
            📷 Take photo
          </button>
          <button type="button" className="btn" disabled={busy} onClick={() => galleryRef.current?.click()}>
            Upload from gallery
          </button>
        </div>
      )}
      <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => add(e.target.files)} />
      <input ref={galleryRef} type="file" accept="image/*" multiple hidden onChange={(e) => add(e.target.files)} />
      {busy && <p className="muted">Preparing photo…</p>}
      {hint && <p className="hint">{hint}</p>}
      {err && <p className="error">{err}</p>}
    </div>
  );
}
