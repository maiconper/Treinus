package com.treinus.recovery;

import com.treinus.recovery.dto.*;
import com.treinus.shared.exception.BusinessException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.lenient;

@ExtendWith(MockitoExtension.class)
class RecoveryProgressServiceTest {

    @Mock RecoveryCaseRepository caseRepository;
    @InjectMocks RecoveryProgressService service;

    private final UUID userId = UUID.randomUUID();
    private final LocalDate today = LocalDate.now();
    private RecoveryCase recoveryCase;

    @BeforeEach
    void setUp() {
        recoveryCase = new RecoveryCase();
        recoveryCase.setId(UUID.randomUUID());
        recoveryCase.setTitle("LCA joelho direito");
        recoveryCase.setType(RecoveryCaseType.SURGERY);
        lenient().when(caseRepository.findByIdAndUserId(recoveryCase.getId(), userId))
                .thenReturn(Optional.of(recoveryCase));
    }

    // ── Plano em casa ────────────────────────────────────────────────────────

    @Test
    void replaceHomePlan_keepsLoggedExerciseAsInactive_andDeletesUnloggedOne() {
        HomeExercise logged = homeExercise("Ponte", 2);
        addLog(logged, today.minusDays(1));
        HomeExercise neverDone = homeExercise("Agachamento na parede", 1);

        var plan = new HomePlanRequest(List.of(
                new HomeExerciseEntry(null, "Elevação de perna estendida", 3, 10, null, null, null, 2)));
        var result = service.replaceHomePlan(recoveryCase.getId(), plan, userId);

        assertThat(recoveryCase.getHomeExercises()).doesNotContain(neverDone);
        assertThat(logged.isActive()).isFalse();
        assertThat(result).extracting(HomeExerciseResponse::name)
                .containsExactly("Elevação de perna estendida", "Ponte");
        assertThat(result).extracting(HomeExerciseResponse::active).containsExactly(true, false);
    }

    @Test
    void replaceHomePlan_updatesAndReactivatesExistingById() {
        HomeExercise e = homeExercise("Ponte", 1);
        e.setActive(false);

        service.replaceHomePlan(recoveryCase.getId(), new HomePlanRequest(List.of(
                new HomeExerciseEntry(e.getId(), "Ponte unilateral", 3, 12, null, null, null, 2))), userId);

        assertThat(e.isActive()).isTrue();
        assertThat(e.getName()).isEqualTo("Ponte unilateral");
        assertThat(e.getTimesPerDay()).isEqualTo(2);
    }

    @Test
    void logHomeExercise_stopsAtTimesPerDay() {
        HomeExercise e = homeExercise("Ponte", 2);
        var req = new HomeExerciseLogRequest(today);

        service.logHomeExercise(recoveryCase.getId(), e.getId(), req, userId);
        var afterSecond = service.logHomeExercise(recoveryCase.getId(), e.getId(), req, userId);

        assertThat(afterSecond.logDates()).containsExactly(today, today);
        assertThatThrownBy(() -> service.logHomeExercise(recoveryCase.getId(), e.getId(), req, userId))
                .isInstanceOf(BusinessException.class);
    }

    @Test
    void undoHomeExerciseLog_removesOneExecutionOfThatDay() {
        HomeExercise e = homeExercise("Ponte", 2);
        addLog(e, today);
        addLog(e, today);
        addLog(e, today.minusDays(1));

        var result = service.undoHomeExerciseLog(recoveryCase.getId(), e.getId(), today, userId);

        assertThat(result.logDates()).containsExactlyInAnyOrder(today, today.minusDays(1));
    }

    // ── Medidas e marcos ─────────────────────────────────────────────────────

    @Test
    void addMeasurement_keepsChronologicalOrder() {
        RecoveryMetric metric = new RecoveryMetric();
        metric.setId(UUID.randomUUID());
        metric.setRecoveryCase(recoveryCase);
        metric.setName("Flexão do joelho");
        metric.setUnit("°");
        recoveryCase.getMetrics().add(metric);

        service.addMeasurement(recoveryCase.getId(), metric.getId(),
                new RecoveryMeasurementRequest(today, new BigDecimal("95"), null), userId);
        var result = service.addMeasurement(recoveryCase.getId(), metric.getId(),
                new RecoveryMeasurementRequest(today.minusDays(14), new BigDecimal("70"), null), userId);

        assertThat(result.measurements()).extracting(RecoveryMeasurementResponse::value)
                .containsExactly(new BigDecimal("70"), new BigDecimal("95"));
    }

    @Test
    void addMetric_defaultsHigherIsBetterToTrue() {
        var result = service.addMetric(recoveryCase.getId(),
                new RecoveryMetricRequest("Força de preensão", "kg", new BigDecimal("30"), null), userId);
        assertThat(result.higherIsBetter()).isTrue();
    }

    @Test
    void addMilestone_appendsAtTheEnd() {
        service.addMilestone(recoveryCase.getId(), new RecoveryMilestoneRequest("Andar sem muletas", null), userId);
        var second = service.addMilestone(recoveryCase.getId(),
                new RecoveryMilestoneRequest("Voltar a correr", null), userId);
        assertThat(second.orderIndex()).isEqualTo(1);
    }

    @Test
    void completedCase_rejectsChanges() {
        recoveryCase.setStatus(RecoveryCaseStatus.COMPLETED);
        assertThatThrownBy(() -> service.addMilestone(recoveryCase.getId(),
                new RecoveryMilestoneRequest("Voltar a correr", null), userId))
                .isInstanceOf(BusinessException.class);
    }

    // ── helpers ──────────────────────────────────────────────────────────────

    private HomeExercise homeExercise(String name, int timesPerDay) {
        HomeExercise e = new HomeExercise();
        e.setId(UUID.randomUUID());
        e.setRecoveryCase(recoveryCase);
        e.setName(name);
        e.setTimesPerDay(timesPerDay);
        e.setOrderIndex(recoveryCase.getHomeExercises().size());
        recoveryCase.getHomeExercises().add(e);
        return e;
    }

    private void addLog(HomeExercise e, LocalDate date) {
        HomeExerciseLog log = new HomeExerciseLog();
        log.setHomeExercise(e);
        log.setPerformedOn(date);
        log.setCreatedAt(Instant.now().plusNanos(e.getLogs().size()));
        e.getLogs().add(log);
    }
}
