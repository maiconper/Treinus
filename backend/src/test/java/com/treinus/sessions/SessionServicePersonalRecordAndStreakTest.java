package com.treinus.sessions;

import com.treinus.achievements.AchievementService;
import com.treinus.exercises.Exercise;
import com.treinus.exercises.ExerciseRepository;
import com.treinus.programs.ProgramDayRepository;
import com.treinus.programs.ProgramRepository;
import com.treinus.sessions.dto.ManualExerciseEntry;
import com.treinus.sessions.dto.ManualSessionRequest;
import com.treinus.sessions.dto.ManualSetEntry;
import com.treinus.sessions.dto.RecordSetRequest;
import com.treinus.users.User;
import com.treinus.users.UserProfile;
import com.treinus.users.UserProfileRepository;
import com.treinus.users.UserRepository;
import com.treinus.workouts.WorkoutRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class SessionServicePersonalRecordAndStreakTest {

    @Mock TrainingSessionRepository sessionRepository;
    @Mock SessionExerciseRepository sessionExerciseRepository;
    @Mock UserRepository userRepository;
    @Mock UserProfileRepository userProfileRepository;
    @Mock WorkoutRepository workoutRepository;
    @Mock ProgramDayRepository programDayRepository;
    @Mock ProgramRepository programRepository;
    @Mock ExerciseRepository exerciseRepository;
    @Mock AchievementService achievementService;

    @InjectMocks SessionService service;

    private final UUID userId = UUID.randomUUID();
    private User user;
    private Exercise exercise;

    @BeforeEach
    void setUp() {
        user = new User();
        user.setId(userId);
        exercise = new Exercise();
        exercise.setId(UUID.randomUUID());
        exercise.setName("Supino reto com barra");
    }

    // ── Recordes ─────────────────────────────────────────────────────────────

    /** Bug relatado: no primeiro treino, 5 séries iguais viravam 5 recordes (+250 XP). */
    @Test
    void firstWorkout_fiveEqualSets_yieldsOnlyOneRecord() {
        TrainingSession session = activeSessionWith(exercise);
        SessionExercise se = session.getExercises().get(0);
        when(sessionExerciseRepository.findPersonalRecord(exercise.getId(), userId)).thenReturn(Optional.empty());

        for (int i = 0; i < 5; i++) {
            service.recordSet(session.getId(), se.getId(), new RecordSetRequest(10, new BigDecimal("40")), userId);
        }

        assertThat(se.getSets()).hasSize(5);
        assertThat(se.getSets().stream().filter(SessionSet::isPersonalRecord)).hasSize(1);
        assertThat(se.getSets().get(0).isPersonalRecord()).isTrue();
    }

    @Test
    void heavierSetInSameSession_movesTheRecordToIt() {
        TrainingSession session = activeSessionWith(exercise);
        SessionExercise se = session.getExercises().get(0);
        when(sessionExerciseRepository.findPersonalRecord(exercise.getId(), userId)).thenReturn(Optional.empty());

        service.recordSet(session.getId(), se.getId(), new RecordSetRequest(10, new BigDecimal("40")), userId);
        service.recordSet(session.getId(), se.getId(), new RecordSetRequest(8, new BigDecimal("45")), userId);
        service.recordSet(session.getId(), se.getId(), new RecordSetRequest(8, new BigDecimal("42.5")), userId);

        assertThat(se.getSets()).extracting(SessionSet::isPersonalRecord).containsExactly(false, true, false);
    }

    @Test
    void setThatDoesNotBeatHistory_isNotARecord() {
        TrainingSession session = activeSessionWith(exercise);
        SessionExercise se = session.getExercises().get(0);
        when(sessionExerciseRepository.findPersonalRecord(exercise.getId(), userId))
                .thenReturn(Optional.of(new BigDecimal("50")));

        service.recordSet(session.getId(), se.getId(), new RecordSetRequest(10, new BigDecimal("50")), userId);

        assertThat(se.getSets().get(0).isPersonalRecord()).isFalse();
    }

    @Test
    void bodyweightSet_isNeverARecord() {
        TrainingSession session = activeSessionWith(exercise);
        SessionExercise se = session.getExercises().get(0);

        service.recordSet(session.getId(), se.getId(), new RecordSetRequest(12, BigDecimal.ZERO), userId);

        assertThat(se.getSets().get(0).isPersonalRecord()).isFalse();
    }

    // ── Sequência (streak) ───────────────────────────────────────────────────

    /** Bug relatado: treino registrado com data de ontem não contava para a sequência. */
    @Test
    void manualWorkoutDatedYesterday_extendsTheStreak() {
        UserProfile profile = profile(1, LocalDate.now());
        TrainingSession today = completedSessionOn(LocalDate.now());
        stubManualSession(profile);

        List<TrainingSession> completed = new ArrayList<>(List.of(today));
        when(sessionRepository.save(any(TrainingSession.class))).thenAnswer(inv -> {
            TrainingSession saved = inv.getArgument(0);
            completed.add(saved);
            return saved;
        });
        when(sessionRepository.findByUserIdAndStatusOrderByFinishedAtAsc(userId, SessionStatus.COMPLETED))
                .thenAnswer(inv -> completed);

        var response = service.registerManual(manualRequest(LocalDate.now().minusDays(1)), userId);

        assertThat(profile.getStreak()).isEqualTo(2);
        assertThat(profile.getLastWorkoutDate()).isEqualTo(LocalDate.now());
        // 3 séries de 40 kg no primeiro registro do exercício → 1 recorde: 100 + 50
        assertThat(response.xpEarned()).isEqualTo(150);
    }

    @Test
    void manualWorkoutFillingAGap_joinsBothSidesOfTheStreak() {
        LocalDate today = LocalDate.now();
        UserProfile profile = profile(1, today);
        List<TrainingSession> completed = new ArrayList<>(List.of(
                completedSessionOn(today.minusDays(3)),
                completedSessionOn(today.minusDays(2)),
                completedSessionOn(today)));
        stubManualSession(profile);
        when(sessionRepository.save(any(TrainingSession.class))).thenAnswer(inv -> {
            TrainingSession saved = inv.getArgument(0);
            completed.add(saved);
            return saved;
        });
        when(sessionRepository.findByUserIdAndStatusOrderByFinishedAtAsc(userId, SessionStatus.COMPLETED))
                .thenAnswer(inv -> completed);

        service.registerManual(manualRequest(today.minusDays(1)), userId);

        assertThat(profile.getStreak()).isEqualTo(4);
    }

    // ── helpers ──────────────────────────────────────────────────────────────

    private TrainingSession activeSessionWith(Exercise ex) {
        TrainingSession session = new TrainingSession();
        session.setId(UUID.randomUUID());
        session.setUser(user);
        session.setStatus(SessionStatus.IN_PROGRESS);
        session.setStartedAt(Instant.now());

        SessionExercise se = new SessionExercise();
        se.setId(UUID.randomUUID());
        se.setSession(session);
        se.setExercise(ex);
        se.setOrderIndex(0);
        session.getExercises().add(se);

        lenient().when(sessionRepository.findByIdAndUserId(session.getId(), userId)).thenReturn(Optional.of(session));
        lenient().when(sessionRepository.findById(session.getId())).thenReturn(Optional.of(session));
        lenient().when(sessionExerciseRepository.findByIdAndSessionId(se.getId(), session.getId()))
                .thenReturn(Optional.of(se));
        return session;
    }

    private TrainingSession completedSessionOn(LocalDate date) {
        TrainingSession s = new TrainingSession();
        s.setUser(user);
        s.setStatus(SessionStatus.COMPLETED);
        Instant at = date.atTime(18, 0).atZone(ZoneId.systemDefault()).toInstant();
        s.setStartedAt(at.minusSeconds(3600));
        s.setFinishedAt(at);
        return s;
    }

    private UserProfile profile(int streak, LocalDate lastWorkout) {
        UserProfile p = new UserProfile();
        p.setUser(user);
        p.setXp(0);
        p.setStreak(streak);
        p.setLastWorkoutDate(lastWorkout);
        return p;
    }

    private void stubManualSession(UserProfile profile) {
        when(userRepository.findById(userId)).thenReturn(Optional.of(user));
        when(exerciseRepository.findById(exercise.getId())).thenReturn(Optional.of(exercise));
        when(userProfileRepository.findByUserId(userId)).thenReturn(Optional.of(profile));
        lenient().when(sessionExerciseRepository.findPersonalRecord(eq(exercise.getId()), eq(userId)))
                .thenReturn(Optional.empty());
    }

    private ManualSessionRequest manualRequest(LocalDate date) {
        var sets = List.of(
                new ManualSetEntry(10, new BigDecimal("40")),
                new ManualSetEntry(10, new BigDecimal("40")),
                new ManualSetEntry(10, new BigDecimal("40")));
        return new ManualSessionRequest(null, null, "Treino de ontem", date,
                List.of(new ManualExerciseEntry(exercise.getId(), sets)));
    }
}
