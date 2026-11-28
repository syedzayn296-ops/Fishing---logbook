/**
 * Published South African length-to-weight relationships.
 *
 * Equations are stored with their original measurement units and converted
 * to kg here. Estimates are approximate population averages, not measured
 * weights; fish condition, sex, season and location can affect actual mass.
 *
 * Sources:
 * - Mann (ed.), 2013, Southern African Marine Linefish Species Profiles,
 *   Oceanographic Research Institute, Special Publication No. 9.
 *   https://www.oritag.org.za/Content/UserContent/documents/Southern_African_Marine_Linefish_Species_Profiles.pdf
 *
 * Only species with an equation explicitly based on fork length (FL) are
 * enabled. Species without a matching validated equation remain manual.
 */
type WeightEquation = {
  scientificName: string;
  measurement: 'fork_length';
  inputUnit: 'mm' | 'cm';
  coefficient: number;
  exponent: number;
  outputUnit: 'g';
  source: string;
};

const EQUATIONS: Record<string, WeightEquation> = {
  'Garrick (Leervis)': {
    scientificName: 'Lichia amia',
    measurement: 'fork_length',
    inputUnit: 'mm',
    coefficient: 0.00001124,
    exponent: 3.015,
    outputUnit: 'g',
    source: 'Smith 2008, South Africa; ORI Linefish Species Profiles (2013)',
  },
  'Shad / Elf (Bluefish)': {
    scientificName: 'Pomatomus saltatrix',
    measurement: 'fork_length',
    inputUnit: 'mm',
    coefficient: 0.000015,
    exponent: 2.98,
    outputUnit: 'g',
    source: 'van der Elst 1976, KwaZulu-Natal; ORI Linefish Species Profiles (2013)',
  },
  'Cape Stumpnose': {
    scientificName: 'Rhabdosargus holubi',
    measurement: 'fork_length',
    inputUnit: 'cm',
    coefficient: 0.0424,
    exponent: 2.9266,
    outputUnit: 'g',
    source: 'Marais & Baird 1980a, Eastern Cape; ORI Linefish Species Profiles (2013)',
  },
};

export function estimateCatchWeightKg(speciesName: string, lengthCm: string): string | null {
  const equation = EQUATIONS[speciesName];
  const length = Number(lengthCm);
  if (!equation || !Number.isFinite(length) || length <= 0) return null;

  const input = equation.inputUnit === 'mm' ? length * 10 : length;
  const weightGrams = equation.coefficient * Math.pow(input, equation.exponent);
  if (!Number.isFinite(weightGrams) || weightGrams <= 0) return null;

  return (weightGrams / 1000).toFixed(2);
}
