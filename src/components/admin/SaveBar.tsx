import { Button } from '@/components/ui/Button';

/** Barra fixa de salvar que aparece quando há alterações. */
export function SaveBar({ dirty, saving, onSave }: { dirty: boolean; saving: boolean; onSave: () => void }) {
  if (!dirty) return null;
  return (
    <div className="safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-zinc-200 bg-white/95 px-4 pt-3 backdrop-blur lg:left-[250px]">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
        <span className="text-sm font-semibold text-zinc-700">Alterações não salvas</span>
        <Button loading={saving} onClick={onSave}>Salvar alterações</Button>
      </div>
    </div>
  );
}
