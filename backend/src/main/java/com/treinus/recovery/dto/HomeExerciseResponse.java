package com.treinus.recovery.dto;

import com.treinus.recovery.HomeExercise;
import com.treinus.recovery.HomeExerciseLog;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * Exercício do plano em casa. {@code logDates} traz uma data por execução (com repetições
 * quando feito mais de uma vez no dia); o cliente deriva "feito hoje" e a adesão a partir dela.
 */
public record HomeExerciseResponse(
        UUID id,
        int orderIndex,
        String name,
        Integer sets,
        Integer reps,
        Integer holdSeconds,
        String load,
        String notes,
        int timesPerDay,
        boolean active,
        LocalDate createdOn,
        List<LocalDate> logDates
) {
    public static HomeExerciseResponse from(HomeExercise e, java.time.ZoneId zone) {
        return new HomeExerciseResponse(
                e.getId(),
                e.getOrderIndex(),
                e.getName(),
                e.getSets(),
                e.getReps(),
                e.getHoldSeconds(),
                e.getLoad(),
                e.getNotes(),
                e.getTimesPerDay(),
                e.isActive(),
                e.getCreatedAt() != null ? LocalDate.ofInstant(e.getCreatedAt(), zone) : null,
                e.getLogs().stream().map(HomeExerciseLog::getPerformedOn).toList());
    }
}
