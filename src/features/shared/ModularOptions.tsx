import { RotateCcw } from 'lucide-react';
import { FIELD, LINK } from '../../app/ui';
import { isValidGrams, MAX_GRAMS, MIN_GRAMS, modularLines, optionOf, selectOption } from '../../domain/recipes/modular';
import type { Modular, ModularSelection, SlotId } from '../../domain/recipes/types';

type ModularOptionsProps = {
  recipe: Modular;
  selection: ModularSelection;
  onChange: (selection: ModularSelection) => void;
};

// Only these two fit side by side on a phone; a slot on its own takes the full width.
const HALF_WIDTH: ReadonlySet<SlotId> = new Set(['protein', 'carb']);

export function ModularSlots({ recipe, selection, onChange }: ModularOptionsProps) {
  return (
    <div className="grid grid-cols-2 gap-3">
      {recipe.slots.map((slot) => (
        <label key={slot.id} className={`flex min-w-0 flex-col gap-1 text-sm font-semibold ${recipe.slots.length > 1 && HALF_WIDTH.has(slot.id) ? '' : 'col-span-2'}`}>
          {slot.label}
          <select
            value={optionOf(recipe, selection, slot.id)?.id}
            onChange={(event) => onChange(selectOption(recipe, selection, slot.id, event.target.value))}
            className={`${FIELD} w-full font-normal`}
          >
            {slot.options.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      ))}
    </div>
  );
}

export function ModularGrams({ recipe, selection, onChange }: ModularOptionsProps) {
  const { grams } = selection;
  const without = (id: string) => Object.fromEntries(Object.entries(grams).filter(([key]) => key !== id));
  const suggested = new Map(modularLines(recipe, { ...selection, grams: {} }, 1).map((l) => [l.ingredientId, l.grams]));
  const edited = Object.keys(grams).length > 0;

  return (
    <details className="rounded-2xl border border-border px-3">
      <summary className="tap flex cursor-pointer items-center text-sm font-semibold">
        {edited ? 'Gramos por porción (ajustados)' : 'Ajustar gramos por porción'}
      </summary>
      <div className="space-y-2 pb-3">
        {modularLines(recipe, selection, 1).map((line) => (
          <label key={line.ingredientId} className="flex items-center justify-between gap-3">
            <span>{line.name}</span>
            <span className="inline-flex shrink-0 items-center gap-1">
              <input
                // Remounts when the value changes elsewhere; typing only commits on blur or Enter.
                key={line.grams}
                type="number"
                inputMode="decimal"
                min={MIN_GRAMS}
                max={MAX_GRAMS}
                step="any"
                defaultValue={line.grams}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') event.currentTarget.blur();
                }}
                onBlur={(event) => {
                  const value = event.target.valueAsNumber;
                  if (value === line.grams) return;
                  if (!isValidGrams(value)) {
                    event.target.value = String(line.grams);
                    return;
                  }
                  const rest = without(line.ingredientId);
                  onChange({ ...selection, grams: value === suggested.get(line.ingredientId) ? rest : { ...rest, [line.ingredientId]: value } });
                }}
                className={`${FIELD} w-24 text-right tabular-nums`}
              />
              g
            </span>
          </label>
        ))}
        {edited && (
          <button type="button" onClick={() => onChange({ ...selection, grams: {} })} className={`${LINK} text-sm`}>
            <RotateCcw aria-hidden="true" size={16} />
            Volver a los gramos sugeridos
          </button>
        )}
      </div>
    </details>
  );
}
