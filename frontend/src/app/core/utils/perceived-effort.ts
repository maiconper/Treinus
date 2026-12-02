/** Escala de percepção de esforço por exercício (espelha `session_exercises.perceived_effort`, 1–5). */
export interface EffortOption {
  value: number;
  label: string;
}

export const EFFORT_OPTIONS: EffortOption[] = [
  { value: 1, label: 'Muito leve' },
  { value: 2, label: 'Leve' },
  { value: 3, label: 'Ideal' },
  { value: 4, label: 'Pesado' },
  { value: 5, label: 'Máximo' },
];

export function effortLabel(value: number | null | undefined): string | null {
  return EFFORT_OPTIONS.find((o) => o.value === value)?.label ?? null;
}
