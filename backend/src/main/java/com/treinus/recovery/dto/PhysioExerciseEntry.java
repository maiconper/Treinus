package com.treinus.recovery.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record PhysioExerciseEntry(
        @NotBlank @Size(max = 150) String name,
        @Min(1) Integer sets,
        @Min(1) Integer reps,
        @Min(1) Integer holdSeconds,
        @Size(max = 60) String load,
        @Size(max = 255) String notes
) {}
