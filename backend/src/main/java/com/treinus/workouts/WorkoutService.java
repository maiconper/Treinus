package com.treinus.workouts;

import com.treinus.achievements.AchievementService;
import com.treinus.exercises.Exercise;
import com.treinus.exercises.ExerciseRepository;
import com.treinus.shared.exception.BusinessException;
import com.treinus.shared.exception.ResourceNotFoundException;
import com.treinus.users.User;
import com.treinus.users.UserRepository;
import com.treinus.users.UserRole;
import com.treinus.workouts.dto.*;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.UUID;

@Service
@Transactional(readOnly = true)
public class WorkoutService {

    private final WorkoutRepository workoutRepository;
    private final WorkoutExerciseRepository workoutExerciseRepository;
    private final ExerciseRepository exerciseRepository;
    private final UserRepository userRepository;
    private final AchievementService achievementService;

    public WorkoutService(WorkoutRepository workoutRepository,
                          WorkoutExerciseRepository workoutExerciseRepository,
                          ExerciseRepository exerciseRepository,
                          UserRepository userRepository,
                          AchievementService achievementService) {
        this.workoutRepository = workoutRepository;
        this.workoutExerciseRepository = workoutExerciseRepository;
        this.exerciseRepository = exerciseRepository;
        this.userRepository = userRepository;
        this.achievementService = achievementService;
    }

    public List<WorkoutResponse> findAllByUser(UUID userId) {
        return workoutRepository.findByUserIdOrderByCreatedAtDesc(userId).stream()
                .map(WorkoutResponse::from)
                .toList();
    }

    public List<WorkoutResponse> findAllPresets() {
        return workoutRepository.findAllByUserRole(UserRole.SYSTEM).stream()
                .map(WorkoutResponse::from)
                .toList();
    }

    @Transactional
    public WorkoutResponse adopt(UUID presetId, UUID userId) {
        Workout preset = workoutRepository.findByIdAndUserRole(presetId, UserRole.SYSTEM)
                .orElseThrow(() -> ResourceNotFoundException.of("Preset workout", presetId));

        User user = userRepository.findById(userId)
                .orElseThrow(() -> ResourceNotFoundException.of("User", userId));

        Workout copy = new Workout();
        copy.setName(preset.getName());
        copy.setDescription(preset.getDescription());
        copy.setUser(user);
        Workout saved = workoutRepository.save(copy);

        for (WorkoutExercise we : preset.getExercises()) {
            WorkoutExercise copiedWe = new WorkoutExercise();
            copiedWe.setWorkout(saved);
            copiedWe.setExercise(we.getExercise());
            copiedWe.setOrderIndex(we.getOrderIndex());
            copiedWe.setPlannedSets(we.getPlannedSets());
            copiedWe.setPlannedRepsMin(we.getPlannedRepsMin());
            copiedWe.setPlannedRepsMax(we.getPlannedRepsMax());
            copiedWe.setPlannedWeightKg(we.getPlannedWeightKg());
            copiedWe.setRestSeconds(we.getRestSeconds());
            copiedWe.setNotes(we.getNotes());
            saved.getExercises().add(copiedWe);
        }

        return WorkoutResponse.from(workoutRepository.save(saved));
    }

    public WorkoutResponse findById(UUID id, UUID userId) {
        return WorkoutResponse.from(findReadableWorkout(id, userId));
    }

    @Transactional
    public WorkoutResponse create(CreateWorkoutRequest request, UUID userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> ResourceNotFoundException.of("User", userId));

        Workout workout = new Workout();
        workout.setName(request.name());
        workout.setDescription(request.description());
        workout.setUser(user);

        WorkoutResponse response = WorkoutResponse.from(workoutRepository.save(workout));
        achievementService.evaluate(userId);
        return response;
    }

    @Transactional
    public WorkoutResponse update(UUID id, CreateWorkoutRequest request, UUID userId) {
        Workout workout = findOwnedWorkout(id, userId);
        workout.setName(request.name());
        workout.setDescription(request.description());
        return WorkoutResponse.from(workoutRepository.save(workout));
    }

    @Transactional
    public void delete(UUID id, UUID userId) {
        Workout workout = findOwnedWorkout(id, userId);
        workoutRepository.delete(workout);
    }

    @Transactional
    public WorkoutResponse addExercise(UUID workoutId, AddExerciseToWorkoutRequest request, UUID userId) {
        Workout workout = findOwnedWorkout(workoutId, userId);
        Exercise exercise = exerciseRepository.findById(request.exerciseId())
                .orElseThrow(() -> ResourceNotFoundException.of("Exercise", request.exerciseId()));

        int nextOrder = workoutExerciseRepository.findMaxOrderIndex(workoutId) + 1;

        WorkoutExercise we = new WorkoutExercise();
        we.setWorkout(workout);
        we.setExercise(exercise);
        we.setOrderIndex(nextOrder);
        we.setPlannedSets(request.plannedSets());
        we.setPlannedRepsMin(request.plannedRepsMin());
        we.setPlannedRepsMax(request.plannedRepsMax());
        we.setPlannedWeightKg(request.plannedWeightKg());
        we.setRestSeconds(request.restSeconds() != null ? request.restSeconds() : 60);
        we.setNotes(request.notes());

        workout.getExercises().add(we);
        return WorkoutResponse.from(workoutRepository.save(workout));
    }

    @Transactional
    public WorkoutResponse updateExercise(UUID workoutId, UUID workoutExerciseId,
                                          UpdateWorkoutExerciseRequest request, UUID userId) {
        findOwnedWorkout(workoutId, userId);
        WorkoutExercise we = workoutExerciseRepository.findByIdAndWorkoutId(workoutExerciseId, workoutId)
                .orElseThrow(() -> ResourceNotFoundException.of("WorkoutExercise", workoutExerciseId));

        if (request.plannedSets() != null) we.setPlannedSets(request.plannedSets());
        if (request.plannedRepsMin() != null) we.setPlannedRepsMin(request.plannedRepsMin());
        if (request.plannedRepsMax() != null) we.setPlannedRepsMax(request.plannedRepsMax());
        if (request.plannedWeightKg() != null) we.setPlannedWeightKg(request.plannedWeightKg());
        if (request.restSeconds() != null) we.setRestSeconds(request.restSeconds());
        if (request.notes() != null) we.setNotes(request.notes());

        workoutExerciseRepository.save(we);
        return WorkoutResponse.from(workoutRepository.findById(workoutId)
                .orElseThrow(() -> ResourceNotFoundException.of("Workout", workoutId)));
    }

    @Transactional
    public WorkoutResponse removeExercise(UUID workoutId, UUID workoutExerciseId, UUID userId) {
        Workout workout = findOwnedWorkout(workoutId, userId);
        WorkoutExercise we = workoutExerciseRepository.findByIdAndWorkoutId(workoutExerciseId, workoutId)
                .orElseThrow(() -> ResourceNotFoundException.of("WorkoutExercise", workoutExerciseId));

        workout.getExercises().remove(we);
        reindexExercises(workout);
        return WorkoutResponse.from(workoutRepository.save(workout));
    }

    @Transactional
    public WorkoutResponse reorderExercises(UUID workoutId, List<UUID> orderedIds, UUID userId) {
        Workout workout = findOwnedWorkout(workoutId, userId);

        if (orderedIds.size() != workout.getExercises().size()) {
            throw new BusinessException("Ordered IDs count doesn't match workout exercises count");
        }

        for (int i = 0; i < orderedIds.size(); i++) {
            final int index = i;
            UUID weId = orderedIds.get(i);
            WorkoutExercise we = workout.getExercises().stream()
                    .filter(e -> e.getId().equals(weId))
                    .findFirst()
                    .orElseThrow(() -> ResourceNotFoundException.of("WorkoutExercise", weId));
            we.setOrderIndex(index);
        }

        return WorkoutResponse.from(workoutRepository.save(workout));
    }

    /** Leitura: treinos do próprio usuário ou presets do sistema. */
    private Workout findReadableWorkout(UUID id, UUID userId) {
        return workoutRepository.findByIdAndUserId(id, userId)
                .or(() -> workoutRepository.findByIdAndUserRole(id, UserRole.SYSTEM))
                .orElseThrow(() -> ResourceNotFoundException.of("Workout", id));
    }

    /**
     * Escrita: somente treinos do próprio usuário. Presets são somente leitura —
     * para alterá-los, o usuário deve adotá-los (POST /workouts/{id}/adopt).
     */
    private Workout findOwnedWorkout(UUID id, UUID userId) {
        return workoutRepository.findByIdAndUserId(id, userId)
                .orElseThrow(() -> {
                    if (workoutRepository.findByIdAndUserRole(id, UserRole.SYSTEM).isPresent()) {
                        return new AccessDeniedException("Preset workouts are read-only; adopt it first");
                    }
                    return ResourceNotFoundException.of("Workout", id);
                });
    }

    private void reindexExercises(Workout workout) {
        List<WorkoutExercise> exercises = workout.getExercises();
        for (int i = 0; i < exercises.size(); i++) {
            exercises.get(i).setOrderIndex(i);
        }
    }
}
