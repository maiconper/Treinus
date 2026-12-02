package com.treinus.workouts;

import com.treinus.achievements.AchievementService;
import com.treinus.exercises.ExerciseRepository;
import com.treinus.shared.exception.ResourceNotFoundException;
import com.treinus.users.User;
import com.treinus.users.UserRepository;
import com.treinus.users.UserRole;
import com.treinus.workouts.dto.AddExerciseToWorkoutRequest;
import com.treinus.workouts.dto.CreateWorkoutRequest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.access.AccessDeniedException;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

/** Presets (treinos do usuário SYSTEM) são somente leitura para os demais usuários. */
@ExtendWith(MockitoExtension.class)
class WorkoutServicePresetProtectionTest {

    @Mock WorkoutRepository workoutRepository;
    @Mock WorkoutExerciseRepository workoutExerciseRepository;
    @Mock ExerciseRepository exerciseRepository;
    @Mock UserRepository userRepository;
    @Mock AchievementService achievementService;

    @InjectMocks WorkoutService service;

    private final UUID userId = UUID.randomUUID();
    private final UUID presetId = UUID.randomUUID();
    private Workout preset;

    @BeforeEach
    void setUp() {
        User system = new User();
        system.setRole(UserRole.SYSTEM);
        preset = new Workout();
        preset.setId(presetId);
        preset.setName("Push — Peito, Ombros e Tríceps");
        preset.setUser(system);

        lenient().when(workoutRepository.findByIdAndUserId(presetId, userId)).thenReturn(Optional.empty());
        lenient().when(workoutRepository.findByIdAndUserRole(presetId, UserRole.SYSTEM)).thenReturn(Optional.of(preset));
    }

    @Test
    void presetCanBeRead() {
        assertThat(service.findById(presetId, userId).name()).isEqualTo(preset.getName());
    }

    @Test
    void presetCannotBeUpdated() {
        assertThatThrownBy(() -> service.update(presetId, new CreateWorkoutRequest("Hack", null), userId))
                .isInstanceOf(AccessDeniedException.class);
        verify(workoutRepository, never()).save(any());
    }

    @Test
    void presetCannotBeDeleted() {
        assertThatThrownBy(() -> service.delete(presetId, userId))
                .isInstanceOf(AccessDeniedException.class);
        verify(workoutRepository, never()).delete(any());
    }

    @Test
    void presetExercisesCannotBeChanged() {
        UUID weId = UUID.randomUUID();
        assertThatThrownBy(() -> service.addExercise(presetId,
                new AddExerciseToWorkoutRequest(UUID.randomUUID(), 3, 10, 10, null, 60, null), userId))
                .isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> service.removeExercise(presetId, weId, userId))
                .isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> service.reorderExercises(presetId, List.of(weId), userId))
                .isInstanceOf(AccessDeniedException.class);
        verify(workoutRepository, never()).save(any());
    }

    @Test
    void otherUsersWorkoutIsNotFound() {
        UUID foreignId = UUID.randomUUID();
        when(workoutRepository.findByIdAndUserId(foreignId, userId)).thenReturn(Optional.empty());
        when(workoutRepository.findByIdAndUserRole(foreignId, UserRole.SYSTEM)).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.delete(foreignId, userId))
                .isInstanceOf(ResourceNotFoundException.class);
    }

    @Test
    void adoptCreatesOwnedCopy() {
        User user = new User();
        user.setId(userId);
        when(userRepository.findById(userId)).thenReturn(Optional.of(user));
        when(workoutRepository.save(any(Workout.class))).thenAnswer(inv -> inv.getArgument(0));

        var copy = service.adopt(presetId, userId);

        assertThat(copy.name()).isEqualTo(preset.getName());
        assertThat(copy.preset()).isFalse();
    }
}
