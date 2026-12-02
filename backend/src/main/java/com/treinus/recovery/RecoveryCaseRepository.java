package com.treinus.recovery;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface RecoveryCaseRepository extends JpaRepository<RecoveryCase, UUID> {

    List<RecoveryCase> findByUserIdOrderByCreatedAtDesc(UUID userId);

    List<RecoveryCase> findByUserIdAndStatusOrderByCreatedAtDesc(UUID userId, RecoveryCaseStatus status);

    Optional<RecoveryCase> findByIdAndUserId(UUID id, UUID userId);
}
