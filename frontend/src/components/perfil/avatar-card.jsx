import { ImagePlus, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { UserAvatar } from "@/components/user-avatar";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { app } from "@/config/app.js";
import { AVATAR_TYPES, avatarProblem, cropRect, extensionFor, outputTypeFor } from "@/lib/profile.js";
import { useRemoveAvatar, useUploadAvatar } from "@/lib/profile-queries.js";

const VIEW = 224; // lado do recorte na tela (px)
const OUT = 512; // lado da foto enviada (px)

function draw(canvas, img, side, zoom, ox, oy) {
  const { sx, sy, side: s } = cropRect(img.naturalWidth, img.naturalHeight, zoom, ox, oy);
  canvas.width = side;
  canvas.height = side;
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, sx, sy, s, s, 0, 0, side, side);
}

/** Recorte quadrado: arrastar (ou setas) para enquadrar, controle de zoom. */
function Cropper({ file, onCancel, onDone, busy }) {
  const { t } = useTranslation("perfil");
  const canvasRef = useRef(null);
  const [img, setImg] = useState(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const drag = useRef(null);
  const cancelRef = useRef(onCancel);
  cancelRef.current = onCancel;

  useEffect(() => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => setImg(image);
    image.onerror = () => {
      toast.error(t("photo.errors.read"));
      cancelRef.current();
    };
    image.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file, t]);

  useEffect(() => {
    if (img && canvasRef.current) draw(canvasRef.current, img, VIEW * 2, zoom, offset.x, offset.y);
  }, [img, zoom, offset]);

  const move = (dx, dy) => setOffset((o) => ({ x: o.x + dx, y: o.y + dy }));

  function confirm() {
    const out = document.createElement("canvas");
    draw(out, img, OUT, zoom, offset.x, offset.y);
    const type = outputTypeFor(file.type);
    out.toBlob(
      (blob) => {
        if (!blob) return toast.error(t("photo.errors.read"));
        onDone(new File([blob], `avatar.${extensionFor(type)}`, { type }));
      },
      type,
      0.92,
    );
  }

  return (
    <div className="flex flex-col items-center gap-4">
      <div
        className="relative touch-none overflow-hidden rounded-full ring-2 ring-border"
        style={{ width: VIEW, height: VIEW }}
      >
        {!img && <div className="absolute inset-0 grid place-items-center"><Spinner /></div>}
        <canvas
          ref={canvasRef}
          tabIndex={0}
          role="img"
          aria-label={t("photo.cropLabel")}
          className="size-full cursor-grab touch-none active:cursor-grabbing"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            drag.current = { x: e.clientX, y: e.clientY };
          }}
          onPointerMove={(e) => {
            if (!drag.current) return;
            // Arrastar para a direita leva a imagem para a direita: o recorte anda no sentido oposto.
            move(-(e.clientX - drag.current.x) / VIEW, -(e.clientY - drag.current.y) / VIEW);
            drag.current = { x: e.clientX, y: e.clientY };
          }}
          onPointerUp={() => (drag.current = null)}
          onKeyDown={(e) => {
            const step = 0.04;
            const keys = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
            if (keys[e.key]) {
              e.preventDefault();
              move(...keys[e.key]);
            }
          }}
        />
      </div>
      <p className="text-center text-xs text-muted-foreground">{t("photo.cropHint")}</p>
      <label className="flex w-full max-w-60 items-center gap-3 text-sm">
        <span className="shrink-0 text-muted-foreground">{t("photo.zoom")}</span>
        <input type="range" min="1" max="3" step="0.01" value={zoom} onChange={(e) => setZoom(Number(e.target.value))} className="w-full accent-primary" />
      </label>
      <div className="flex gap-2">
        <Button variant="outline" onClick={onCancel} disabled={busy}>
          {t("actions.cancel", { ns: "common" })}
        </Button>
        <Button onClick={confirm} disabled={!img || busy}>
          {busy && <Spinner />}
          {t("photo.use")}
        </Button>
      </div>
    </div>
  );
}

export function AvatarCard({ me }) {
  const { t } = useTranslation("perfil");
  const inputRef = useRef(null);
  const [picked, setPicked] = useState(null);
  const [error, setError] = useState("");
  const upload = useUploadAvatar();
  const remove = useRemoveAvatar();

  function pick(event) {
    const file = event.target.files?.[0];
    event.target.value = ""; // permite escolher o mesmo arquivo de novo
    if (!file) return;
    const problem = avatarProblem(file, app.avatarMaxMb);
    if (problem) return setError(t(`photo.errors.${problem}`, { max: app.avatarMaxMb }));
    setError("");
    setPicked(file);
  }

  function send(file) {
    upload.mutate(file, {
      onSuccess: () => {
        setPicked(null);
        setError("");
        toast.success(t("photo.saved"));
      },
      onError: (e) => setError(e.fieldErrors.avatar || e.message),
    });
  }

  function clear() {
    remove.mutate(undefined, {
      onSuccess: () => toast.success(t("photo.removed")),
      onError: (e) => setError(e.message),
    });
  }

  return (
    <section className="flex flex-col gap-4 rounded-xl border bg-card p-5" aria-labelledby="perfil-foto">
      <div>
        <h2 id="perfil-foto" className="text-base font-semibold">{t("photo.title")}</h2>
        <p className="text-sm text-muted-foreground">{t("photo.description", { max: app.avatarMaxMb })}</p>
      </div>

      {picked ? (
        <Cropper file={picked} busy={upload.isPending} onCancel={() => setPicked(null)} onDone={send} />
      ) : (
        <div className="flex flex-wrap items-center gap-4">
          <UserAvatar me={me} className="size-24 text-2xl" />
          <div className="flex flex-wrap gap-2">
            <input ref={inputRef} type="file" accept={AVATAR_TYPES.join(",")} className="sr-only" tabIndex={-1} onChange={pick} aria-label={t("photo.choose")} />
            <Button variant="outline" onClick={() => inputRef.current?.click()}>
              <ImagePlus />
              {me.avatar ? t("photo.change") : t("photo.choose")}
            </Button>
            {me.avatar && (
              <Button variant="ghost" onClick={clear} disabled={remove.isPending}>
                {remove.isPending ? <Spinner /> : <Trash2 />}
                {t("photo.remove")}
              </Button>
            )}
          </div>
        </div>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </section>
  );
}
