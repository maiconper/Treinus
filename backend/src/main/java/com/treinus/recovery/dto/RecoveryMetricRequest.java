package com.treinus.recovery.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;

/** Criação/edição de uma medida funcional. higherIsBetter nulo = true. */
public record RecoveryMetricRequest(
        @NotBlank @Size(max = 100) String name,
        @NotBlank @Size(max = 20) String unit,
        @DecimalMin("0") BigDecimal targetValue,
        Boolean higherIsBetter
) {}
