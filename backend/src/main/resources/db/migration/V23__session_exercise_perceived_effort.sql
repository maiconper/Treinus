-- Percepção de esforço por exercício na sessão (opcional).
-- Escala de 5 pontos: 1 = muito leve, 2 = leve, 3 = ideal, 4 = pesado, 5 = máximo.
ALTER TABLE session_exercises
    ADD COLUMN perceived_effort INTEGER
        CONSTRAINT session_exercises_perceived_effort_check
            CHECK (perceived_effort BETWEEN 1 AND 5);
