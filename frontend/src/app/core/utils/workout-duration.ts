import { WorkoutExercise } from '../models';

const SECONDS_PER_SET = 40;
const TRANSITION_SECONDS = 60;
const DEFAULT_REST_SECONDS = 60;

/**
 * Duração estimada de um treino, em minutos (arredondada para múltiplos de 5).
 * Fonte única usada no construtor de treino e na tela "Prepare-se".
 * Por exercício: séries × tempo de execução + descanso entre séries + transição.
 */
export function estimateWorkoutMinutes(exercises: WorkoutExercise[]): number {
  if (!exercises.length) return 0;
  const seconds = exercises.reduce((total, ex) => {
    const sets = Math.max(ex.plannedSets ?? 1, 1);
    const rest = ex.restSeconds ?? DEFAULT_REST_SECONDS;
    return total + sets * SECONDS_PER_SET + (sets - 1) * rest + TRANSITION_SECONDS;
  }, 0);
  return Math.max(5, Math.round(seconds / 60 / 5) * 5);
}
