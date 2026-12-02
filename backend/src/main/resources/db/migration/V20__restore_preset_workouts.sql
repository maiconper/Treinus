-- Restaura os treinos preset (usuário SYSTEM) ao conteúdo original de V9/V10.
-- Até esta versão, WorkoutService permitia que qualquer usuário editasse presets
-- globais, e alguns foram alterados em testes. A linha do treino é mantida (programas
-- e sessões continuam apontando para ela); apenas os exercícios são recriados.
-- session_exercises.workout_exercise_id é ON DELETE SET NULL, então o histórico fica intacto.

DO $$
DECLARE
  v_system UUID;
BEGIN
  SELECT id INTO v_system FROM users WHERE email = 'system@treinus.app';
  IF v_system IS NULL THEN
    RETURN;
  END IF;

  CREATE TEMP TABLE preset_seed (
    workout_name  TEXT,
    exercise_name TEXT,
    order_index   INT,
    sets          INT,
    reps_min      INT,
    reps_max      INT,
    rest          INT
  ) ON COMMIT DROP;

  INSERT INTO preset_seed VALUES
  -- V9
  ('Push — Peito, Ombros e Tríceps', 'Supino reto com barra',         1, 4, 8,  12, 90),
  ('Push — Peito, Ombros e Tríceps', 'Supino inclinado com halteres', 2, 3, 10, 12, 90),
  ('Push — Peito, Ombros e Tríceps', 'Crucifixo plano',               3, 3, 12, 15, 60),
  ('Push — Peito, Ombros e Tríceps', 'Desenvolvimento com halteres',  4, 3, 10, 12, 90),
  ('Push — Peito, Ombros e Tríceps', 'Elevação lateral',              5, 4, 12, 15, 60),
  ('Push — Peito, Ombros e Tríceps', 'Tríceps pulley',                6, 3, 12, 15, 60),
  ('Push — Peito, Ombros e Tríceps', 'Tríceps corda',                 7, 3, 12, 15, 60),
  ('Pull — Costas e Bíceps', 'Barra fixa pronada',            1, 4, 6,  10, 120),
  ('Pull — Costas e Bíceps', 'Remada curvada com barra',      2, 4, 8,  12,  90),
  ('Pull — Costas e Bíceps', 'Puxada frontal',                3, 3, 10, 12,  90),
  ('Pull — Costas e Bíceps', 'Remada unilateral com haltere', 4, 3, 10, 12,  60),
  ('Pull — Costas e Bíceps', 'Face pull',                     5, 3, 12, 15,  60),
  ('Pull — Costas e Bíceps', 'Rosca direta com barra',        6, 3, 10, 12,  60),
  ('Pull — Costas e Bíceps', 'Rosca martelo',                 7, 3, 12, 15,  60),
  ('Legs — Pernas e Glúteos', 'Agachamento livre',    1, 4, 8,  12, 120),
  ('Legs — Pernas e Glúteos', 'Leg press 45°',        2, 4, 10, 12,  90),
  ('Legs — Pernas e Glúteos', 'Extensão de joelho',   3, 3, 12, 15,  60),
  ('Legs — Pernas e Glúteos', 'Cadeira flexora',      4, 3, 12, 15,  60),
  ('Legs — Pernas e Glúteos', 'Stiff com barra',      5, 3, 10, 12,  90),
  ('Legs — Pernas e Glúteos', 'Hip thrust com barra', 6, 3, 10, 12,  90),
  ('Legs — Pernas e Glúteos', 'Panturrilha em pé',    7, 4, 15, 20,  45),
  -- V10
  ('Upper A — Peito e Costas', 'Supino reto com barra',         1, 4, 5,  8,  120),
  ('Upper A — Peito e Costas', 'Remada curvada com barra',      2, 4, 5,  8,  120),
  ('Upper A — Peito e Costas', 'Supino inclinado com halteres', 3, 3, 8,  10,  90),
  ('Upper A — Peito e Costas', 'Puxada frontal',                4, 3, 8,  10,  90),
  ('Upper A — Peito e Costas', 'Crucifixo plano',               5, 3, 12, 15,  60),
  ('Upper A — Peito e Costas', 'Face pull',                     6, 3, 12, 15,  60),
  ('Upper B — Ombros e Braços', 'Desenvolvimento com halteres', 1, 4, 8,  12, 90),
  ('Upper B — Ombros e Braços', 'Elevação lateral',             2, 4, 12, 15, 60),
  ('Upper B — Ombros e Braços', 'Remada alta com barra',        3, 3, 12, 15, 60),
  ('Upper B — Ombros e Braços', 'Rosca alternada',              4, 3, 10, 12, 60),
  ('Upper B — Ombros e Braços', 'Tríceps francês',              5, 3, 10, 12, 60),
  ('Upper B — Ombros e Braços', 'Rosca martelo',                6, 3, 12, 15, 60),
  ('Upper B — Ombros e Braços', 'Tríceps corda',                7, 3, 12, 15, 60),
  ('Lower A — Quadríceps', 'Agachamento livre',   1, 4, 8,  10, 120),
  ('Lower A — Quadríceps', 'Leg press 45°',       2, 4, 10, 12,  90),
  ('Lower A — Quadríceps', 'Extensão de joelho',  3, 3, 12, 15,  60),
  ('Lower A — Quadríceps', 'Agachamento búlgaro', 4, 3, 10, 12,  90),
  ('Lower A — Quadríceps', 'Adutor máquina',      5, 3, 12, 15,  60),
  ('Lower A — Quadríceps', 'Panturrilha em pé',   6, 4, 15, 20,  45),
  ('Lower B — Posterior e Glúteos', 'Levantamento terra romeno', 1, 4, 8,  10, 120),
  ('Lower B — Posterior e Glúteos', 'Hip thrust com barra',      2, 4, 8,  12,  90),
  ('Lower B — Posterior e Glúteos', 'Cadeira flexora',           3, 3, 10, 12,  60),
  ('Lower B — Posterior e Glúteos', 'Mesa flexora',              4, 3, 12, 15,  60),
  ('Lower B — Posterior e Glúteos', 'Abdutor máquina',           5, 3, 15, 20,  45),
  ('Lower B — Posterior e Glúteos', 'Panturrilha sentado',       6, 4, 15, 20,  45),
  ('Full Body — Força', 'Levantamento terra',        1, 4, 4,  6,  180),
  ('Full Body — Força', 'Agachamento livre',         2, 3, 5,  8,  150),
  ('Full Body — Força', 'Supino reto com barra',     3, 3, 6,  8,  120),
  ('Full Body — Força', 'Barra fixa pronada',        4, 3, 6,  10, 120),
  ('Full Body — Força', 'Desenvolvimento com barra', 5, 3, 8,  10,  90),
  ('Full Body — Força', 'Rosca direta com barra',    6, 2, 10, 12,  60),
  ('Full Body — Força', 'Tríceps pulley',            7, 2, 10, 12,  60),
  ('Core — Abdômen e Estabilidade', 'Prancha',            1, 4, 30, 60, 60),
  ('Core — Abdômen e Estabilidade', 'Abdominal supra',    2, 3, 20, 25, 45),
  ('Core — Abdômen e Estabilidade', 'Elevação de pernas', 3, 3, 15, 20, 45),
  ('Core — Abdômen e Estabilidade', 'Russian twist',      4, 3, 20, 25, 45),
  ('Core — Abdômen e Estabilidade', 'Abdominal oblíquo',  5, 3, 15, 20, 45),
  ('Core — Abdômen e Estabilidade', 'Abdominal no cabo',  6, 3, 12, 15, 60);

  DELETE FROM workout_exercises we
  USING workouts w
  WHERE we.workout_id = w.id
    AND w.user_id = v_system
    AND w.name IN (SELECT DISTINCT workout_name FROM preset_seed);

  INSERT INTO workout_exercises
        (workout_id, exercise_id, order_index, planned_sets, planned_reps_min, planned_reps_max, rest_seconds)
  SELECT w.id, e.id, s.order_index, s.sets, s.reps_min, s.reps_max, s.rest
  FROM preset_seed s
  JOIN workouts  w ON w.name = s.workout_name AND w.user_id = v_system
  JOIN exercises e ON e.name = s.exercise_name AND e.is_global;
END $$;
