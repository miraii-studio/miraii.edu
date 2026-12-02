import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { Field } from "@/components/ui/badges";
import type { FormState } from "@/lib/action";

type Action = (prev: FormState, fd: FormData) => Promise<FormState>;

export function SchoolForm({
  action,
  submitLabel,
  initial,
}: {
  action: Action;
  submitLabel: string;
  initial?: { id: string; name: string; maxSubjects: number; maxStorageMb: number; contractStart: string; contractEnd: string };
}) {
  return (
    <ActionForm action={action} className="grid gap-4 sm:grid-cols-2" resetOnSuccess={!initial}>
      {initial && <input type="hidden" name="id" value={initial.id} />}
      <div className="sm:col-span-2">
        <Field label="Nama sekolah">
          <input name="name" required minLength={3} defaultValue={initial?.name} className="input" />
        </Field>
      </div>
      <Field label="Kuota mata pelajaran (max_subjects)">
        <input name="maxSubjects" type="number" min={1} required defaultValue={initial?.maxSubjects ?? 10} className="input" />
      </Field>
      <Field label="Batas storage (MB)">
        <input name="maxStorageMb" type="number" min={10} required defaultValue={initial?.maxStorageMb ?? 1000} className="input" />
      </Field>
      <Field label="Tanggal mulai kontrak">
        <input name="contractStart" type="date" required defaultValue={initial?.contractStart} className="input" />
      </Field>
      <Field label="Tanggal berakhir kontrak (contract_end)">
        <input name="contractEnd" type="date" required defaultValue={initial?.contractEnd} className="input" />
      </Field>
      <div className="sm:col-span-2">
        <SubmitButton>{submitLabel}</SubmitButton>
      </div>
    </ActionForm>
  );
}
