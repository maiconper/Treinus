export type RecoveryCaseType = 'INJURY' | 'SURGERY' | 'OTHER';
export type RecoveryCaseStatus = 'ACTIVE' | 'COMPLETED';
export type PhysioLocation = 'CLINIC' | 'HOME';
export type PhysioModality =
  | 'ICE'
  | 'HEAT'
  | 'TENS'
  | 'ULTRASOUND'
  | 'LASER'
  | 'SHOCKWAVE'
  | 'MANUAL_THERAPY'
  | 'STRETCHING'
  | 'DRY_NEEDLING'
  | 'TAPING'
  | 'OTHER';

export const RECOVERY_TYPE_LABELS: Record<RecoveryCaseType, string> = {
  INJURY: 'Lesão',
  SURGERY: 'Cirurgia',
  OTHER: 'Outro',
};

export const PHYSIO_LOCATION_LABELS: Record<PhysioLocation, string> = {
  CLINIC: 'Clínica',
  HOME: 'Em casa',
};

export const PHYSIO_MODALITY_LABELS: Record<PhysioModality, string> = {
  ICE: 'Gelo',
  HEAT: 'Calor',
  TENS: 'TENS',
  ULTRASOUND: 'Ultrassom',
  LASER: 'Laser',
  SHOCKWAVE: 'Ondas de choque',
  MANUAL_THERAPY: 'Terapia manual',
  STRETCHING: 'Alongamento passivo',
  DRY_NEEDLING: 'Agulhamento',
  TAPING: 'Bandagem',
  OTHER: 'Outro',
};

export interface PhysioExercise {
  id: string;
  orderIndex: number;
  name: string;
  sets: number | null;
  reps: number | null;
  holdSeconds: number | null;
  load: string | null;
  notes: string | null;
}

export interface PhysioSession {
  id: string;
  recoveryCaseId: string;
  performedOn: string; // yyyy-MM-dd
  durationMinutes: number | null;
  location: PhysioLocation;
  painBefore: number | null;
  painAfter: number | null;
  modalities: PhysioModality[];
  notes: string | null;
  exercises: PhysioExercise[];
  createdAt: string;
}

export interface RecoveryCase {
  id: string;
  title: string;
  type: RecoveryCaseType;
  bodyRegion: string | null;
  eventDate: string | null; // yyyy-MM-dd
  status: RecoveryCaseStatus;
  notes: string | null;
  endedAt: string | null;
  createdAt: string;
  sessionsCount: number;
  lastSessionDate: string | null;
  lastPain: number | null;
  milestonesTotal: number;
  milestonesAchieved: number;
  // Preenchidos só no detalhe:
  sessions: PhysioSession[];
  metrics: RecoveryMetric[];
  milestones: RecoveryMilestone[];
  homeExercises: HomeExercise[]; // inclui inativos (active=false), usados no relatório
}

export interface RecoveryMeasurement {
  id: string;
  measuredOn: string; // yyyy-MM-dd
  value: number;
  notes: string | null;
}

export interface RecoveryMetric {
  id: string;
  name: string;
  unit: string;
  targetValue: number | null;
  higherIsBetter: boolean;
  measurements: RecoveryMeasurement[]; // cronológico
}

export interface RecoveryMetricRequest {
  name: string;
  unit: string;
  targetValue?: number;
  higherIsBetter: boolean;
}

export interface RecoveryMeasurementRequest {
  measuredOn: string;
  value: number;
  notes?: string;
}

export interface RecoveryMilestone {
  id: string;
  title: string;
  orderIndex: number;
  achievedOn: string | null;
}

export interface RecoveryMilestoneRequest {
  title: string;
  achievedOn?: string | null;
}

export interface HomeExercise {
  id: string;
  orderIndex: number;
  name: string;
  sets: number | null;
  reps: number | null;
  holdSeconds: number | null;
  load: string | null;
  notes: string | null;
  timesPerDay: number;
  active: boolean;
  createdOn: string | null; // yyyy-MM-dd
  logDates: string[]; // uma data por execução
}

export interface HomeExerciseEntry {
  id?: string;
  name: string;
  sets?: number;
  reps?: number;
  holdSeconds?: number;
  load?: string;
  notes?: string;
  timesPerDay: number;
}

export interface RecoveryCaseRequest {
  title: string;
  type: RecoveryCaseType;
  bodyRegion?: string;
  eventDate?: string;
  notes?: string;
}

export interface PhysioExerciseEntry {
  name: string;
  sets?: number;
  reps?: number;
  holdSeconds?: number;
  load?: string;
  notes?: string;
}

export interface PhysioSessionRequest {
  performedOn: string;
  durationMinutes?: number;
  location: PhysioLocation;
  painBefore?: number;
  painAfter?: number;
  modalities: PhysioModality[];
  notes?: string;
  exercises: PhysioExerciseEntry[];
}
