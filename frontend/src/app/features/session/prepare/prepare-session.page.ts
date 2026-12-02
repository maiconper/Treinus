import { Component, OnDestroy, OnInit } from '@angular/core';
import { Location } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { SessionService } from '../../../core/services/session.service';
import { WorkoutService } from '../../../core/services/workout.service';
import { HttpErrorResponse } from '@angular/common/http';
import { AlertController, ToastController } from '@ionic/angular';
import { Session, Workout, WorkoutExercise } from '../../../core/models';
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
  /** Checando/descartando sessão ativa antes da contagem. */
  checking = false;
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
    private alertCtrl: AlertController,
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

  /**
   * Antes da contagem, confere se já existe sessão em andamento — o backend
   * rejeita `start` nesse caso (422), então avisamos já aqui em vez de falhar
   * depois de 5s de contagem.
   */
  startWorkout() {
    if (this.checking) return;
    this.checking = true;
    this.sessionService.getCurrent().subscribe({
      next: (active) => {
        this.checking = false;
        this.promptActiveSession(active);
      },
      // 404 = nenhuma sessão ativa. Outros erros: segue mesmo assim; se houver
      // conflito, o fallback em beginSession() trata o 422.
      error: () => {
        this.checking = false;
        this.beginCountdown();
      },
    });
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

  private async promptActiveSession(active: Session) {
    const started = new Date(active.startedAt);
    const sameDay = started.toDateString() === new Date().toDateString();
    const when = sameDay
      ? `desde ${started.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`
      : `desde ${started.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}`;
    const setCount = active.exercises.reduce((n, e) => n + e.sets.length, 0);
    const setsInfo = setCount > 0
      ? ` (${setCount} série${setCount !== 1 ? 's' : ''} registrada${setCount !== 1 ? 's' : ''})`
      : '';

    const alert = await this.alertCtrl.create({
      header: 'Treino em andamento',
      message:
        `Você já tem "${active.workoutName ?? 'Treino'}" em andamento ${when}${setsInfo}. ` +
        'Retome esse treino ou descarte-o para começar este. Um treino descartado não entra no histórico.',
      buttons: [
        {
          text: 'Retomar treino',
          handler: () => {
            this.router.navigate(['/session', active.id], { replaceUrl: true });
          },
        },
        {
          text: 'Descartar e começar este',
          role: 'destructive',
          handler: () => {
            this.discardAndStart(active.id);
          },
        },
        { text: 'Cancelar', role: 'cancel' },
      ],
    });
    await alert.present();
  }

  private discardAndStart(activeId: string) {
    this.checking = true;
    this.sessionService.abandonSession(activeId).subscribe({
      next: () => {
        this.checking = false;
        this.beginCountdown();
      },
      error: async () => {
        this.checking = false;
        const t = await this.toastCtrl.create({
          message: 'Não foi possível descartar o treino em andamento. Tente novamente.',
          duration: 3000,
          position: 'top',
          color: 'danger',
        });
        await t.present();
      },
    });
  }

  private beginCountdown() {
    this.secondsLeft = COUNTDOWN_SECONDS;
    this.countdownStarted = true;
    this.startCountdown();
  }

  private resetCountdown() {
    if (this.timer) clearInterval(this.timer);
    this.starting = false;
    this.countdownStarted = false;
    this.secondsLeft = COUNTDOWN_SECONDS;
  }

  private startCountdown() {
    if (this.timer) clearInterval(this.timer);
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
        error: async (err: HttpErrorResponse) => {
          this.resetCountdown();
          // Corrida: outra sessão foi iniciada entre a checagem e o start
          // (outra aba/dispositivo) — busca e oferece as mesmas opções.
          if (err.status === 422) {
            this.sessionService.getCurrent().subscribe({
              next: (active) => this.promptActiveSession(active),
              error: () => this.showStartError(),
            });
            return;
          }
          await this.showStartError();
        },
      });
  }

  private async showStartError() {
    const t = await this.toastCtrl.create({
      message: 'Não foi possível iniciar o treino. Tente novamente.',
      duration: 3000,
      position: 'top',
      color: 'danger',
    });
    await t.present();
  }
}
