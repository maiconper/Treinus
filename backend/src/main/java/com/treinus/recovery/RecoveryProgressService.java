package com.treinus.recovery;

import com.treinus.recovery.dto.*;
import com.treinus.shared.exception.BusinessException;
import com.treinus.shared.exception.ResourceNotFoundException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Acompanhamento da evolução dentro de um caso de recuperação: medidas funcionais, marcos e
 * plano de exercícios em casa. Como o restante do módulo, não gera XP nem mexe na sequência.
 *
 * Criar e editar exige o caso em andamento (ACTIVE); excluir é sempre permitido.
 *
 * Filhos novos são adicionados à coleção do caso (já gerenciado na transação) e gravados com
 * {@code caseRepository.flush()}, que os persiste via cascade no próprio objeto e preenche o id.
 * Não usar {@code save/saveAndFlush(caso)}: para entidade existente isso vira um merge, que grava
 * uma CÓPIA do filho — o objeto original fica com id null e a resposta sai sem id.
 */
@Service
@Transactional
public class RecoveryProgressService {

    private static final ZoneId ZONE = ZoneId.systemDefault();

    private final RecoveryCaseRepository caseRepository;

    public RecoveryProgressService(RecoveryCaseRepository caseRepository) {
        this.caseRepository = caseRepository;
    }

    // ── Medidas funcionais ───────────────────────────────────────────────────

    public RecoveryMetricResponse addMetric(UUID caseId, RecoveryMetricRequest request, UUID userId) {
        RecoveryCase recoveryCase = findActiveCase(caseId, userId);
        RecoveryMetric metric = new RecoveryMetric();
        metric.setRecoveryCase(recoveryCase);
        applyMetric(metric, request);
        recoveryCase.getMetrics().add(metric);
        caseRepository.flush();
        return RecoveryMetricResponse.from(metric);
    }

    public RecoveryMetricResponse updateMetric(UUID caseId, UUID metricId, RecoveryMetricRequest request, UUID userId) {
        RecoveryMetric metric = findMetric(findActiveCase(caseId, userId), metricId);
        applyMetric(metric, request);
        return RecoveryMetricResponse.from(metric);
    }

    public void deleteMetric(UUID caseId, UUID metricId, UUID userId) {
        RecoveryCase recoveryCase = findCase(caseId, userId);
        recoveryCase.getMetrics().remove(findMetric(recoveryCase, metricId));
    }

    public RecoveryMetricResponse addMeasurement(UUID caseId, UUID metricId,
                                                 RecoveryMeasurementRequest request, UUID userId) {
        RecoveryMetric metric = findMetric(findActiveCase(caseId, userId), metricId);
        RecoveryMeasurement measurement = new RecoveryMeasurement();
        measurement.setMetric(metric);
        measurement.setMeasuredOn(request.measuredOn());
        measurement.setValue(request.value());
        measurement.setNotes(blankToNull(request.notes()));
        metric.getMeasurements().add(measurement);
        // mantém a lista cronológica na resposta (o @OrderBy só vale ao recarregar do banco)
        metric.getMeasurements().sort(Comparator.comparing(RecoveryMeasurement::getMeasuredOn));
        caseRepository.flush();
        return RecoveryMetricResponse.from(metric);
    }

    public void deleteMeasurement(UUID caseId, UUID metricId, UUID measurementId, UUID userId) {
        RecoveryMetric metric = findMetric(findCase(caseId, userId), metricId);
        boolean removed = metric.getMeasurements().removeIf(m -> m.getId().equals(measurementId));
        if (!removed) throw ResourceNotFoundException.of("RecoveryMeasurement", measurementId);
    }

    // ── Marcos ───────────────────────────────────────────────────────────────

    public RecoveryMilestoneResponse addMilestone(UUID caseId, RecoveryMilestoneRequest request, UUID userId) {
        RecoveryCase recoveryCase = findActiveCase(caseId, userId);
        int nextOrder = recoveryCase.getMilestones().stream()
                .mapToInt(RecoveryMilestone::getOrderIndex).max().orElse(-1) + 1;

        RecoveryMilestone milestone = new RecoveryMilestone();
        milestone.setRecoveryCase(recoveryCase);
        milestone.setOrderIndex(nextOrder);
        milestone.setTitle(request.title().trim());
        milestone.setAchievedOn(request.achievedOn());
        recoveryCase.getMilestones().add(milestone);
        caseRepository.flush();
        return RecoveryMilestoneResponse.from(milestone);
    }

    public RecoveryMilestoneResponse updateMilestone(UUID caseId, UUID milestoneId,
                                                     RecoveryMilestoneRequest request, UUID userId) {
        RecoveryMilestone milestone = findMilestone(findActiveCase(caseId, userId), milestoneId);
        milestone.setTitle(request.title().trim());
        milestone.setAchievedOn(request.achievedOn());
        return RecoveryMilestoneResponse.from(milestone);
    }

    public void deleteMilestone(UUID caseId, UUID milestoneId, UUID userId) {
        RecoveryCase recoveryCase = findCase(caseId, userId);
        recoveryCase.getMilestones().remove(findMilestone(recoveryCase, milestoneId));
    }

    // ── Plano em casa ────────────────────────────────────────────────────────

    /**
     * Substitui o plano pela lista recebida, na ordem dada. Itens com id são atualizados (e
     * reativados, se estavam inativos); sem id são criados. Exercícios que saem do plano são
     * excluídos se nunca foram feitos, ou ficam inativos para preservar o histórico de adesão.
     */
    public List<HomeExerciseResponse> replaceHomePlan(UUID caseId, HomePlanRequest request, UUID userId) {
        RecoveryCase recoveryCase = findActiveCase(caseId, userId);
        Map<UUID, HomeExercise> existing = recoveryCase.getHomeExercises().stream()
                .collect(Collectors.toMap(HomeExercise::getId, Function.identity()));

        Set<UUID> kept = new HashSet<>();
        int order = 0;
        for (HomeExerciseEntry entry : request.exercises()) {
            HomeExercise exercise;
            if (entry.id() != null) {
                exercise = existing.get(entry.id());
                if (exercise == null) throw ResourceNotFoundException.of("HomeExercise", entry.id());
                if (!kept.add(entry.id())) throw new BusinessException("Duplicated home exercise in plan");
            } else {
                exercise = new HomeExercise();
                exercise.setRecoveryCase(recoveryCase);
                recoveryCase.getHomeExercises().add(exercise);
            }
            exercise.setOrderIndex(order++);
            exercise.setName(entry.name().trim());
            exercise.setSets(entry.sets());
            exercise.setReps(entry.reps());
            exercise.setHoldSeconds(entry.holdSeconds());
            exercise.setLoad(blankToNull(entry.load()));
            exercise.setNotes(blankToNull(entry.notes()));
            exercise.setTimesPerDay(entry.timesPerDay());
            exercise.setActive(true);
        }

        for (HomeExercise exercise : existing.values()) {
            if (kept.contains(exercise.getId())) continue;
            if (exercise.getLogs().isEmpty()) {
                recoveryCase.getHomeExercises().remove(exercise);
            } else {
                exercise.setActive(false);
                exercise.setOrderIndex(order++);
            }
        }

        caseRepository.flush();
        recoveryCase.getHomeExercises().sort(Comparator.comparing(HomeExercise::getOrderIndex));
        return recoveryCase.getHomeExercises().stream()
                .map(e -> HomeExerciseResponse.from(e, ZONE))
                .toList();
    }

    /** Registra uma execução no dia informado, até o limite de vezes por dia do exercício. */
    public HomeExerciseResponse logHomeExercise(UUID caseId, UUID exerciseId,
                                                HomeExerciseLogRequest request, UUID userId) {
        HomeExercise exercise = findHomeExercise(findActiveCase(caseId, userId), exerciseId);
        if (!exercise.isActive()) {
            throw new BusinessException("Home exercise is no longer part of the plan");
        }
        long doneThatDay = exercise.getLogs().stream()
                .filter(l -> l.getPerformedOn().equals(request.performedOn()))
                .count();
        if (doneThatDay >= exercise.getTimesPerDay()) {
            throw new BusinessException("Home exercise already done the planned times on this day");
        }

        HomeExerciseLog log = new HomeExerciseLog();
        log.setHomeExercise(exercise);
        log.setPerformedOn(request.performedOn());
        exercise.getLogs().add(log);
        exercise.getLogs().sort(Comparator.comparing(HomeExerciseLog::getPerformedOn));
        caseRepository.flush();
        return HomeExerciseResponse.from(exercise, ZONE);
    }

    /** Desfaz a execução mais recente registrada no dia (o "desmarcar" do checklist). */
    public HomeExerciseResponse undoHomeExerciseLog(UUID caseId, UUID exerciseId, LocalDate date, UUID userId) {
        HomeExercise exercise = findHomeExercise(findCase(caseId, userId), exerciseId);
        HomeExerciseLog latest = exercise.getLogs().stream()
                .filter(l -> l.getPerformedOn().equals(date))
                .max(Comparator.comparing(HomeExerciseLog::getCreatedAt,
                        Comparator.nullsFirst(Comparator.naturalOrder())))
                .orElseThrow(() -> new ResourceNotFoundException("No execution registered on " + date));
        exercise.getLogs().remove(latest);
        return HomeExerciseResponse.from(exercise, ZONE);
    }

    // ── Helpers ──────────────────────────────────────────────────────────────

    private RecoveryCase findCase(UUID id, UUID userId) {
        return caseRepository.findByIdAndUserId(id, userId)
                .orElseThrow(() -> ResourceNotFoundException.of("RecoveryCase", id));
    }

    private RecoveryCase findActiveCase(UUID id, UUID userId) {
        RecoveryCase recoveryCase = findCase(id, userId);
        if (recoveryCase.getStatus() != RecoveryCaseStatus.ACTIVE) {
            throw new BusinessException("Recovery case is completed; reopen it to make changes");
        }
        return recoveryCase;
    }

    private RecoveryMetric findMetric(RecoveryCase recoveryCase, UUID metricId) {
        return recoveryCase.getMetrics().stream()
                .filter(m -> m.getId().equals(metricId))
                .findFirst()
                .orElseThrow(() -> ResourceNotFoundException.of("RecoveryMetric", metricId));
    }

    private RecoveryMilestone findMilestone(RecoveryCase recoveryCase, UUID milestoneId) {
        return recoveryCase.getMilestones().stream()
                .filter(m -> m.getId().equals(milestoneId))
                .findFirst()
                .orElseThrow(() -> ResourceNotFoundException.of("RecoveryMilestone", milestoneId));
    }

    private HomeExercise findHomeExercise(RecoveryCase recoveryCase, UUID exerciseId) {
        return recoveryCase.getHomeExercises().stream()
                .filter(e -> e.getId().equals(exerciseId))
                .findFirst()
                .orElseThrow(() -> ResourceNotFoundException.of("HomeExercise", exerciseId));
    }

    private void applyMetric(RecoveryMetric metric, RecoveryMetricRequest request) {
        metric.setName(request.name().trim());
        metric.setUnit(request.unit().trim());
        metric.setTargetValue(request.targetValue());
        metric.setHigherIsBetter(request.higherIsBetter() == null || request.higherIsBetter());
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
}
