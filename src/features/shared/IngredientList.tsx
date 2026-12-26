import { formatGrams } from '../../domain/format';
import type { ResolvedLine } from '../../domain/recipes/resolve';
import { catalog } from '../../seed';
import { BASIS_LABELS } from './labels';

type IngredientListProps = { lines: readonly ResolvedLine[]; label?: string; showBasis?: boolean };

export function IngredientList({ lines, label, showBasis = false }: IngredientListProps) {
  const basisOf = (id: string) => {
    const basis = showBasis ? catalog.get(id)?.weightBasis : undefined;
    return basis ? BASIS_LABELS[basis] : null;
  };
  return (
    <ul aria-label={label} className="space-y-1">
      {lines.map((line) => (
        <li key={line.ingredientId} className="flex items-baseline justify-between gap-3 border-b border-border/60 pb-1 last:border-0">
          <span>
            {line.name}
            {basisOf(line.ingredientId) && <span className="text-sm text-muted">{` · ${basisOf(line.ingredientId) ?? ''}`}</span>}
          </span>
          <span className="shrink-0 font-semibold tabular-nums">{formatGrams(line.grams)}</span>
        </li>
      ))}
    </ul>
  );
}
