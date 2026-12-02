package com.treinus.recovery;

import com.treinus.recovery.dto.*;
import com.treinus.users.User;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/recovery")
@Tag(name = "Recovery", description = "Recuperação funcional: casos de lesão/cirurgia e sessões de fisioterapia")
@SecurityRequirement(name = "bearerAuth")
public class RecoveryController {

    private final RecoveryService recoveryService;
    private final RecoveryProgressService progressService;

    public RecoveryController(RecoveryService recoveryService, RecoveryProgressService progressService) {
        this.recoveryService = recoveryService;
        this.progressService = progressService;
    }

    @GetMapping("/cases")
    @Operation(summary = "Listar casos de recuperação (filtro opcional por status)")
    public ResponseEntity<List<RecoveryCaseResponse>> list(
            @AuthenticationPrincipal User user,
            @RequestParam(required = false) RecoveryCaseStatus status) {
        return ResponseEntity.ok(recoveryService.findAll(user.getId(), status));
    }

    @GetMapping("/cases/{id}")
    @Operation(summary = "Obter caso com todas as sessões de fisioterapia")
    public ResponseEntity<RecoveryCaseResponse> getById(
            @AuthenticationPrincipal User user,
            @PathVariable UUID id) {
        return ResponseEntity.ok(recoveryService.findById(id, user.getId()));
    }

    @PostMapping("/cases")
    @Operation(summary = "Criar caso de recuperação")
    public ResponseEntity<RecoveryCaseResponse> create(
            @AuthenticationPrincipal User user,
            @Valid @RequestBody RecoveryCaseRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(recoveryService.create(request, user.getId()));
    }

    @PutMapping("/cases/{id}")
    @Operation(summary = "Atualizar caso de recuperação")
    public ResponseEntity<RecoveryCaseResponse> update(
            @AuthenticationPrincipal User user,
            @PathVariable UUID id,
            @Valid @RequestBody RecoveryCaseRequest request) {
        return ResponseEntity.ok(recoveryService.update(id, request, user.getId()));
    }

    @PostMapping("/cases/{id}/complete")
    @Operation(summary = "Marcar caso como concluído (recuperação finalizada)")
    public ResponseEntity<RecoveryCaseResponse> complete(
            @AuthenticationPrincipal User user,
            @PathVariable UUID id) {
        return ResponseEntity.ok(recoveryService.complete(id, user.getId()));
    }

    @PostMapping("/cases/{id}/reopen")
    @Operation(summary = "Reabrir caso concluído")
    public ResponseEntity<RecoveryCaseResponse> reopen(
            @AuthenticationPrincipal User user,
            @PathVariable UUID id) {
        return ResponseEntity.ok(recoveryService.reopen(id, user.getId()));
    }

    @DeleteMapping("/cases/{id}")
    @Operation(summary = "Excluir caso e todas as suas sessões")
    public ResponseEntity<Void> delete(
            @AuthenticationPrincipal User user,
            @PathVariable UUID id) {
        recoveryService.delete(id, user.getId());
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/cases/{id}/sessions/{sessionId}")
    @Operation(summary = "Obter sessão de fisioterapia")
    public ResponseEntity<PhysioSessionResponse> getSession(
            @AuthenticationPrincipal User user,
            @PathVariable UUID id,
            @PathVariable UUID sessionId) {
        return ResponseEntity.ok(recoveryService.findSession(id, sessionId, user.getId()));
    }

    @PostMapping("/cases/{id}/sessions")
    @Operation(summary = "Registrar sessão de fisioterapia")
    public ResponseEntity<PhysioSessionResponse> addSession(
            @AuthenticationPrincipal User user,
            @PathVariable UUID id,
            @Valid @RequestBody PhysioSessionRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(recoveryService.addSession(id, request, user.getId()));
    }

    @PutMapping("/cases/{id}/sessions/{sessionId}")
    @Operation(summary = "Editar sessão de fisioterapia")
    public ResponseEntity<PhysioSessionResponse> updateSession(
            @AuthenticationPrincipal User user,
            @PathVariable UUID id,
            @PathVariable UUID sessionId,
            @Valid @RequestBody PhysioSessionRequest request) {
        return ResponseEntity.ok(recoveryService.updateSession(id, sessionId, request, user.getId()));
    }

    @DeleteMapping("/cases/{id}/sessions/{sessionId}")
    @Operation(summary = "Excluir sessão de fisioterapia")
    public ResponseEntity<Void> deleteSession(
            @AuthenticationPrincipal User user,
            @PathVariable UUID id,
            @PathVariable UUID sessionId) {
        recoveryService.deleteSession(id, sessionId, user.getId());
        return ResponseEntity.noContent().build();
    }

    // ── Medidas funcionais ───────────────────────────────────────────────────

    @PostMapping("/cases/{id}/metrics")
    @Operation(summary = "Criar medida funcional (ex.: flexão do joelho em graus)")
    public ResponseEntity<RecoveryMetricResponse> addMetric(
            @AuthenticationPrincipal User user,
            @PathVariable UUID id,
            @Valid @RequestBody RecoveryMetricRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(progressService.addMetric(id, request, user.getId()));
    }

    @PutMapping("/cases/{id}/metrics/{metricId}")
    @Operation(summary = "Editar medida funcional (nome, unidade, meta, direção)")
    public ResponseEntity<RecoveryMetricResponse> updateMetric(
            @AuthenticationPrincipal User user,
            @PathVariable UUID id,
            @PathVariable UUID metricId,
            @Valid @RequestBody RecoveryMetricRequest request) {
        return ResponseEntity.ok(progressService.updateMetric(id, metricId, request, user.getId()));
    }

    @DeleteMapping("/cases/{id}/metrics/{metricId}")
    @Operation(summary = "Excluir medida funcional e suas medições")
    public ResponseEntity<Void> deleteMetric(
            @AuthenticationPrincipal User user,
            @PathVariable UUID id,
            @PathVariable UUID metricId) {
        progressService.deleteMetric(id, metricId, user.getId());
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/cases/{id}/metrics/{metricId}/measurements")
    @Operation(summary = "Registrar medição; devolve a medida atualizada")
    public ResponseEntity<RecoveryMetricResponse> addMeasurement(
            @AuthenticationPrincipal User user,
            @PathVariable UUID id,
            @PathVariable UUID metricId,
            @Valid @RequestBody RecoveryMeasurementRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(progressService.addMeasurement(id, metricId, request, user.getId()));
    }

    @DeleteMapping("/cases/{id}/metrics/{metricId}/measurements/{measurementId}")
    @Operation(summary = "Excluir medição")
    public ResponseEntity<Void> deleteMeasurement(
            @AuthenticationPrincipal User user,
            @PathVariable UUID id,
            @PathVariable UUID metricId,
            @PathVariable UUID measurementId) {
        progressService.deleteMeasurement(id, metricId, measurementId, user.getId());
        return ResponseEntity.noContent().build();
    }

    // ── Marcos ───────────────────────────────────────────────────────────────

    @PostMapping("/cases/{id}/milestones")
    @Operation(summary = "Adicionar marco funcional")
    public ResponseEntity<RecoveryMilestoneResponse> addMilestone(
            @AuthenticationPrincipal User user,
            @PathVariable UUID id,
            @Valid @RequestBody RecoveryMilestoneRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(progressService.addMilestone(id, request, user.getId()));
    }

    @PutMapping("/cases/{id}/milestones/{milestoneId}")
    @Operation(summary = "Editar marco (título e data em que foi alcançado; null = pendente)")
    public ResponseEntity<RecoveryMilestoneResponse> updateMilestone(
            @AuthenticationPrincipal User user,
            @PathVariable UUID id,
            @PathVariable UUID milestoneId,
            @Valid @RequestBody RecoveryMilestoneRequest request) {
        return ResponseEntity.ok(progressService.updateMilestone(id, milestoneId, request, user.getId()));
    }

    @DeleteMapping("/cases/{id}/milestones/{milestoneId}")
    @Operation(summary = "Excluir marco")
    public ResponseEntity<Void> deleteMilestone(
            @AuthenticationPrincipal User user,
            @PathVariable UUID id,
            @PathVariable UUID milestoneId) {
        progressService.deleteMilestone(id, milestoneId, user.getId());
        return ResponseEntity.noContent().build();
    }

    // ── Plano em casa ────────────────────────────────────────────────────────

    @PutMapping("/cases/{id}/home-plan")
    @Operation(summary = "Substituir o plano de exercícios em casa (lista completa, na ordem)")
    public ResponseEntity<List<HomeExerciseResponse>> replaceHomePlan(
            @AuthenticationPrincipal User user,
            @PathVariable UUID id,
            @Valid @RequestBody HomePlanRequest request) {
        return ResponseEntity.ok(progressService.replaceHomePlan(id, request, user.getId()));
    }

    @PostMapping("/cases/{id}/home-exercises/{exerciseId}/logs")
    @Operation(summary = "Marcar exercício do plano em casa como feito no dia")
    public ResponseEntity<HomeExerciseResponse> logHomeExercise(
            @AuthenticationPrincipal User user,
            @PathVariable UUID id,
            @PathVariable UUID exerciseId,
            @Valid @RequestBody HomeExerciseLogRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(progressService.logHomeExercise(id, exerciseId, request, user.getId()));
    }

    @DeleteMapping("/cases/{id}/home-exercises/{exerciseId}/logs")
    @Operation(summary = "Desfazer a última execução registrada no dia")
    public ResponseEntity<HomeExerciseResponse> undoHomeExerciseLog(
            @AuthenticationPrincipal User user,
            @PathVariable UUID id,
            @PathVariable UUID exerciseId,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
        return ResponseEntity.ok(progressService.undoHomeExerciseLog(id, exerciseId, date, user.getId()));
    }

    @GetMapping("/exercise-names")
    @Operation(summary = "Nomes de exercícios de fisio já usados (autocomplete)")
    public ResponseEntity<List<String>> exerciseNames(@AuthenticationPrincipal User user) {
        return ResponseEntity.ok(recoveryService.findExerciseNames(user.getId()));
    }
}
