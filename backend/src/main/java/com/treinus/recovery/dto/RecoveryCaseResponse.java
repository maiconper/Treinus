package com.treinus.recovery.dto;

import com.treinus.recovery.PhysioSession;
import com.treinus.recovery.RecoveryCase;
import com.treinus.recovery.RecoveryCaseStatus;
import com.treinus.recovery.RecoveryCaseType;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.UUID;

/**
 * Caso de recuperação com resumo derivado das sessões (contagem, última sessão, última dor).
 * {@code sessions}, {@code metrics}, {@code milestones} e {@code homeExercises} vêm preenchidos
 * só no detalhe; na listagem vêm vazios. {@code homeExercises} inclui os inativos (removidos do
 * plano com execuções registradas), para o relatório calcular a adesão.
 */
public record RecoveryCaseResponse(
        UUID id,
        String title,
        RecoveryCaseType type,
        String bodyRegion,
        LocalDate eventDate,
        RecoveryCaseStatus status,
        String notes,
        Instant endedAt,
        Instant createdAt,
        int sessionsCount,
        LocalDate lastSessionDate,
        Integer lastPain,
        int milestonesTotal,
        int milestonesAchieved,
        List<PhysioSessionResponse> sessions,
        List<RecoveryMetricResponse> metrics,
        List<RecoveryMilestoneResponse> milestones,
        List<HomeExerciseResponse> homeExercises
) {
    private static final ZoneId ZONE = ZoneId.systemDefault();

    public static RecoveryCaseResponse from(RecoveryCase c, boolean includeSessions) {
        // sessions já vem ordenado por performedOn DESC (mais recente primeiro)
        List<PhysioSession> sessions = c.getSessions();
        PhysioSession last = sessions.isEmpty() ? null : sessions.get(0);
        Integer lastPain = last == null ? null
                : (last.getPainAfter() != null ? last.getPainAfter() : last.getPainBefore());

        return new RecoveryCaseResponse(
                c.getId(),
                c.getTitle(),
                c.getType(),
                c.getBodyRegion(),
                c.getEventDate(),
                c.getStatus(),
                c.getNotes(),
                c.getEndedAt(),
                c.getCreatedAt(),
                sessions.size(),
                last == null ? null : last.getPerformedOn(),
                lastPain,
                c.getMilestones().size(),
                (int) c.getMilestones().stream().filter(m -> m.getAchievedOn() != null).count(),
                includeSessions
                        ? sessions.stream().map(PhysioSessionResponse::from).toList()
                        : List.of(),
                includeSessions
                        ? c.getMetrics().stream().map(RecoveryMetricResponse::from).toList()
                        : List.of(),
                includeSessions
                        ? c.getMilestones().stream().map(RecoveryMilestoneResponse::from).toList()
                        : List.of(),
                includeSessions
                        ? c.getHomeExercises().stream().map(e -> HomeExerciseResponse.from(e, ZONE)).toList()
                        : List.of());
    }
}
