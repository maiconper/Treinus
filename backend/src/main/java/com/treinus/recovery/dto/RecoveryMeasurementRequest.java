package com.treinus.recovery.dto;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PastOrPresent;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.LocalDate;

public record RecoveryMeasurementRequest(
        @NotNull @PastOrPresent LocalDate measuredOn,
        @NotNull @DecimalMin("0") @DecimalMax("999999") BigDecimal value,
        @Size(max = 255) String notes
) {}
