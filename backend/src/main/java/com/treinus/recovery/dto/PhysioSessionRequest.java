package com.treinus.recovery.dto;

import com.treinus.recovery.PhysioLocation;
import com.treinus.recovery.PhysioModality;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PastOrPresent;

import java.time.LocalDate;
import java.util.List;
import java.util.Set;

/** Usado tanto no registro quanto na edição de uma sessão de fisioterapia. */
public record PhysioSessionRequest(
        @NotNull @PastOrPresent LocalDate performedOn,
        @Min(1) Integer durationMinutes,
        @NotNull PhysioLocation location,
        @Min(0) @Max(10) Integer painBefore,
        @Min(0) @Max(10) Integer painAfter,
        Set<PhysioModality> modalities,
        String notes,
        List<@Valid PhysioExerciseEntry> exercises
) {}
