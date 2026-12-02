import { ActionForm } from "@/components/ui/action-form";
import type { FormState } from "@/lib/action";

type Action = (prev: FormState, fd: FormData) => Promise<FormState>;

export function MoveButtons({ action, idName, id }: { action: Action; idName: string; id: string }) {
  return (
    <span className="inline-flex gap-1">
      {(["up", "down"] as const).map((dir) => (
        <ActionForm key={dir} action={action} resetOnSuccess={false} className="inline">
          <input type="hidden" name={idName} value={id} />
          <input type="hidden" name="dir" value={dir} />
          <button type="submit" className="rounded border border-slate-200 px-1.5 text-xs text-slate-500 hover:bg-slate-100" title={dir === "up" ? "Naikkan" : "Turunkan"}>
            {dir === "up" ? "↑" : "↓"}
          </button>
        </ActionForm>
      ))}
    </span>
  );
}
