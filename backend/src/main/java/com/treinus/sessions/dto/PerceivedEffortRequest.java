package com.treinus.sessions.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;

/**
 * Percepção de esforço do exercício: 1 = muito leve, 2 = leve, 3 = ideal, 4 = pesado, 5 = máximo.
 * {@code null} limpa a avaliação.
 */
public record PerceivedEffortRequest(
        @Min(value = 1, message = "Effort must be between 1 and 5")
        @Max(value = 5, message = "Effort must be between 1 and 5")
        Integer effort
) {
}
