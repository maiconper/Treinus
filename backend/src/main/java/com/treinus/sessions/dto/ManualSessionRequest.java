package com.treinus.sessions.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PastOrPresent;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

public record ManualSessionRequest(
        UUID workoutId,
        UUID programDayId,
        String name,
        @NotNull @PastOrPresent LocalDate date,
        List<ManualExerciseEntry> exercises
) {}
