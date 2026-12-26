import type { ResolvedStep } from './resolve';
import type { Addition, Appliance, Device, Line, MachineSettings } from './types';

// Step building blocks shared by the fixed menu and the archived modular plates.

export const DEVICE_BY_APPLIANCE: Readonly<Record<Appliance, Device>> = {
  air_fryer: 'air_fryer',
  skillet: 'hornalla',
  stovetop: 'hornalla',
  ichef: 'ichef',
  none: 'sin_coccion',
};

export const STEAM_WATER_GRAMS = 750;
export const LID = 'Tapa sin taza medidora';

// Program and fixed water follow docs/ICHEF_REFERENCE.md (portal id 190), as the "Con iChef" recipes already
// do. They are not tested on the user's device, so every step that uses them says so.
export const steamMachine = ([min, max]: readonly [number, number]): MachineSettings => ({
  durationSecondsRange: [min * 60, max * 60],
  temperatureCRange: null,
  speed: { mode: 'numeric', value: 1 },
  reverseIfSupported: false,
  steam: true,
  accessories: ['Vaporera', LID],
});

export const middle = ([min, max]: readonly [number, number]) => (min + max) / 2;

// Splits a total by weight in steps of half a gram; the parts always add up to the total.
export function allocateGrams(total: number, weights: readonly number[]): number[] {
  const sum = weights.reduce((a, b) => a + b, 0);
  let seen = 0;
  let given = 0;
  return weights.map((weight, i) => {
    seen += weight;
    const upTo = i === weights.length - 1 ? total : Math.round((total * seen * 2) / sum) / 2;
    const share = upTo - given;
    given = upTo;
    return share;
  });
}

export const toAddition = (line: Line, place?: Addition['place']): Addition => ({ ...line, optional: false, ...(place ? { place } : {}) });

export const water = (grams: number): Addition => ({ ingredientId: 'water', name: 'Agua', grams, optional: false, fixed: true });

export const emptyStep = (title: string, device: Device, instructions: string): ResolvedStep => ({
  title,
  device,
  instructions,
  additions: [],
  safety: [],
  usesBoneBroth: false,
});

export const heatOf = (instruction: string): string | undefined => /fuego (medio-alto|medio)/.exec(instruction)?.[1];
