-- Seed avulso (fora do Flyway): ~2 meses de histórico recente para teste@gmail.com
-- Período: 28 Set → 28 Nov 2026 (9 semanas)
--
-- Rotina: Seg=Push  Ter=Lower B  Qua=Upper A  Qui=Full Body  Sex=Lower A  Sáb=Pull (semanas pares)
--   - ~10% de faltas (determinístico via setseed), nunca na última semana
--   - Dias com programa ativo agendado usam o treino do programa e ficam vinculados ao program_day
--   - Carga parte de ~90% do melhor histórico do exercício e sobe ~2%/semana (gera PRs no fim)
--
-- Idempotente: as sessões geradas são marcadas com notes = 'seed:hist-set-nov-2026' e removidas
-- antes de gerar de novo. Ao final recalcula recordes, XP e sequência (streak) do usuário.
--
-- Rodar:  psql -h localhost -U treinus -d treinus -f backend/scripts/seed_test_history_set_nov_2026.sql

BEGIN;

DO $$
DECLARE
  c_marker     CONSTANT TEXT := 'seed:hist-set-nov-2026';
  c_start      CONSTANT DATE := DATE '2026-09-28';  -- segunda
  c_end        CONSTANT DATE := DATE '2026-11-28';  -- sábado
  c_tz         CONSTANT TEXT := 'America/Sao_Paulo';

  v_user       UUID;
  v_program    UUID;
  v_prog_start DATE;

  v_push  UUID; v_lowerb UUID; v_uppera UUID; v_full UUID; v_lowera UUID; v_pull UUID;

  cur_date     DATE;
  dow          INTEGER;
  wk           INTEGER;
  v_workout    UUID;
  v_day_id     UUID;
  v_sess_id    UUID;
  v_se_id      UUID;
  v_started    TIMESTAMPTZ;
  v_t          TIMESTAMPTZ;
  v_vol        NUMERIC(10,2);
  v_name       TEXT;

  we           RECORD;
  base_w       NUMERIC;
  w            NUMERIC;
  reps         INTEGER;
  s            INTEGER;
BEGIN
  PERFORM setseed(0.42);

  SELECT id INTO v_user FROM users WHERE email = 'teste@gmail.com';
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Usuário teste@gmail.com não encontrado';
  END IF;

  -- Remove execução anterior deste seed
  DELETE FROM training_sessions WHERE user_id = v_user AND notes = c_marker;

  SELECT p.id, (p.started_at AT TIME ZONE c_tz)::date INTO v_program, v_prog_start
    FROM programs p WHERE p.user_id = v_user AND p.status = 'ACTIVE' LIMIT 1;

  SELECT w.id INTO v_push   FROM workouts w JOIN users u ON u.id = w.user_id
   WHERE u.email = 'system@treinus.app' AND w.name = 'Push — Peito, Ombros e Tríceps';
  SELECT w.id INTO v_lowerb FROM workouts w JOIN users u ON u.id = w.user_id
   WHERE u.email = 'system@treinus.app' AND w.name = 'Lower B — Posterior e Glúteos';
  SELECT w.id INTO v_uppera FROM workouts w JOIN users u ON u.id = w.user_id
   WHERE u.email = 'system@treinus.app' AND w.name = 'Upper A — Peito e Costas';
  SELECT w.id INTO v_full   FROM workouts w JOIN users u ON u.id = w.user_id
   WHERE u.email = 'system@treinus.app' AND w.name = 'Full Body — Força';
  SELECT w.id INTO v_lowera FROM workouts w JOIN users u ON u.id = w.user_id
   WHERE u.email = 'system@treinus.app' AND w.name = 'Lower A — Quadríceps';
  SELECT w.id INTO v_pull   FROM workouts w JOIN users u ON u.id = w.user_id
   WHERE u.email = 'system@treinus.app' AND w.name = 'Pull — Costas e Bíceps';

  IF v_push IS NULL OR v_lowerb IS NULL OR v_uppera IS NULL OR v_full IS NULL OR v_lowera IS NULL OR v_pull IS NULL THEN
    RAISE EXCEPTION 'Presets de treino não encontrados (Push/Lower B/Upper A/Full Body/Lower A/Pull)';
  END IF;

  -- Melhor carga histórica por exercício (antes deste seed) — base da progressão
  CREATE TEMP TABLE tmp_best ON COMMIT DROP AS
  SELECT se.exercise_id, MAX(ss.weight_kg) AS best
    FROM training_sessions ts
    JOIN session_exercises se ON se.session_id = ts.id
    JOIN session_sets ss      ON ss.session_exercise_id = se.id
   WHERE ts.user_id = v_user AND ts.status = 'COMPLETED'
   GROUP BY se.exercise_id;

  cur_date := c_start;
  WHILE cur_date <= c_end LOOP
    dow := EXTRACT(ISODOW FROM cur_date);
    wk  := (cur_date - c_start) / 7;  -- 0..8
    v_workout := NULL;
    v_day_id  := NULL;

    -- Dia agendado no programa ativo tem prioridade sobre a rotina
    IF v_program IS NOT NULL AND cur_date >= v_prog_start THEN
      SELECT pd.id, pd.workout_id INTO v_day_id, v_workout
        FROM program_weeks pw
        JOIN program_days pd ON pd.program_week_id = pw.id
       WHERE pw.program_id = v_program
         AND pw.week_number = (cur_date - v_prog_start) / 7 + 1
         AND pd.day_of_week = dow
         AND NOT pd.is_rest_day
         AND pd.workout_id IS NOT NULL;
    END IF;

    IF v_workout IS NULL THEN
      v_day_id := NULL;
      v_workout := CASE dow
        WHEN 1 THEN v_push
        WHEN 2 THEN v_lowerb
        WHEN 3 THEN v_uppera
        WHEN 4 THEN v_full
        WHEN 5 THEN v_lowera
        WHEN 6 THEN CASE WHEN wk % 2 = 0 THEN v_pull END
      END;
    END IF;

    -- Faltas ocasionais (fora da última semana)
    IF v_workout IS NOT NULL AND cur_date < c_end - 6 AND random() < 0.10 THEN
      v_workout := NULL;
    END IF;

    IF v_workout IS NOT NULL THEN
      SELECT name INTO v_name FROM workouts WHERE id = v_workout;

      -- Sábado de manhã; dias úteis à noite (com variação)
      v_started := ((cur_date + CASE WHEN dow = 6
                        THEN TIME '09:00' + (floor(random() * 90) || ' minutes')::interval
                        ELSE TIME '18:15' + (floor(random() * 105) || ' minutes')::interval
                     END) AT TIME ZONE c_tz);

      INSERT INTO training_sessions (user_id, workout_id, program_day_id, status, started_at,
                                     notes, name, xp_earned)
      VALUES (v_user, v_workout, v_day_id, 'COMPLETED', v_started, c_marker, v_name, 0)
      RETURNING id INTO v_sess_id;

      v_t   := v_started + interval '6 minutes';  -- aquecimento
      v_vol := 0;

      FOR we IN
        SELECT wex.id, wex.exercise_id, wex.order_index, wex.planned_sets,
               COALESCE(wex.planned_reps_min, 8)  AS rmin,
               COALESCE(wex.planned_reps_max, 12) AS rmax,
               e.name AS ex_name
          FROM workout_exercises wex
          JOIN exercises e ON e.id = wex.exercise_id
         WHERE wex.workout_id = v_workout
         ORDER BY wex.order_index
      LOOP
        SELECT NULLIF(best, 0) INTO base_w FROM tmp_best WHERE exercise_id = we.exercise_id;
        IF base_w IS NULL THEN
          base_w := CASE we.ex_name
            WHEN 'Levantamento terra romeno'  THEN 90
            WHEN 'Levantamento terra'         THEN 130
            WHEN 'Mesa flexora'               THEN 45
            WHEN 'Abdutor máquina'            THEN 60
            WHEN 'Panturrilha sentado'        THEN 55
            WHEN 'Desenvolvimento com barra'  THEN 45
            WHEN 'Agachamento búlgaro'        THEN 20
            ELSE 30
          END;
        END IF;

        -- 90% do melhor + ~2%/semana, arredondado (2,5 kg em cargas maiores, 1 kg nas leves)
        w := base_w * (0.90 + 0.02 * wk);
        w := CASE WHEN w >= 40 THEN round(w / 2.5) * 2.5 ELSE round(w) END;

        INSERT INTO session_exercises (session_id, exercise_id, workout_exercise_id, order_index, status)
        VALUES (v_sess_id, we.exercise_id, we.id, we.order_index, 'COMPLETED')
        RETURNING id INTO v_se_id;

        FOR s IN 1..GREATEST(1, we.planned_sets) LOOP
          -- Reps no topo da faixa nas primeiras séries, caindo com a fadiga
          reps := GREATEST(we.rmin - 1,
                           we.rmax - (s - 1) - floor(random() * 2)::int);
          v_t := v_t + ((90 + floor(random() * 60)) || ' seconds')::interval;

          INSERT INTO session_sets (session_exercise_id, set_number, reps, weight_kg, completed_at)
          VALUES (v_se_id, s, reps, w, v_t);

          v_vol := v_vol + w * reps;
        END LOOP;

        v_t := v_t + interval '2 minutes';  -- troca de aparelho
      END LOOP;

      UPDATE training_sessions
         SET finished_at = v_t + interval '3 minutes',
             total_volume_kg = v_vol
       WHERE id = v_sess_id;
    END IF;

    cur_date := cur_date + 1;
  END LOOP;
END $$;

-- ── Recordes pessoais (mesma regra de V21 / SessionService.markPersonalRecordIfBeaten) ──────────
-- Por sessão e exercício, no máximo uma série é recorde: a mais pesada, se > 0 e maior que a melhor
-- carga das sessões concluídas anteriores.
WITH u AS (SELECT id FROM users WHERE email = 'teste@gmail.com'),
sets AS (
  SELECT ss.id, ss.weight_kg, ss.set_number, ss.completed_at,
         se.exercise_id, ts.id AS session_id, ts.started_at
    FROM session_sets ss
    JOIN session_exercises se ON se.id = ss.session_exercise_id
    JOIN training_sessions ts ON ts.id = se.session_id
   WHERE ts.status = 'COMPLETED' AND ts.user_id = (SELECT id FROM u)
),
session_best AS (
  SELECT exercise_id, session_id, started_at, MAX(weight_kg) AS best
    FROM sets GROUP BY exercise_id, session_id, started_at
),
with_prior AS (
  SELECT sb.*,
         MAX(best) OVER (PARTITION BY exercise_id ORDER BY started_at, session_id
                         ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING) AS prior_best
    FROM session_best sb
),
winners AS (
  SELECT DISTINCT ON (s.session_id, s.exercise_id) s.id AS set_id
    FROM sets s
    JOIN with_prior p ON p.exercise_id = s.exercise_id AND p.session_id = s.session_id
   WHERE s.weight_kg = p.best AND p.best > 0
     AND (p.prior_best IS NULL OR p.best > p.prior_best)
   ORDER BY s.session_id, s.exercise_id, s.completed_at, s.set_number
)
UPDATE session_sets ss
   SET is_personal_record = (ss.id IN (SELECT set_id FROM winners))
  FROM sets
 WHERE ss.id = sets.id;

-- ── XP das sessões geradas: 100 base + 50 por recorde (sem bônus de sequência, como em V17) ──────
UPDATE training_sessions ts
   SET xp_earned = 100 + 50 * (
         SELECT COUNT(*) FROM session_exercises se
           JOIN session_sets ss ON ss.session_exercise_id = se.id
          WHERE se.session_id = ts.id AND ss.is_personal_record)
 WHERE ts.notes = 'seed:hist-set-nov-2026';

-- ── Perfil: XP total, sequência (dias seguidos até o último treino) e data do último treino ──────
WITH u AS (SELECT id FROM users WHERE email = 'teste@gmail.com'),
days AS (
  SELECT DISTINCT (COALESCE(finished_at, started_at) AT TIME ZONE 'America/Sao_Paulo')::date AS d
    FROM training_sessions
   WHERE user_id = (SELECT id FROM u) AND status = 'COMPLETED'
),
islands AS (
  SELECT d, d - (ROW_NUMBER() OVER (ORDER BY d))::int AS grp FROM days
),
last_island AS (
  SELECT COUNT(*) AS streak, MAX(d) AS last_day
    FROM islands
   WHERE grp = (SELECT grp FROM islands ORDER BY d DESC LIMIT 1)
)
UPDATE user_profiles up
   SET xp = (SELECT COALESCE(SUM(xp_earned), 0) FROM training_sessions
              WHERE user_id = up.user_id AND status = 'COMPLETED'),
       streak = (SELECT streak FROM last_island),
       last_workout_date = (SELECT last_day FROM last_island),
       updated_at = now()
 WHERE up.user_id = (SELECT id FROM u);

COMMIT;
