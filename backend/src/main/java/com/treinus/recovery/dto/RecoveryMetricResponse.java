package com.treinus.recovery.dto;

import com.treinus.recovery.RecoveryMetric;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

/** Medida funcional com todas as medições, em ordem cronológica. */
public record RecoveryMetricResponse(
        UUID id,
        String name,
        String unit,
        BigDecimal targetValue,
        boolean higherIsBetter,
        List<RecoveryMeasurementResponse> measurements
) {
    public static RecoveryMetricResponse from(RecoveryMetric m) {
        return new RecoveryMetricResponse(
                m.getId(),
                m.getName(),
                m.getUnit(),
                m.getTargetValue(),
                m.isHigherIsBetter(),
                m.getMeasurements().stream().map(RecoveryMeasurementResponse::from).toList());
    }
}
