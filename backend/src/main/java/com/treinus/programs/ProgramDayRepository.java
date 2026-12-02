package com.treinus.programs;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;
import java.util.UUID;

public interface ProgramDayRepository extends JpaRepository<ProgramDay, UUID> {

    Optional<ProgramDay> findByIdAndProgramWeekId(UUID id, UUID programWeekId);

    @Query("""
            SELECT pd FROM ProgramDay pd
            JOIN pd.programWeek pw
            JOIN pw.program p
            WHERE p.user.id = :userId AND p.status = 'ACTIVE'
              AND pw.weekNumber = :weekNumber AND pd.dayOfWeek = :dayOfWeek
            """)
    Optional<ProgramDay> findActiveProgramDay(@Param("userId") UUID userId,
            @Param("weekNumber") Integer weekNumber, @Param("dayOfWeek") Integer dayOfWeek);
}
