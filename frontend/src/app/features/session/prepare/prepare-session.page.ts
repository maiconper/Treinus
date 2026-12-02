import { Component, OnDestroy, OnInit } from '@angular/core';
import { Location } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { SessionService } from '../../../core/services/session.service';
import { WorkoutService } from '../../../core/services/workout.service';
import { ToastController } from '@ionic/angular';
import { Workout, WorkoutExercise } from '../../../core/models';
import { estimateWorkoutMinutes } from '../../../core/utils/workout-duration';

const COUNTDOWN_SECONDS = 5;

@Component({
  selector: 'app-prepare-session',
  templateUrl: './prepare-session.page.html',
  styleUrls: ['./prepare-session.page.scss'],
  standalone: false,
})
export class PrepareSessionPage implements OnInit, OnDestroy {
  workout: Workout | null = null;
  loading = true;
  error = false;
  starting = false;
  adopting = false;
  countdownStarted = false;
  secondsLeft = COUNTDOWN_SECONDS;

  private workoutId!: string;
  private programDayId?: string;
  private timer?: ReturnType<typeof setInterval>;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private location: Location,
    private sessionService: SessionService,
    private workoutService: WorkoutService,
    private toastCtrl: ToastController,
  ) {}

  ngOnInit() {
    this.workoutId = this.route.snapshot.paramMap.get('workoutId')!;
    this.programDayId = this.route.snapshot.queryParamMap.get('programDayId') ?? undefined;

    this.workoutService.get(this.workoutId).subscribe({
      next: (w) => {
        this.workout = w;
        this.loading = false;
      },
      error: () => {
        this.loading = false;
        this.error = true;
      },
    });
  }

  ngOnDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  startWorkout() {
    this.countdownStarted = true;
    this.startCountdown();
  }

  cancel() {
    this.location.back();
  }

  estimatedMinutes(w: Workout): number {
    return estimateWorkoutMinutes(w.exercises);
  }

  editWorkout() {
    if (!this.workout || this.workout.preset) return;
    this.router.navigate(['/tabs/workouts/builder', this.workout.id]);
  }

  /** Copia o preset para os treinos do usuário (RF05 / T2). */
  adoptPreset() {
    if (!this.workout?.preset || this.adopting) return;
    this.adopting = true;
    this.workoutService.adopt(this.workout.id).subscribe({
      next: async (copy) => {
        this.adopting = false;
        this.workout = copy;
        this.workoutId = copy.id;
        this.router.navigate(['/session/prepare', copy.id], { replaceUrl: true });
        const t = await this.toastCtrl.create({
          message: `"${copy.name}" foi adicionado aos seus treinos.`,
          duration: 2500,
          position: 'top',
          color: 'success',
        });
        await t.present();
      },
      error: async () => {
        this.adopting = false;
        const t = await this.toastCtrl.create({
          message: 'Não foi possível adicionar o treino. Tente novamente.',
          duration: 3000,
          position: 'top',
          color: 'danger',
        });
        await t.present();
      },
    });
  }

  formatReps(ex: WorkoutExercise): string {
    const { plannedSets: sets, plannedRepsMin: min, plannedRepsMax: max } = ex;
    if (min && max && min !== max) return `${sets}×${min}–${max}`;
    if (min) return `${sets}×${min}`;
    return `${sets} séries`;
  }

  private startCountdown() {
    this.timer = setInterval(() => {
      this.secondsLeft--;
      if (this.secondsLeft <= 0) {
        this.beginSession();
      }
    }, 1000);
  }

  private beginSession() {
    if (this.starting) return;
    this.starting = true;
    if (this.timer) clearInterval(this.timer);
    this.sessionService
      .start({ workoutId: this.workoutId, programDayId: this.programDayId })
      .subscribe({
        next: (session) => this.router.navigate(['/session', session.id], { replaceUrl: true }),
        error: async () => {
          this.starting = false;
          this.countdownStarted = false;
          this.secondsLeft = COUNTDOWN_SECONDS;
          const t = await this.toastCtrl.create({
            message: 'Não foi possível iniciar o treino. Tente novamente.',
            duration: 3000,
            position: 'top',
            color: 'danger',
          });
          await t.present();
        },
      });
  }
}
