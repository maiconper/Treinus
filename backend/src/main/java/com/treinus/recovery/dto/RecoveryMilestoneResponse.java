package com.treinus.recovery.dto;

import com.treinus.recovery.RecoveryMilestone;

import java.time.LocalDate;
import java.util.UUID;

public record RecoveryMilestoneResponse(
        UUID id,
        String title,
        int orderIndex,
        LocalDate achievedOn
) {
    public static RecoveryMilestoneResponse from(RecoveryMilestone m) {
        return new RecoveryMilestoneResponse(m.getId(), m.getTitle(), m.getOrderIndex(), m.getAchievedOn());
    }
}
