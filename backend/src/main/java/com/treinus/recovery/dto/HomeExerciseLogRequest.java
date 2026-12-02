package com.treinus.recovery.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PastOrPresent;

import java.time.LocalDate;

/** Data vem do cliente (dia local do usuário), não do relógio do servidor. */
public record HomeExerciseLogRequest(
        @NotNull @PastOrPresent LocalDate performedOn
) {}
