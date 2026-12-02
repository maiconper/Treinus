-- Recuperação funcional: casos (lesão/cirurgia), sessões de fisioterapia,
-- recursos/modalidades aplicados e exercícios realizados.

CREATE TABLE recovery_cases (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id      UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    title        VARCHAR(150) NOT NULL,
    type         VARCHAR(20) NOT NULL,
    body_region  VARCHAR(100),
    event_date   DATE,
    status       VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
    notes        TEXT,
    ended_at     TIMESTAMPTZ,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_recovery_cases_user_status ON recovery_cases (user_id, status);

CREATE TABLE physio_sessions (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    recovery_case_id  UUID NOT NULL REFERENCES recovery_cases (id) ON DELETE CASCADE,
    performed_on      DATE NOT NULL,
    duration_minutes  INTEGER CHECK (duration_minutes > 0),
    location          VARCHAR(20) NOT NULL,
    pain_before       INTEGER CHECK (pain_before BETWEEN 0 AND 10),
    pain_after        INTEGER CHECK (pain_after BETWEEN 0 AND 10),
    notes             TEXT,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_physio_sessions_case_date ON physio_sessions (recovery_case_id, performed_on DESC);

CREATE TABLE physio_session_modalities (
    physio_session_id UUID NOT NULL REFERENCES physio_sessions (id) ON DELETE CASCADE,
    modality          VARCHAR(30) NOT NULL,
    PRIMARY KEY (physio_session_id, modality)
);

CREATE TABLE physio_exercises (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    physio_session_id UUID NOT NULL REFERENCES physio_sessions (id) ON DELETE CASCADE,
    order_index       INTEGER NOT NULL,
    name              VARCHAR(150) NOT NULL,
    sets              INTEGER CHECK (sets > 0),
    reps              INTEGER CHECK (reps > 0),
    hold_seconds      INTEGER CHECK (hold_seconds > 0),
    load              VARCHAR(60),
    notes             VARCHAR(255)
);

CREATE INDEX idx_physio_exercises_session_id ON physio_exercises (physio_session_id);
