"use client";

import { createContext, useActionState, useContext, useEffect, useRef, useState, useTransition } from "react";
import type { FormState } from "@/lib/action";
import { compressToWebp, uploadFile } from "@/lib/client-upload";
import type { UploadKind } from "@/lib/limits";

const PendingCtx = createContext(false);
export const usePending = () => useContext(PendingCtx);

export function SubmitButton({
  children,
  pendingText = "Memproses…",
  className = "btn-primary",
}: {
  children: React.ReactNode;
  pendingText?: string;
  className?: string;
}) {
  const pending = usePending();
  return (
    <button type="submit" disabled={pending} className={className}>
      {pending ? pendingText : children}
    </button>
  );
}

interface UploadSpec {
  /** name input file di form */
  field: string;
  kind: UploadKind;
  /** kompres jadi WebP <= 200 KB sebelum upload (gambar soal) */
  webp?: boolean;
}

/**
 * Form generik untuk server action: menampilkan error/sukses, konfirmasi, reset, dan
 * (opsional) upload file langsung ke storage sebelum action dipanggil.
 * Hasil upload dikirim ke action sebagai `${field}Path`, `${field}Size`, `${field}Name`.
 */
export function ActionForm({
  action,
  children,
  className,
  confirm,
  upload,
  resetOnSuccess = true,
}: {
  action: (prev: FormState, fd: FormData) => Promise<FormState>;
  children: React.ReactNode;
  className?: string;
  confirm?: string;
  upload?: UploadSpec;
  resetOnSuccess?: boolean;
}) {
  const [state, formAction, isPending] = useActionState(action, {});
  const [busy, setBusy] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const ref = useRef<HTMLFormElement>(null);
  const [, startTransition] = useTransition();

  useEffect(() => {
    if (state.ok && resetOnSuccess) ref.current?.reset();
  }, [state, resetOnSuccess]);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (confirm && !window.confirm(confirm)) return;
    // Sertakan name/value tombol submit yang ditekan (mis. pilihan mode).
    const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLElement | null;
    const fd = new FormData(e.currentTarget, submitter);
    setLocalError(null);

    if (upload) {
      const file = fd.get(upload.field);
      fd.delete(upload.field);
      if (file instanceof File && file.size > 0) {
        setBusy(true);
        try {
          const prepared = upload.webp ? await compressToWebp(file) : file;
          const up = await uploadFile(upload.kind, prepared);
          fd.set(`${upload.field}Path`, up.path);
          fd.set(`${upload.field}Size`, String(up.size));
          fd.set(`${upload.field}Name`, file.name);
        } catch (err) {
          setLocalError(err instanceof Error ? err.message : "Upload gagal.");
          setBusy(false);
          return;
        }
        setBusy(false);
      }
    }
    startTransition(() => formAction(fd));
  }

  const pending = busy || isPending;
  const error = localError ?? state.error;
  return (
    <PendingCtx.Provider value={pending}>
      <form ref={ref} onSubmit={onSubmit} className={className}>
        {children}
        {error && <p className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        {!error && state.ok && <p className="mt-2 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{state.ok}</p>}
      </form>
    </PendingCtx.Provider>
  );
}
