package com.treinus.recovery.dto;

import com.treinus.recovery.PhysioLocation;
import com.treinus.recovery.PhysioModality;
import com.treinus.recovery.PhysioSession;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

public record PhysioSessionResponse(
        UUID id,
        UUID recoveryCaseId,
        LocalDate performedOn,
        Integer durationMinutes,
        PhysioLocation location,
        Integer painBefore,
        Integer painAfter,
        List<PhysioModality> modalities,
        String notes,
        List<PhysioExerciseResponse> exercises,
        Instant createdAt
) {
    public static PhysioSessionResponse from(PhysioSession s) {
        return new PhysioSessionResponse(
                s.getId(),
                s.getRecoveryCase().getId(),
                s.getPerformedOn(),
                s.getDurationMinutes(),
                s.getLocation(),
                s.getPainBefore(),
                s.getPainAfter(),
                s.getModalities().stream().sorted().toList(),
                s.getNotes(),
                s.getExercises().stream().map(PhysioExerciseResponse::from).toList(),
                s.getCreatedAt());
    }
}
