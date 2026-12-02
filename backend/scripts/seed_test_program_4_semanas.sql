-- Seed avulso (fora do Flyway): programa de 4 semanas ATIVO para teste@gmail.com
--
-- Reproduz o que ProgramService.start() faz: cancela o programa ativo atual e ativa o novo com
-- started_at = início de hoje (horário de Brasília). A semana do programa é contada a partir do
-- started_at (dias/7 + 1) e o dia pelo dia da semana do calendário (1=Seg..7=Dom).
--
-- Rotina (igual em todas as semanas):
--   Seg Push · Ter Lower B · Qua Upper A · Qui Full Body · Sex Lower A · Sáb Pull · Dom descanso
--
-- Idempotente: remove o programa com o mesmo nome do usuário antes de criar de novo.
--
-- Rodar:  psql -h localhost -U treinus -d treinus -f backend/scripts/seed_test_program_4_semanas.sql

BEGIN;

DO $$
DECLARE
  c_name     CONSTANT TEXT := 'Hipertrofia — 4 Semanas';
  c_tz       CONSTANT TEXT := 'America/Sao_Paulo';
  v_user     UUID;
  v_program  UUID;
  v_week     UUID;
  v_workouts UUID[];
  wk         INTEGER;
  d          INTEGER;
  week_names TEXT[] := ARRAY['Base', 'Volume', 'Intensidade', 'Pico'];
BEGIN
  SELECT id INTO v_user FROM users WHERE email = 'teste@gmail.com';
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Usuário teste@gmail.com não encontrado';
  END IF;

  -- Treinos por dia da semana (índice 1=Seg .. 6=Sáb); domingo é descanso
  SELECT ARRAY[
    (SELECT w.id FROM workouts w JOIN users u ON u.id = w.user_id
      WHERE u.email = 'system@treinus.app' AND w.name = 'Push — Peito, Ombros e Tríceps'),
    (SELECT w.id FROM workouts w JOIN users u ON u.id = w.user_id
      WHERE u.email = 'system@treinus.app' AND w.name = 'Lower B — Posterior e Glúteos'),
    (SELECT w.id FROM workouts w JOIN users u ON u.id = w.user_id
      WHERE u.email = 'system@treinus.app' AND w.name = 'Upper A — Peito e Costas'),
    (SELECT w.id FROM workouts w JOIN users u ON u.id = w.user_id
      WHERE u.email = 'system@treinus.app' AND w.name = 'Full Body — Força'),
    (SELECT w.id FROM workouts w JOIN users u ON u.id = w.user_id
      WHERE u.email = 'system@treinus.app' AND w.name = 'Lower A — Quadríceps'),
    (SELECT w.id FROM workouts w JOIN users u ON u.id = w.user_id
      WHERE u.email = 'system@treinus.app' AND w.name = 'Pull — Costas e Bíceps')
  ] INTO v_workouts;

  IF array_position(v_workouts, NULL) IS NOT NULL THEN
    RAISE EXCEPTION 'Preset de treino não encontrado (posição %)', array_position(v_workouts, NULL);
  END IF;

  -- Reexecução: remove o programa criado antes por este script
  DELETE FROM programs WHERE user_id = v_user AND name = c_name;

  -- Só um programa ativo por usuário (mesma regra de ProgramService.start)
  UPDATE programs
     SET status = 'CANCELLED', ended_at = now(), updated_at = now()
   WHERE user_id = v_user AND status = 'ACTIVE';

  INSERT INTO programs (name, description, user_id, weeks_count, status, started_at)
  VALUES (c_name,
          'Split de 6 dias (Push, Lower B, Upper A, Full Body, Lower A, Pull) com descanso no domingo.',
          v_user, 4, 'ACTIVE',
          (date_trunc('day', now() AT TIME ZONE c_tz)) AT TIME ZONE c_tz)
  RETURNING id INTO v_program;

  FOR wk IN 1..4 LOOP
    INSERT INTO program_weeks (program_id, week_number, name)
    VALUES (v_program, wk, 'Semana ' || wk || ' — ' || week_names[wk])
    RETURNING id INTO v_week;

    FOR d IN 1..6 LOOP
      INSERT INTO program_days (program_week_id, day_of_week, workout_id, is_rest_day)
      VALUES (v_week, d, v_workouts[d], FALSE);
    END LOOP;

    INSERT INTO program_days (program_week_id, day_of_week, workout_id, is_rest_day)
    VALUES (v_week, 7, NULL, TRUE);
  END LOOP;
END $$;

COMMIT;
