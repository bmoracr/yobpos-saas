"use client";

import { useRef, useState } from "react";
import { Upload, Trash2, ImageIcon } from "lucide-react";
import { StoreBadge } from "@/components/StoreBadge";

interface LogoUploaderProps {
  storeName: string;
  brandColor: string;
  logoInitials: string;
  logoUrl: string;
  onChangeLogoUrl: (nextUrl: string) => void;
}

export function LogoUploader({
  storeName,
  brandColor,
  logoInitials,
  logoUrl,
  onChangeLogoUrl,
}: LogoUploaderProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState("");
  const [processing, setProcessing] = useState(false);

  async function processFile(file: File) {
    setError("");
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      setError("Usa una imagen PNG, JPG o WebP.");
      return;
    }
    if (file.size > 6 * 1024 * 1024) {
      setError("La imagen es muy pesada (máximo 6 MB).");
      return;
    }

    setProcessing(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error("No se pudo leer el archivo."));
        reader.onload = () => {
          const img = new Image();
          img.onerror = () => reject(new Error("Formato de imagen inválido."));
          img.onload = () => {
            const size = 256;
            const canvas = document.createElement("canvas");
            canvas.width = size;
            canvas.height = size;
            const ctx = canvas.getContext("2d");
            if (!ctx) {
              reject(new Error("No se pudo procesar el lienzo."));
              return;
            }
            ctx.fillStyle = "#ffffff";
            ctx.fillRect(0, 0, size, size);

            const scale = Math.min(size / img.width, size / img.height);
            const w = img.width * scale;
            const h = img.height * scale;
            const dx = (size - w) / 2;
            const dy = (size - h) / 2;
            ctx.drawImage(img, dx, dy, w, h);

            let out = canvas.toDataURL("image/webp", 0.86);
            if (!out.startsWith("data:image/webp") || out.length > 240_000) {
              out = canvas.toDataURL("image/jpeg", 0.84);
            }
            if (out.length > 240_000) {
              out = canvas.toDataURL("image/jpeg", 0.65);
            }
            resolve(out);
          };
          img.src = String(reader.result);
        };
        reader.readAsDataURL(file);
      });

      onChangeLogoUrl(dataUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo procesar el logo.");
    } finally {
      setProcessing(false);
    }
  }

  return (
    <div className="space-y-2">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          const file = e.dataTransfer.files?.[0];
          if (file) processFile(file);
        }}
        className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-dashed p-3.5 transition ${
          dragging
            ? "border-emerald-500 bg-emerald-50/70"
            : "border-slate-200 bg-white"
        }`}
      >
        <div className="flex items-center gap-3">
          <StoreBadge
            name={storeName || "Mi Negocio"}
            brandColor={brandColor}
            logoInitials={logoInitials}
            logoUrl={logoUrl}
            size="lg"
          />
          <div>
            <p className="text-xs font-bold text-slate-900">
              {logoUrl ? "Logotipo cargado" : "Sube el logotipo de tu negocio"}
            </p>
            <p className="text-[11px] text-slate-500">
              Arrastra una imagen o haz clic (PNG, JPG o WebP · optimizado a 256×256)
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <input
            ref={inputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) processFile(file);
              e.target.value = "";
            }}
          />
          <button
            type="button"
            disabled={processing}
            onClick={() => inputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-800 hover:bg-slate-100 cursor-pointer"
          >
            {logoUrl ? <ImageIcon className="h-3.5 w-3.5 text-emerald-600" /> : <Upload className="h-3.5 w-3.5 text-emerald-600" />}
            <span>{processing ? "Optimizando..." : logoUrl ? "Cambiar logo" : "Subir logotipo"}</span>
          </button>

          {logoUrl && (
            <button
              type="button"
              onClick={() => onChangeLogoUrl("")}
              className="inline-flex items-center gap-1 rounded-xl border border-red-200 bg-red-50 px-2.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-100 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Quitar logo</span>
            </button>
          )}
        </div>
      </div>

      {error && <p className="text-xs font-semibold text-red-600">{error}</p>}
    </div>
  );
}
