package com.treinus.sessions;

import com.treinus.achievements.AchievementService;
import com.treinus.exercises.Exercise;
import com.treinus.exercises.ExerciseRepository;
import com.treinus.programs.Program;
import com.treinus.programs.ProgramDay;
import com.treinus.programs.ProgramDayRepository;
import com.treinus.programs.ProgramRepository;
import com.treinus.programs.ProgramStatus;
import com.treinus.sessions.dto.*;
import com.treinus.shared.XpCalculator;
import com.treinus.shared.exception.BusinessException;
import com.treinus.shared.exception.ResourceNotFoundException;
import com.treinus.users.User;
import com.treinus.users.UserProfile;
import com.treinus.users.UserProfileRepository;
import com.treinus.users.UserRepository;
import com.treinus.users.UserRole;
import com.treinus.workouts.Workout;
import com.treinus.workouts.WorkoutExercise;
import com.treinus.workouts.WorkoutRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Service
@Transactional(readOnly = true)
public class SessionService {

    private static final ZoneId ZONE = ZoneId.systemDefault();

    private final TrainingSessionRepository sessionRepository;
    private final SessionExerciseRepository sessionExerciseRepository;
    private final UserRepository userRepository;
    private final UserProfileRepository userProfileRepository;
    private final WorkoutRepository workoutRepository;
    private final ProgramDayRepository programDayRepository;
    private final ProgramRepository programRepository;
    private final ExerciseRepository exerciseRepository;
    private final AchievementService achievementService;

    public SessionService(TrainingSessionRepository sessionRepository,
            SessionExerciseRepository sessionExerciseRepository,
            UserRepository userRepository,
            UserProfileRepository userProfileRepository,
            WorkoutRepository workoutRepository,
            ProgramDayRepository programDayRepository,
            ProgramRepository programRepository,
            ExerciseRepository exerciseRepository,
            AchievementService achievementService) {
        this.sessionRepository = sessionRepository;
        this.sessionExerciseRepository = sessionExerciseRepository;
        this.userRepository = userRepository;
        this.userProfileRepository = userProfileRepository;
        this.workoutRepository = workoutRepository;
        this.programDayRepository = programDayRepository;
        this.programRepository = programRepository;
        this.exerciseRepository = exerciseRepository;
        this.achievementService = achievementService;
    }

    public SessionResponse getCurrent(UUID userId) {
        return sessionRepository.findByUserIdAndStatus(userId, SessionStatus.IN_PROGRESS)
                .map(SessionResponse::from)
                .orElseThrow(() -> new ResourceNotFoundException("No active session"));
    }

    public SessionResponse getById(UUID id, UUID userId) {
        TrainingSession session = findSession(id, userId);
        return SessionResponse.from(session);
    }

    @Transactional
    public SessionResponse start(StartSessionRequest request, UUID userId) {
        if (sessionRepository.findByUserIdAndStatus(userId, SessionStatus.IN_PROGRESS).isPresent()) {
            throw new BusinessException("You already have an active training session");
        }

        User user = userRepository.findById(userId)
                .orElseThrow(() -> ResourceNotFoundException.of("User", userId));

        TrainingSession session = new TrainingSession();
        session.setUser(user);
        session.setNotes(request.notes());

        if (request.workoutId() != null) {
            Workout workout = workoutRepository.findByIdAndUserId(request.workoutId(), userId)
                    .or(() -> workoutRepository.findByIdAndUserRole(request.workoutId(), UserRole.SYSTEM))
                    .orElseThrow(() -> ResourceNotFoundException.of("Workout", request.workoutId()));
            session.setWorkout(workout);

            int index = 0;
            for (WorkoutExercise we : workout.getExercises()) {
                SessionExercise se = new SessionExercise();
                se.setSession(session);
                se.setExercise(we.getExercise());
                se.setWorkoutExercise(we);
                se.setOrderIndex(index++);
                se.setStatus(SessionExerciseStatus.PENDING);
                session.getExercises().add(se);
            }
        }

        if (request.programDayId() != null) {
            ProgramDay programDay = programDayRepository.findById(request.programDayId())
                    .orElseThrow(() -> ResourceNotFoundException.of("ProgramDay", request.programDayId()));
            session.setProgramDay(programDay);

            if (programDay.getWorkout() != null && request.workoutId() == null) {
                session.setWorkout(programDay.getWorkout());
                int index = 0;
                for (WorkoutExercise we : programDay.getWorkout().getExercises()) {
                    SessionExercise se = new SessionExercise();
                    se.setSession(session);
                    se.setExercise(we.getExercise());
                    se.setWorkoutExercise(we);
                    se.setOrderIndex(index++);
                    se.setStatus(SessionExerciseStatus.PENDING);
                    session.getExercises().add(se);
                }
            }
        }

        return SessionResponse.from(sessionRepository.save(session));
    }

    @Transactional
    public SessionResponse registerManual(ManualSessionRequest request, UUID userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> ResourceNotFoundException.of("User", userId));

        TrainingSession session = new TrainingSession();
        session.setUser(user);

        Instant startedAt = request.date().atTime(12, 0).toInstant(ZoneOffset.UTC);
        session.setStartedAt(startedAt);
        session.setFinishedAt(startedAt.plusSeconds(3600));
        session.setStatus(SessionStatus.COMPLETED);

        if (request.programDayId() != null) {
            ProgramDay programDay = programDayRepository.findById(request.programDayId())
                    .orElseThrow(() -> ResourceNotFoundException.of("ProgramDay", request.programDayId()));
            session.setProgramDay(programDay);
            if (programDay.getWorkout() != null && request.workoutId() == null) {
                session.setWorkout(programDay.getWorkout());
            }
        }

        if (request.workoutId() != null) {
            Workout workout = workoutRepository.findByIdAndUserId(request.workoutId(), userId)
                    .or(() -> workoutRepository.findByIdAndUserRole(request.workoutId(), UserRole.SYSTEM))
                    .orElseThrow(() -> ResourceNotFoundException.of("Workout", request.workoutId()));
            session.setWorkout(workout);
        }

        String resolvedName = (request.name() != null && !request.name().isBlank())
                ? request.name()
                : (session.getWorkout() != null ? session.getWorkout().getName() : "Treino");
        session.setName(resolvedName);

        BigDecimal totalVolume = BigDecimal.ZERO;

        if (request.exercises() != null && !request.exercises().isEmpty()) {
            int exIndex = 0;
            for (ManualExerciseEntry entry : request.exercises()) {
                Exercise exercise = exerciseRepository.findById(entry.exerciseId())
                        .orElseThrow(() -> ResourceNotFoundException.of("Exercise", entry.exerciseId()));

                SessionExercise se = new SessionExercise();
                se.setSession(session);
                se.setExercise(exercise);
                se.setOrderIndex(exIndex++);
                se.setStatus(SessionExerciseStatus.COMPLETED);
                session.getExercises().add(se);

                if (!entry.sets().isEmpty()) {
                    int setNumber = 1;
                    for (ManualSetEntry setEntry : entry.sets()) {
                        SessionSet set = new SessionSet();
                        set.setSessionExercise(se);
                        set.setSetNumber(setNumber++);
                        set.setReps(setEntry.reps());
                        set.setWeightKg(setEntry.weightKg());
                        markPersonalRecordIfBeaten(set, exercise.getId(), session, userId);
                        se.getSets().add(set);

                        totalVolume = totalVolume.add(
                                setEntry.weightKg().multiply(BigDecimal.valueOf(setEntry.reps())));
                    }
                }
            }
        }

        int manualPRs = (int) session.getExercises().stream()
                .flatMap(se -> se.getSets().stream())
                .filter(SessionSet::isPersonalRecord)
                .count();
        int currentStreakManual = userProfileRepository.findByUserId(userId)
                .map(UserProfile::getStreak)
                .orElse(0);
        int manualXp = calculateXp(manualPRs, currentStreakManual);

        session.setTotalVolumeKg(totalVolume);
        session.setXpEarned(manualXp);

        TrainingSession saved = sessionRepository.save(session);

        updateUserProgress(userId, manualXp);
        achievementService.evaluate(userId);

        return SessionResponse.from(saved);
    }

    @Transactional
    public SessionResponse recordSet(UUID sessionId, UUID sessionExerciseId,
            RecordSetRequest request, UUID userId) {
        findActiveSession(sessionId, userId);
        SessionExercise se = sessionExerciseRepository.findByIdAndSessionId(sessionExerciseId, sessionId)
                .orElseThrow(() -> ResourceNotFoundException.of("SessionExercise", sessionExerciseId));

        if (se.getStatus() == SessionExerciseStatus.SKIPPED) {
            throw new BusinessException("Cannot record set for a skipped exercise");
        }

        int nextSetNumber = se.getSets().size() + 1;

        SessionSet set = new SessionSet();
        set.setSessionExercise(se);
        set.setSetNumber(nextSetNumber);
        set.setReps(request.reps());
        set.setWeightKg(request.weightKg());
        markPersonalRecordIfBeaten(set, se.getExercise().getId(), se.getSession(), userId);

        se.getSets().add(set);
        se.setStatus(SessionExerciseStatus.IN_PROGRESS);
        sessionExerciseRepository.save(se);

        return SessionResponse.from(sessionRepository.findById(sessionId)
                .orElseThrow(() -> ResourceNotFoundException.of("TrainingSession", sessionId)));
    }

    @Transactional
    public SessionResponse completeExercise(UUID sessionId, UUID sessionExerciseId, UUID userId) {
        findActiveSession(sessionId, userId);
        SessionExercise se = sessionExerciseRepository.findByIdAndSessionId(sessionExerciseId, sessionId)
                .orElseThrow(() -> ResourceNotFoundException.of("SessionExercise", sessionExerciseId));

        if (se.getStatus() == SessionExerciseStatus.SKIPPED) {
            throw new BusinessException("Cannot complete a skipped exercise");
        }
        if (se.getStatus() == SessionExerciseStatus.COMPLETED) {
            throw new BusinessException("Exercise is already completed");
        }

        se.setStatus(SessionExerciseStatus.COMPLETED);
        sessionExerciseRepository.save(se);

        return SessionResponse.from(sessionRepository.findById(sessionId)
                .orElseThrow(() -> ResourceNotFoundException.of("TrainingSession", sessionId)));
    }

    @Transactional
    public SessionResponse skipExercise(UUID sessionId, UUID sessionExerciseId,
            SkipExerciseRequest request, UUID userId) {
        findActiveSession(sessionId, userId);
        SessionExercise se = sessionExerciseRepository.findByIdAndSessionId(sessionExerciseId, sessionId)
                .orElseThrow(() -> ResourceNotFoundException.of("SessionExercise", sessionExerciseId));

        if (se.getStatus() == SessionExerciseStatus.COMPLETED) {
            throw new BusinessException("Cannot skip an already completed exercise");
        }

        se.setStatus(SessionExerciseStatus.SKIPPED);
        se.setSkipReason(request.reason());
        sessionExerciseRepository.save(se);

        return SessionResponse.from(sessionRepository.findById(sessionId)
                .orElseThrow(() -> ResourceNotFoundException.of("TrainingSession", sessionId)));
    }

    /**
     * Registra (ou limpa, com {@code null}) a percepção de esforço do exercício (1–5).
     * Só em sessão ativa e só para exercício que já tem séries — pulado ou sem séries não tem o que avaliar.
     */
    @Transactional
    public SessionResponse setPerceivedEffort(UUID sessionId, UUID sessionExerciseId,
            PerceivedEffortRequest request, UUID userId) {
        TrainingSession session = findActiveSession(sessionId, userId);
        SessionExercise se = sessionExerciseRepository.findByIdAndSessionId(sessionExerciseId, sessionId)
                .orElseThrow(() -> ResourceNotFoundException.of("SessionExercise", sessionExerciseId));

        if (se.getStatus() == SessionExerciseStatus.SKIPPED) {
            throw new BusinessException("Cannot rate effort of a skipped exercise");
        }
        if (se.getSets().isEmpty()) {
            throw new BusinessException("Cannot rate effort of an exercise without sets");
        }

        se.setPerceivedEffort(request.effort());
        sessionExerciseRepository.save(se);

        return SessionResponse.from(session);
    }

    /**
     * "Deixar pra depois": move o exercício pro fim da sessão (maior orderIndex + 1),
     * sem mudar o status — continua PENDING/IN_PROGRESS e as séries já feitas são mantidas.
     * Rejeita se não houver nenhum outro exercício pendente (não tem "depois" pra onde empurrar).
     */
    @Transactional
    public SessionResponse postponeExercise(UUID sessionId, UUID sessionExerciseId, UUID userId) {
        TrainingSession session = findActiveSession(sessionId, userId);
        List<SessionExercise> exercises = session.getExercises();
        SessionExercise se = exercises.stream()
                .filter(e -> e.getId().equals(sessionExerciseId))
                .findFirst()
                .orElseThrow(() -> ResourceNotFoundException.of("SessionExercise", sessionExerciseId));

        if (se.getStatus() == SessionExerciseStatus.SKIPPED
                || se.getStatus() == SessionExerciseStatus.COMPLETED) {
            throw new BusinessException("Only pending exercises can be postponed");
        }
        boolean hasOtherPending = exercises.stream()
                .anyMatch(e -> e != se && (e.getStatus() == SessionExerciseStatus.PENDING
                        || e.getStatus() == SessionExerciseStatus.IN_PROGRESS));
        if (!hasOtherPending) {
            throw new BusinessException("No other pending exercise to postpone to");
        }

        int maxIndex = exercises.stream().mapToInt(SessionExercise::getOrderIndex).max().orElse(0);
        se.setOrderIndex(maxIndex + 1);
        // @OrderBy só vale no carregamento: reordena a lista em memória pra resposta já vir na ordem nova.
        exercises.remove(se);
        exercises.add(se);
        sessionExerciseRepository.save(se);

        return SessionResponse.from(session);
    }

    @Transactional
    public SessionSummaryResponse finish(UUID sessionId, UUID userId) {
        TrainingSession session = findActiveSession(sessionId, userId);

        // Mark remaining PENDING/IN_PROGRESS exercises as completed
        session.getExercises().stream()
                .filter(se -> se.getStatus() == SessionExerciseStatus.IN_PROGRESS
                        || se.getStatus() == SessionExerciseStatus.PENDING)
                .forEach(se -> {
                    if (!se.getSets().isEmpty()) {
                        se.setStatus(SessionExerciseStatus.COMPLETED);
                    }
                });

        // Calculate totals
        int totalSets = 0;
        int totalReps = 0;
        BigDecimal totalVolume = BigDecimal.ZERO;
        int newPRs = 0;

        for (SessionExercise se : session.getExercises()) {
            for (SessionSet set : se.getSets()) {
                totalSets++;
                totalReps += set.getReps();
                totalVolume = totalVolume.add(
                        set.getWeightKg().multiply(BigDecimal.valueOf(set.getReps())));
                if (set.isPersonalRecord())
                    newPRs++;
            }
        }

        UserProfile profileBefore = userProfileRepository.findByUserId(userId).orElse(null);
        int currentStreak = profileBefore != null && profileBefore.getStreak() != null ? profileBefore.getStreak() : 0;
        int xpBefore = profileBefore != null && profileBefore.getXp() != null ? profileBefore.getXp() : 0;
        int levelBefore = XpCalculator.levelFromXp(xpBefore);
        int xp = calculateXp(newPRs, currentStreak);

        session.setStatus(SessionStatus.COMPLETED);
        session.setFinishedAt(Instant.now());
        session.setTotalVolumeKg(totalVolume);
        session.setXpEarned(xp);

        sessionRepository.save(session);

        updateUserProgress(userId, xp);
        achievementService.evaluate(userId);

        int levelAfter = XpCalculator.levelFromXp(xpBefore + xp);
        boolean leveledUp = levelAfter > levelBefore;

        long durationSeconds = Duration.between(session.getStartedAt(), session.getFinishedAt()).getSeconds();

        List<SessionExerciseResponse> exercises = session.getExercises().stream()
                .map(SessionExerciseResponse::from)
                .toList();

        return new SessionSummaryResponse(
                session.getId(),
                session.getWorkout() != null ? session.getWorkout().getName() : "Free Session",
                durationSeconds,
                totalSets,
                totalReps,
                totalVolume,
                xp,
                newPRs,
                leveledUp,
                levelAfter,
                exercises);
    }

    @Transactional
    public void abandon(UUID sessionId, UUID userId) {
        TrainingSession session = findActiveSession(sessionId, userId);
        session.setStatus(SessionStatus.ABANDONED);
        session.setFinishedAt(Instant.now());
        sessionRepository.save(session);
    }

    private void updateUserProgress(UUID userId, int xpEarned) {
        userProfileRepository.findByUserId(userId).ifPresent(profile -> {
            // A sequência é derivada das datas das sessões concluídas (fonte da verdade), e não de
            // LocalDate.now(): um treino registrado com data retroativa (RF09) entra na sequência no
            // dia em que foi feito, inclusive preenchendo um "buraco" no meio dela.
            List<LocalDate> trainingDays = sessionRepository
                    .findByUserIdAndStatusOrderByFinishedAtAsc(userId, SessionStatus.COMPLETED).stream()
                    .map(ts -> LocalDate.ofInstant(
                            ts.getFinishedAt() != null ? ts.getFinishedAt() : ts.getStartedAt(), ZONE))
                    .distinct()
                    .sorted(Comparator.reverseOrder())
                    .toList();

            if (!trainingDays.isEmpty()) {
                profile.setStreak(computeStreak(userId, trainingDays));
                profile.setLastWorkoutDate(trainingDays.get(0));
            }
            profile.setXp(profile.getXp() + xpEarned);
            userProfileRepository.save(profile);
        });
    }

    /**
     * Tamanho da sequência que termina no dia de treino mais recente. Dois dias de treino são
     * consecutivos se forem dias seguidos ou se entre eles só houver dias de descanso do programa ativo.
     *
     * @param daysDesc dias distintos com treino, do mais recente para o mais antigo (não vazio)
     */
    private int computeStreak(UUID userId, List<LocalDate> daysDesc) {
        int streak = 1;
        for (int i = 1; i < daysDesc.size(); i++) {
            LocalDate later = daysDesc.get(i - 1);
            LocalDate earlier = daysDesc.get(i);
            boolean consecutive = earlier.equals(later.minusDays(1))
                    || onlyRestDaysBetween(userId, earlier, later);
            if (!consecutive) break;
            streak++;
        }
        return streak;
    }

    /**
     * Marca a série como recorde pessoal se a carga superar o histórico (sessões concluídas) e
     * também as séries já feitas do mesmo exercício nesta sessão. Só a série mais pesada de cada
     * exercício por sessão fica marcada: quando uma nova a supera, a anterior perde a marca.
     * Assim a contagem de recordes (e os +50 XP de cada) bate com a lista de recordes, que é por
     * exercício. Cargas de 0 kg (peso corporal) não contam como recorde.
     */
    private void markPersonalRecordIfBeaten(SessionSet set, UUID exerciseId,
                                            TrainingSession session, UUID userId) {
        BigDecimal weight = set.getWeightKg();
        if (weight == null || weight.signum() <= 0) {
            set.setPersonalRecord(false);
            return;
        }

        List<SessionSet> sameExerciseInSession = session.getExercises().stream()
                .filter(other -> other.getExercise().getId().equals(exerciseId))
                .flatMap(other -> other.getSets().stream())
                .filter(other -> other != set)
                .toList();

        boolean beatsHistory = sessionExerciseRepository.findPersonalRecord(exerciseId, userId)
                .map(best -> weight.compareTo(best) > 0)
                .orElse(true);
        boolean beatsSession = sameExerciseInSession.stream()
                .map(SessionSet::getWeightKg)
                .max(Comparator.naturalOrder())
                .map(best -> weight.compareTo(best) > 0)
                .orElse(true);
        boolean isPR = beatsHistory && beatsSession;

        set.setPersonalRecord(isPR);
        if (isPR) {
            sameExerciseInSession.forEach(other -> other.setPersonalRecord(false));
        }
    }

    /**
     * Checks whether every day strictly between {@code from} and {@code to} was a scheduled rest
     * day in the user's currently active program — so a gap of missed calendar days doesn't break
     * the streak if the user was simply following their planned rest days.
     */
    private boolean onlyRestDaysBetween(UUID userId, LocalDate from, LocalDate to) {
        Optional<Program> activeProgram = programRepository.findByUserIdAndStatus(userId, ProgramStatus.ACTIVE);
        if (activeProgram.isEmpty() || activeProgram.get().getStartedAt() == null) {
            return false;
        }
        LocalDate programStart = activeProgram.get().getStartedAt().atZone(ZoneId.systemDefault()).toLocalDate();

        for (LocalDate date = from.plusDays(1); date.isBefore(to); date = date.plusDays(1)) {
            if (date.isBefore(programStart)) {
                return false;
            }
            int weekNumber = (int) (ChronoUnit.DAYS.between(programStart, date) / 7) + 1;
            int dayOfWeek = date.getDayOfWeek().getValue(); // 1=Monday..7=Sunday, matches ProgramDay convention
            boolean isRestDay = programDayRepository.findActiveProgramDay(userId, weekNumber, dayOfWeek)
                    .map(ProgramDay::isRestDay)
                    .orElse(false);
            if (!isRestDay) {
                return false;
            }
        }
        return true;
    }

    private TrainingSession findActiveSession(UUID sessionId, UUID userId) {
        TrainingSession session = findSession(sessionId, userId);
        if (session.getStatus() != SessionStatus.IN_PROGRESS) {
            throw new BusinessException("Session is not in progress");
        }
        return session;
    }

    private int calculateXp(int newPRs, int currentStreak) {
        int streakBonus = currentStreak >= 14 ? 75
                        : currentStreak >= 7  ? 50
                        : currentStreak >= 3  ? 25
                        : 0;
        return 100 + (newPRs * 50) + streakBonus;
    }

    private TrainingSession findSession(UUID id, UUID userId) {
        return sessionRepository.findByIdAndUserId(id, userId)
                .orElseThrow(() -> ResourceNotFoundException.of("TrainingSession", id));
    }
}
