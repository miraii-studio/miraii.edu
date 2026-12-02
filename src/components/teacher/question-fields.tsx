"use client";

import { useState } from "react";

const LETTERS = ["A", "B", "C", "D", "E"] as const;
const KEYS = ["optA", "optB", "optC", "optD", "optE"] as const;

export interface QuestionDefaults {
  type: "MULTIPLE_CHOICE" | "ESSAY";
  text: string;
  points: number;
  options: string[];
  correct: number;
  imageSrc?: string;
}

/** Field soal: opsi pilihan ganda hanya tampil untuk tipe MULTIPLE_CHOICE. */
export function QuestionFields({ defaults }: { defaults?: QuestionDefaults }) {
  const [type, setType] = useState<QuestionDefaults["type"]>(defaults?.type ?? "MULTIPLE_CHOICE");

  return (
    <div className="grid gap-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-slate-700">Tipe soal</span>
          <select name="type" value={type} onChange={(e) => setType(e.target.value as QuestionDefaults["type"])} className="input">
            <option value="MULTIPLE_CHOICE">Pilihan ganda (dinilai otomatis)</option>
            <option value="ESSAY">Essay (dinilai guru)</option>
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-slate-700">Poin</span>
          <input name="points" type="number" min={1} max={100} required defaultValue={defaults?.points ?? 1} className="input" />
        </label>
      </div>

      <label className="block">
        <span className="mb-1 block text-sm font-medium text-slate-700">Teks soal</span>
        <textarea name="text" required rows={3} defaultValue={defaults?.text} className="input" />
      </label>

      <label className="block">
        <span className="mb-1 block text-sm font-medium text-slate-700">Gambar soal (opsional)</span>
        <input name="image" type="file" accept="image/*" className="input" />
        <span className="mt-1 block text-xs text-slate-400">Otomatis dikompres ke WebP ≤ 200 KB di browser Anda.</span>
      </label>
      {defaults?.imageSrc && (
        <div className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={defaults.imageSrc} alt="Gambar soal saat ini" className="h-20 rounded border" />
          <label className="flex items-center gap-2 text-sm text-slate-600">
            <input type="checkbox" name="removeImage" /> Hapus gambar
          </label>
        </div>
      )}

      {type === "MULTIPLE_CHOICE" && (
        <fieldset className="grid gap-2">
          <legend className="mb-1 text-sm font-medium text-slate-700">Opsi jawaban (pilih yang benar)</legend>
          {KEYS.map((k, i) => (
            <div key={k} className="flex items-center gap-2">
              <input type="radio" name="correct" value={i} defaultChecked={(defaults?.correct ?? 0) === i} aria-label={`Jawaban benar ${LETTERS[i]}`} />
              <span className="w-5 text-sm font-semibold text-slate-500">{LETTERS[i]}</span>
              <input name={k} defaultValue={defaults?.options[i] ?? ""} required={i < 2} placeholder={i < 2 ? "Wajib" : "Opsional"} className="input" />
            </div>
          ))}
        </fieldset>
      )}
    </div>
  );
}
