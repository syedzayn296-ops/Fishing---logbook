/**
 * Species-specific length/width-to-weight estimates.
 *
 * Each equation retains the exact measurement convention and units stated
 * by its source. Values are population-average estimates, not measured mass.
 * Where the source gives a sample range, the calculator refuses to extrapolate.
 *
 * Primary source: Mann (ed.), 2013, Southern African Marine Linefish Species
 * Profiles, ORI Special Publication No. 9.
 * https://www.oritag.org.za/Content/UserContent/documents/Southern_African_Marine_Linefish_Species_Profiles.pdf
 *
 * Estuary source: Harrison, T.D. (2001), Length-weight relationships of fishes
 * from South African estuaries, Journal of Applied Ichthyology 17:46-48.
 * https://researchspace.csir.co.za/server/api/core/bitstreams/a9799b4d-c53b-4584-9a7f-cc430aae93b1/content
 */
export type CatchMeasurementType = 'fork_length' | 'total_length' | 'disc_width' | 'standard_length';

type WeightEquation = {
  measurement: CatchMeasurementType;
  inputUnit: 'mm' | 'cm';
  coefficient: number;
  exponent: number;
  outputUnit: 'g' | 'kg';
  source: string;
  sampleRangeCm?: readonly [number, number];
  sampleSize?: number;
};

const EQUATIONS: Record<string, WeightEquation> = {
  'Garrick (Leervis)': {
    measurement: 'fork_length', inputUnit: 'mm',
    coefficient: 0.00001124, exponent: 3.015, outputUnit: 'g',
    source: 'Smith 2008, South Africa; ORI 2013',
  },
  'Cape Yellowtail': {
    measurement: 'fork_length', inputUnit: 'cm',
    coefficient: 0.0331, exponent: 2.7566, outputUnit: 'g',
    source: 'Penney, DAFF unpublished West Coast data, n=5,948; ORI 2013',
    sampleSize: 5948,
  },
  'Geelbek (Cape Salmon)': {
    measurement: 'fork_length', inputUnit: 'mm',
    coefficient: 0.00000842, exponent: 3.01, outputUnit: 'g',
    source: 'Griffiths 1988, South Africa; ORI 2013',
  },
  'Poenskop (Black Musselcracker)': {
    measurement: 'fork_length', inputUnit: 'mm',
    coefficient: 0.00002236, exponent: 3.0355, outputUnit: 'g',
    source: 'Buxton & Clarke 1989, Eastern Cape; ORI 2013',
  },
  'White Musselcracker (Brusher)': {
    measurement: 'fork_length', inputUnit: 'mm',
    coefficient: 0.000018, exponent: 3.037, outputUnit: 'g',
    source: 'Buxton & Clarke 1991, South-East Cape; ORI 2013',
  },
  'Cape Snoek': {
    measurement: 'total_length', inputUnit: 'mm',
    coefficient: 0.000006, exponent: 3.07, outputUnit: 'g',
    source: 'DAFF unpublished South African data; ORI 2013',
  },
  'Spotted Grunter': {
    measurement: 'standard_length', inputUnit: 'mm',
    coefficient: 2.09e-5, exponent: 3.001, outputUnit: 'g',
    source: 'Harrison 2001, South African estuaries; n=917',
    sampleRangeCm: [1.4, 64],
    sampleSize: 917,
  },
  'Cape Stumpnose': {
    measurement: 'standard_length', inputUnit: 'mm',
    coefficient: 2.226e-5, exponent: 3.087, outputUnit: 'g',
    source: 'Harrison 2001, South African estuaries; n=1,335',
    sampleRangeCm: [1.1, 24],
    sampleSize: 1335,
  },
  'Shad / Elf (Bluefish)': {
    measurement: 'standard_length', inputUnit: 'mm',
    coefficient: 1.105e-5, exponent: 3.087, outputUnit: 'g',
    source: 'Harrison 2001, South African estuaries; n=85',
    sampleRangeCm: [2.6, 41.2],
    sampleSize: 85,
  },
  'Kob / Dusky Kob (Kabeljou)': {
    measurement: 'standard_length', inputUnit: 'mm',
    coefficient: 2.823e-5, exponent: 2.907, outputUnit: 'g',
    source: 'Harrison 2001, South African estuaries; n=680',
    sampleRangeCm: [1.4, 72],
    sampleSize: 680,
  },
  'Javelin Grunter': {
    measurement: 'total_length', inputUnit: 'mm',
    coefficient: 0.0000657, exponent: 2.713, outputUnit: 'g',
    source: 'van der Elst & Adkin 1991, KwaZulu-Natal; ORI 2013',
  },
  'Eagle Ray (Arendrog)': {
    measurement: 'disc_width', inputUnit: 'cm',
    coefficient: 0.0000141, exponent: 3.06, outputUnit: 'kg',
    source: 'ORI Tagging Project, South Africa, n=40; ORI 2013',
    sampleSize: 40,
  },
  'Largetooth Flounder': {
    measurement: 'standard_length', inputUnit: 'mm',
    coefficient: 1.047e-5, exponent: 3.132, outputUnit: 'g',
    source: 'Harrison 2001, South African estuaries; n=10',
    sampleRangeCm: [2.1, 13.8],
    sampleSize: 10,
  },
  'Cape Sole': {
    measurement: 'standard_length', inputUnit: 'mm',
    coefficient: 7.849e-6, exponent: 3.102, outputUnit: 'g',
    source: 'Harrison 2001, South African estuaries; n=264',
    sampleRangeCm: [1.6, 8.4],
    sampleSize: 264,
  },
  'Blackhand Sole': {
    measurement: 'standard_length', inputUnit: 'mm',
    coefficient: 1.242e-5, exponent: 3.086, outputUnit: 'g',
    source: 'Harrison 2001, South African estuaries; n=409',
    sampleRangeCm: [1.4, 10.5],
    sampleSize: 409,
  },
};

export const ADDITIONAL_WEIGHT_SPECIES = [
  'Javelin Grunter',
  'Eagle Ray (Arendrog)',
  'Largetooth Flounder',
  'Cape Sole',
  'Blackhand Sole',
];

export function getCatchMeasurementType(speciesName: string): CatchMeasurementType | null {
  return EQUATIONS[speciesName]?.measurement ?? null;
}

export function getCatchMeasurementLabel(speciesName: string): string {
  const type = getCatchMeasurementType(speciesName);
  if (type === 'fork_length') return 'Fork Length (cm)';
  if (type === 'total_length') return 'Total Length (cm)';
  if (type === 'disc_width') return 'Disc Width (wingtip to wingtip) (cm)';
  if (type === 'standard_length') return 'Standard Length (cm)';
  return 'Length (cm)';
}

export function estimateCatchWeightKg(speciesName: string, lengthCm: string): string | null {
  const equation = EQUATIONS[speciesName];
  const length = Number(lengthCm);
  if (!equation || !Number.isFinite(length) || length <= 0) return null;
  if (equation.sampleRangeCm && (length < equation.sampleRangeCm[0] || length > equation.sampleRangeCm[1])) return null;

  const input = equation.inputUnit === 'mm' ? length * 10 : length;
  const calculated = equation.coefficient * Math.pow(input, equation.exponent);
  const weightKg = equation.outputUnit === 'kg' ? calculated : calculated / 1000;
  if (!Number.isFinite(weightKg) || weightKg <= 0) return null;

  // Two decimal places are for display/storage convenience only. The input
  // control uses step="any", so browser step validation cannot reject it.
  return weightKg.toFixed(2);
}
