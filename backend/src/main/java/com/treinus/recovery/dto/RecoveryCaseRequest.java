package com.treinus.recovery.dto;

import com.treinus.recovery.RecoveryCaseType;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PastOrPresent;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;

/** Usado tanto na criação quanto na edição de um caso de recuperação. */
public record RecoveryCaseRequest(
        @NotBlank(message = "Title is required")
        @Size(max = 150)
        String title,

        @NotNull
        RecoveryCaseType type,

        @Size(max = 100)
        String bodyRegion,

        @PastOrPresent
        LocalDate eventDate,

        String notes
) {}
