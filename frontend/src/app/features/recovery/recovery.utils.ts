import {
  HomeExercise,
  PhysioSession,
  RecoveryCase,
  RecoveryMetric,
  RECOVERY_TYPE_LABELS,
} from '../../core/models';

export type PainLevel = 'low' | 'mid' | 'high';

/** 0–3 leve · 4–6 moderada · 7–10 intensa */
export function painLevel(pain: number | null | undefined): PainLevel | null {
  if (pain === null || pain === undefined) return null;
  if (pain <= 3) return 'low';
  if (pain <= 6) return 'mid';
  return 'high';
}

export function toIso(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function todayIso(): string {
  return toIso(new Date());
}

/** Converte yyyy-MM-dd em Date local (evita o deslocamento de fuso do `new Date('yyyy-MM-dd')`). */
export function parseIso(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function formatIso(iso: string | null, opts: Intl.DateTimeFormatOptions): string {
  if (!iso) return '';
  return parseIso(iso).toLocaleDateString('pt-BR', opts);
}

export function daysSince(iso: string | null): number | null {
  if (!iso) return null;
  const today = parseIso(todayIso());
  return Math.round((today.getTime() - parseIso(iso).getTime()) / 86_400_000);
}

/** "36 dias desde a cirurgia" / "desde a lesão" / "de acompanhamento" */
export function daysSinceLabel(c: RecoveryCase): string {
  const days = daysSince(c.eventDate);
  if (days === null) return RECOVERY_TYPE_LABELS[c.type];
  const unit = days === 1 ? 'dia' : 'dias';
  if (c.type === 'SURGERY') return `${days} ${unit} desde a cirurgia`;
  if (c.type === 'INJURY') return `${days} ${unit} desde a lesão`;
  return `${days} ${unit} de acompanhamento`;
}

/** Dor que representa a sessão: a de depois, ou a de antes se só essa foi registrada. */
export function sessionPain(s: PhysioSession): number | null {
  return s.painAfter ?? s.painBefore;
}

/** Soma (ou subtrai) dias de uma data yyyy-MM-dd. */
export function addDaysIso(iso: string, days: number): string {
  const d = parseIso(iso);
  d.setDate(d.getDate() + days);
  return toIso(d);
}

/** Número em pt-BR sem casas decimais desnecessárias: 92 → "92", 12.5 → "12,5". */
export function formatNumber(n: number | null | undefined): string {
  if (n === null || n === undefined) return '—';
  return Number(n).toLocaleString('pt-BR', { maximumFractionDigits: 2 });
}

/** "3×10 · 30s · Elástico vermelho" */
export function exerciseDose(e: {
  sets: number | null;
  reps: number | null;
  holdSeconds: number | null;
  load: string | null;
}): string {
  const parts: string[] = [];
  if (e.sets && e.reps) parts.push(`${e.sets}×${e.reps}`);
  else if (e.sets) parts.push(`${e.sets} série${e.sets > 1 ? 's' : ''}`);
  else if (e.reps) parts.push(`${e.reps} reps`);
  if (e.holdSeconds) parts.push(`${e.holdSeconds}s`);
  if (e.load) parts.push(e.load);
  return parts.join(' · ');
}

// ── Plano em casa ───────────────────────────────────────────────────────────

export function timesDoneOn(e: HomeExercise, iso: string): number {
  return e.logDates.filter(d => d === iso).length;
}

export interface Adherence {
  done: number;
  expected: number;
  /** 0–100, ou null se não havia nada previsto no período. */
  pct: number | null;
}

/**
 * Adesão ao plano nos últimos `days` dias (incluindo hoje): execuções feitas ÷ previstas.
 * Cada exercício só conta a partir do dia em que entrou no plano, e execuções além do
 * previsto no dia não compensam outros dias.
 */
export function adherence(exercises: HomeExercise[], days: number, today = todayIso()): Adherence {
  let done = 0;
  let expected = 0;
  for (let i = 0; i < days; i++) {
    const day = addDaysIso(today, -i);
    for (const e of exercises) {
      if (e.createdOn && day < e.createdOn) continue;
      if (!e.active && !e.logDates.some(d => d >= day)) continue; // já tinha saído do plano
      expected += e.timesPerDay;
      done += Math.min(timesDoneOn(e, day), e.timesPerDay);
    }
  }
  return { done, expected, pct: expected === 0 ? null : Math.round((done / expected) * 100) };
}

// ── Medidas funcionais ──────────────────────────────────────────────────────

export interface MetricSummary {
  first: number | null;
  last: number | null;
  lastDate: string | null;
  /** last − first */
  change: number | null;
  /** A variação foi na direção boa (considerando higherIsBetter)? */
  improved: boolean | null;
  /** Quanto do caminho entre a 1ª medição e a meta já foi percorrido (0–100). */
  targetPct: number | null;
  targetReached: boolean;
}

export function metricSummary(m: RecoveryMetric): MetricSummary {
  const ms = m.measurements;
  const first = ms.length ? Number(ms[0].value) : null;
  const last = ms.length ? Number(ms[ms.length - 1].value) : null;
  const change = first !== null && last !== null && ms.length > 1 ? last - first : null;
  const improved = change === null || change === 0 ? null : (change > 0) === m.higherIsBetter;

  let targetPct: number | null = null;
  let targetReached = false;
  if (m.targetValue !== null && last !== null) {
    const target = Number(m.targetValue);
    targetReached = m.higherIsBetter ? last >= target : last <= target;
    const span = target - (first ?? last);
    targetPct = targetReached
      ? 100
      : span === 0
        ? 0
        : Math.max(0, Math.min(100, Math.round(((last - (first ?? last)) / span) * 100)));
  }
  return { first, last, lastDate: ms.length ? ms[ms.length - 1].measuredOn : null, change, improved, targetPct, targetReached };
}

export interface ChartBox {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** Coordenadas (x,y) para uma série de valores dentro da caixa, com domínio [min, max]. */
export function linePoints(values: number[], box: ChartBox, min: number, max: number): { x: number; y: number }[] {
  const n = values.length;
  const width = box.right - box.left;
  const range = max - min || 1;
  return values.map((v, i) => ({
    x: n === 1 ? box.left + width / 2 : box.left + (i * width) / (n - 1),
    y: box.bottom - ((v - min) / range) * (box.bottom - box.top),
  }));
}

/** Domínio do gráfico de uma medida: inclui a meta e dá uma folga de 10%. */
export function metricDomain(m: RecoveryMetric): { min: number; max: number } {
  const values = m.measurements.map(x => Number(x.value));
  if (m.targetValue !== null) values.push(Number(m.targetValue));
  if (values.length === 0) return { min: 0, max: 1 };
  let min = Math.min(...values);
  let max = Math.max(...values);
  const pad = (max - min) * 0.1 || Math.max(1, Math.abs(max) * 0.1);
  min = Math.max(0, min - pad);
  max = max + pad;
  return { min, max };
}

/** Sugestões de medidas comuns na fisioterapia (nome, unidade, direção). */
export const METRIC_SUGGESTIONS: { name: string; unit: string; higherIsBetter: boolean }[] = [
  { name: 'Flexão do joelho', unit: '°', higherIsBetter: true },
  { name: 'Extensão do joelho (déficit)', unit: '°', higherIsBetter: false },
  { name: 'Flexão do ombro', unit: '°', higherIsBetter: true },
  { name: 'Abdução do ombro', unit: '°', higherIsBetter: true },
  { name: 'Rotação externa do ombro', unit: '°', higherIsBetter: true },
  { name: 'Dorsiflexão do tornozelo', unit: '°', higherIsBetter: true },
  { name: 'Força de preensão', unit: 'kg', higherIsBetter: true },
  { name: 'Circunferência (inchaço)', unit: 'cm', higherIsBetter: false },
  { name: 'Apoio em uma perna', unit: 's', higherIsBetter: true },
  { name: 'Caminhada sem dor', unit: 'min', higherIsBetter: true },
];

/** Sugestões de marcos por tipo de caso. */
export const MILESTONE_SUGGESTIONS: string[] = [
  'Andar sem muletas',
  'Subir escadas sem dor',
  'Dormir sem dor',
  'Dirigir novamente',
  'Voltar a treinar',
  'Voltar a correr',
  'Alta da fisioterapia',
];
