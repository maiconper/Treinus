package com.treinus.recovery.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.PastOrPresent;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;

/** achievedOn nulo = marco pendente. */
public record RecoveryMilestoneRequest(
        @NotBlank @Size(max = 150) String title,
        @PastOrPresent LocalDate achievedOn
) {}
