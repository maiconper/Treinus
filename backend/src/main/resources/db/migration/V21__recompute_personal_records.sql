-- Recalcula os recordes pessoais (session_sets.is_personal_record) com a regra corrigida e
-- desconta o XP dado a mais.
--
-- Bug: o recorde era comparado só com sessões CONCLUÍDAS, ignorando as séries da própria sessão.
-- No primeiro treino de um exercício toda série virava recorde (+50 XP cada), enquanto a lista de
-- recordes (agrupada por exercício) mostrava um só.
--
-- Regra nova (a mesma de SessionService.markPersonalRecordIfBeaten): em cada sessão, por exercício,
-- no máximo UMA série é recorde — a mais pesada (a primeira, em caso de empate), e só se a carga
-- for > 0 e maior que a melhor carga de todas as sessões concluídas anteriores.
-- Considera apenas sessões COMPLETED, em ordem de started_at.

CREATE TEMP TABLE pr_old_counts ON COMMIT DROP AS
SELECT ts.id AS session_id, COUNT(ss.id) FILTER (WHERE ss.is_personal_record) AS old_prs
FROM training_sessions ts
JOIN session_exercises se ON se.session_id = ts.id
JOIN session_sets ss      ON ss.session_exercise_id = se.id
WHERE ts.status = 'COMPLETED'
GROUP BY ts.id;

CREATE TEMP TABLE pr_winners ON COMMIT DROP AS
WITH sets AS (
    SELECT ss.id, ss.weight_kg, ss.set_number, ss.completed_at,
           se.exercise_id, ts.user_id, ts.id AS session_id, ts.started_at
    FROM session_sets ss
    JOIN session_exercises se ON se.id = ss.session_exercise_id
    JOIN training_sessions ts ON ts.id = se.session_id
    WHERE ts.status = 'COMPLETED'
),
session_best AS (
    SELECT user_id, exercise_id, session_id, started_at, MAX(weight_kg) AS best
    FROM sets
    GROUP BY user_id, exercise_id, session_id, started_at
),
with_prior AS (
    SELECT sb.*,
           MAX(best) OVER (PARTITION BY user_id, exercise_id
                           ORDER BY started_at, session_id
                           ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING) AS prior_best
    FROM session_best sb
)
SELECT DISTINCT ON (s.session_id, s.exercise_id) s.id AS set_id
FROM sets s
JOIN with_prior p
  ON p.user_id = s.user_id AND p.exercise_id = s.exercise_id AND p.session_id = s.session_id
WHERE s.weight_kg = p.best
  AND p.best > 0
  AND (p.prior_best IS NULL OR p.best > p.prior_best)
ORDER BY s.session_id, s.exercise_id, s.completed_at, s.set_number;

UPDATE session_sets ss
SET is_personal_record = (ss.id IN (SELECT set_id FROM pr_winners))
FROM session_exercises se
JOIN training_sessions ts ON ts.id = se.session_id
WHERE ss.session_exercise_id = se.id
  AND ts.status = 'COMPLETED';

-- Desconta 50 XP por recorde removido (o bônus de sequência de cada sessão é preservado).
UPDATE training_sessions ts
SET xp_earned = GREATEST(0, ts.xp_earned - 50 * (o.old_prs - n.new_prs))
FROM pr_old_counts o
JOIN (
    SELECT se.session_id, COUNT(ss.id) FILTER (WHERE ss.is_personal_record) AS new_prs
    FROM session_exercises se
    JOIN session_sets ss ON ss.session_exercise_id = se.id
    GROUP BY se.session_id
) n ON n.session_id = o.session_id
WHERE ts.id = o.session_id
  AND o.old_prs <> n.new_prs;

-- XP acumulado do perfil = soma do XP das sessões concluídas.
UPDATE user_profiles up
SET xp = (
    SELECT COALESCE(SUM(ts.xp_earned), 0)
    FROM training_sessions ts
    WHERE ts.user_id = up.user_id
      AND ts.status = 'COMPLETED'
);
