package com.treinus.recovery;

import com.treinus.recovery.dto.*;
import com.treinus.shared.exception.BusinessException;
import com.treinus.shared.exception.ResourceNotFoundException;
import com.treinus.users.User;
import com.treinus.users.UserRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.EnumSet;
import java.util.List;
import java.util.UUID;

/**
 * Recuperação funcional (lesão/cirurgia). Deliberadamente isolado da gamificação:
 * sessões de fisio não geram XP, não mexem no streak nem em conquistas/PRs.
 */
@Service
@Transactional(readOnly = true)
public class RecoveryService {

    private final RecoveryCaseRepository caseRepository;
    private final PhysioSessionRepository sessionRepository;
    private final UserRepository userRepository;

    public RecoveryService(RecoveryCaseRepository caseRepository,
                           PhysioSessionRepository sessionRepository,
                           UserRepository userRepository) {
        this.caseRepository = caseRepository;
        this.sessionRepository = sessionRepository;
        this.userRepository = userRepository;
    }

    // ── Casos ────────────────────────────────────────────────────────────────

    public List<RecoveryCaseResponse> findAll(UUID userId, RecoveryCaseStatus status) {
        List<RecoveryCase> cases = status == null
                ? caseRepository.findByUserIdOrderByCreatedAtDesc(userId)
                : caseRepository.findByUserIdAndStatusOrderByCreatedAtDesc(userId, status);
        return cases.stream().map(c -> RecoveryCaseResponse.from(c, false)).toList();
    }

    public RecoveryCaseResponse findById(UUID id, UUID userId) {
        return RecoveryCaseResponse.from(findCase(id, userId), true);
    }

    @Transactional
    public RecoveryCaseResponse create(RecoveryCaseRequest request, UUID userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> ResourceNotFoundException.of("User", userId));

        RecoveryCase recoveryCase = new RecoveryCase();
        recoveryCase.setUser(user);
        applyCase(recoveryCase, request);
        caseRepository.save(recoveryCase);
        return RecoveryCaseResponse.from(recoveryCase, true);
    }

    @Transactional
    public RecoveryCaseResponse update(UUID id, RecoveryCaseRequest request, UUID userId) {
        RecoveryCase recoveryCase = findCase(id, userId);
        applyCase(recoveryCase, request);
        return RecoveryCaseResponse.from(caseRepository.save(recoveryCase), true);
    }

    @Transactional
    public RecoveryCaseResponse complete(UUID id, UUID userId) {
        RecoveryCase recoveryCase = findCase(id, userId);
        if (recoveryCase.getStatus() != RecoveryCaseStatus.ACTIVE) {
            throw new BusinessException("Recovery case is not active");
        }
        recoveryCase.setStatus(RecoveryCaseStatus.COMPLETED);
        recoveryCase.setEndedAt(Instant.now());
        return RecoveryCaseResponse.from(caseRepository.save(recoveryCase), true);
    }

    @Transactional
    public RecoveryCaseResponse reopen(UUID id, UUID userId) {
        RecoveryCase recoveryCase = findCase(id, userId);
        if (recoveryCase.getStatus() != RecoveryCaseStatus.COMPLETED) {
            throw new BusinessException("Recovery case is not completed");
        }
        recoveryCase.setStatus(RecoveryCaseStatus.ACTIVE);
        recoveryCase.setEndedAt(null);
        return RecoveryCaseResponse.from(caseRepository.save(recoveryCase), true);
    }

    @Transactional
    public void delete(UUID id, UUID userId) {
        caseRepository.delete(findCase(id, userId));
    }

    // ── Sessões de fisioterapia ──────────────────────────────────────────────

    public PhysioSessionResponse findSession(UUID caseId, UUID sessionId, UUID userId) {
        findCase(caseId, userId);
        return PhysioSessionResponse.from(findSessionOfCase(caseId, sessionId));
    }

    @Transactional
    public PhysioSessionResponse addSession(UUID caseId, PhysioSessionRequest request, UUID userId) {
        RecoveryCase recoveryCase = findCase(caseId, userId);
        if (recoveryCase.getStatus() != RecoveryCaseStatus.ACTIVE) {
            throw new BusinessException("Cannot register a session on a completed recovery case");
        }

        PhysioSession session = new PhysioSession();
        session.setRecoveryCase(recoveryCase);
        applySession(session, request);
        recoveryCase.getSessions().add(session);
        sessionRepository.save(session);
        return PhysioSessionResponse.from(session);
    }

    @Transactional
    public PhysioSessionResponse updateSession(UUID caseId, UUID sessionId,
                                               PhysioSessionRequest request, UUID userId) {
        findCase(caseId, userId);
        PhysioSession session = findSessionOfCase(caseId, sessionId);
        applySession(session, request);
        return PhysioSessionResponse.from(sessionRepository.save(session));
    }

    @Transactional
    public void deleteSession(UUID caseId, UUID sessionId, UUID userId) {
        RecoveryCase recoveryCase = findCase(caseId, userId);
        PhysioSession session = findSessionOfCase(caseId, sessionId);
        recoveryCase.getSessions().remove(session);
    }

    /** Nomes de exercícios já usados pelo usuário — alimenta o autocomplete do formulário. */
    public List<String> findExerciseNames(UUID userId) {
        return sessionRepository.findDistinctExerciseNamesByUserId(userId);
    }

    // ── Helpers ──────────────────────────────────────────────────────────────

    private RecoveryCase findCase(UUID id, UUID userId) {
        return caseRepository.findByIdAndUserId(id, userId)
                .orElseThrow(() -> ResourceNotFoundException.of("RecoveryCase", id));
    }

    private PhysioSession findSessionOfCase(UUID caseId, UUID sessionId) {
        return sessionRepository.findByIdAndRecoveryCaseId(sessionId, caseId)
                .orElseThrow(() -> ResourceNotFoundException.of("PhysioSession", sessionId));
    }

    private void applyCase(RecoveryCase recoveryCase, RecoveryCaseRequest request) {
        recoveryCase.setTitle(request.title().trim());
        recoveryCase.setType(request.type());
        recoveryCase.setBodyRegion(blankToNull(request.bodyRegion()));
        recoveryCase.setEventDate(request.eventDate());
        recoveryCase.setNotes(blankToNull(request.notes()));
    }

    private void applySession(PhysioSession session, PhysioSessionRequest request) {
        List<PhysioExerciseEntry> exercises = request.exercises() == null ? List.of() : request.exercises();
        boolean hasModalities = request.modalities() != null && !request.modalities().isEmpty();
        if (exercises.isEmpty() && !hasModalities) {
            throw new BusinessException("A physio session needs at least one exercise or modality");
        }

        session.setPerformedOn(request.performedOn());
        session.setDurationMinutes(request.durationMinutes());
        session.setLocation(request.location());
        session.setPainBefore(request.painBefore());
        session.setPainAfter(request.painAfter());
        session.setNotes(blankToNull(request.notes()));

        // Coleções mutadas in-place (não substituídas) para o orphanRemoval do Hibernate funcionar
        session.getModalities().clear();
        if (hasModalities) session.getModalities().addAll(EnumSet.copyOf(request.modalities()));

        session.getExercises().clear();
        for (int i = 0; i < exercises.size(); i++) {
            PhysioExerciseEntry entry = exercises.get(i);
            PhysioExercise exercise = new PhysioExercise();
            exercise.setSession(session);
            exercise.setOrderIndex(i);
            exercise.setName(entry.name().trim());
            exercise.setSets(entry.sets());
            exercise.setReps(entry.reps());
            exercise.setHoldSeconds(entry.holdSeconds());
            exercise.setLoad(blankToNull(entry.load()));
            exercise.setNotes(blankToNull(entry.notes()));
            session.getExercises().add(exercise);
        }
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
}
