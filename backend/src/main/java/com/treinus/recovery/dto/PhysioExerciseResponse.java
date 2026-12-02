package com.treinus.recovery.dto;

import com.treinus.recovery.PhysioExercise;

import java.util.UUID;

public record PhysioExerciseResponse(
        UUID id,
        int orderIndex,
        String name,
        Integer sets,
        Integer reps,
        Integer holdSeconds,
        String load,
        String notes
) {
    public static PhysioExerciseResponse from(PhysioExercise e) {
        return new PhysioExerciseResponse(
                e.getId(), e.getOrderIndex(), e.getName(), e.getSets(), e.getReps(),
                e.getHoldSeconds(), e.getLoad(), e.getNotes());
    }
}
