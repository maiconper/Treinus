-- Recuperação funcional, parte 2:
--  · medidas funcionais (amplitude de movimento, força, circunferência...) e suas medições;
--  · marcos funcionais ("andar sem muletas", "voltar a correr");
--  · plano de exercícios em casa e o registro de cada execução.

CREATE TABLE recovery_metrics (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    recovery_case_id  UUID NOT NULL REFERENCES recovery_cases (id) ON DELETE CASCADE,
    name              VARCHAR(100) NOT NULL,
    unit              VARCHAR(20)  NOT NULL,
    target_value      NUMERIC(8, 2),
    higher_is_better  BOOLEAN NOT NULL DEFAULT TRUE,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_recovery_metrics_case ON recovery_metrics (recovery_case_id);

CREATE TABLE recovery_measurements (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    metric_id    UUID NOT NULL REFERENCES recovery_metrics (id) ON DELETE CASCADE,
    measured_on  DATE NOT NULL,
    value        NUMERIC(8, 2) NOT NULL,
    notes        VARCHAR(255),
    created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_recovery_measurements_metric_date ON recovery_measurements (metric_id, measured_on);

CREATE TABLE recovery_milestones (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    recovery_case_id  UUID NOT NULL REFERENCES recovery_cases (id) ON DELETE CASCADE,
    title             VARCHAR(150) NOT NULL,
    order_index       INTEGER NOT NULL,
    achieved_on       DATE,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_recovery_milestones_case ON recovery_milestones (recovery_case_id);

CREATE TABLE home_exercises (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    recovery_case_id  UUID NOT NULL REFERENCES recovery_cases (id) ON DELETE CASCADE,
    order_index       INTEGER NOT NULL,
    name              VARCHAR(150) NOT NULL,
    sets              INTEGER CHECK (sets > 0),
    reps              INTEGER CHECK (reps > 0),
    hold_seconds      INTEGER CHECK (hold_seconds > 0),
    load              VARCHAR(60),
    notes             VARCHAR(255),
    times_per_day     INTEGER NOT NULL DEFAULT 1 CHECK (times_per_day BETWEEN 1 AND 6),
    -- Exercício removido do plano, mas que já tinha execuções: fica inativo para preservar a adesão.
    active            BOOLEAN NOT NULL DEFAULT TRUE,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_home_exercises_case ON home_exercises (recovery_case_id);

CREATE TABLE home_exercise_logs (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    home_exercise_id  UUID NOT NULL REFERENCES home_exercises (id) ON DELETE CASCADE,
    performed_on      DATE NOT NULL,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_home_exercise_logs_exercise_date ON home_exercise_logs (home_exercise_id, performed_on);
