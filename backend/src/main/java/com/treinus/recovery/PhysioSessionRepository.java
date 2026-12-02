package com.treinus.recovery;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface PhysioSessionRepository extends JpaRepository<PhysioSession, UUID> {

    Optional<PhysioSession> findByIdAndRecoveryCaseId(UUID id, UUID recoveryCaseId);

    @Query("""
            SELECT DISTINCT e.name FROM PhysioExercise e
            WHERE e.session.recoveryCase.user.id = :userId
            ORDER BY e.name
            """)
    List<String> findDistinctExerciseNamesByUserId(@Param("userId") UUID userId);
}
