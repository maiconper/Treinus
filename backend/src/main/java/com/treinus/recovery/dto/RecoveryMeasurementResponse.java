package com.treinus.recovery.dto;

import com.treinus.recovery.RecoveryMeasurement;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

public record RecoveryMeasurementResponse(
        UUID id,
        LocalDate measuredOn,
        BigDecimal value,
        String notes
) {
    public static RecoveryMeasurementResponse from(RecoveryMeasurement m) {
        return new RecoveryMeasurementResponse(m.getId(), m.getMeasuredOn(), m.getValue(), m.getNotes());
    }
}
