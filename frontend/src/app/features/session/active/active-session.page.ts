import { Component, OnInit, OnDestroy } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { AlertController, ToastController } from '@ionic/angular';
import { SessionService } from '../../../core/services/session.service';
import { ExerciseService } from '../../../core/services/exercise.service';
import { Session, SessionExercise, Exercise } from '../../../core/models';
import { interval, Subscription } from 'rxjs';
import { EFFORT_OPTIONS } from '../../../core/utils/perceived-effort';

@Component({
  selector: 'app-active-session',
  templateUrl: './active-session.page.html',
  styleUrls: ['./active-session.page.scss'],
  standalone: false,
})
export class ActiveSessionPage implements OnInit, OnDestroy {
  session: Session | null = null;
  currentExerciseIndex = 0;
  reps = 10;
  weight = 0;
  savingSet = false;
  savingEffort = false;
  readonly effortOptions = EFFORT_OPTIONS;
  restSeconds = 0;
  restRunning = false;
  private restTimer?: Subscription;
  private timerSub?: Subscription;
  elapsedSeconds = 0;
  infoExpanded = false;
  private exerciseInfoMap = new Map<string, Exercise>();

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private sessionService: SessionService,
    private exerciseService: ExerciseService,
    private alert: AlertController,
    private toastCtrl: ToastController,
  ) {}

  ngOnInit() {
    const id = this.route.snapshot.paramMap.get('id')!;
    this.sessionService.get(id).subscribe((s) => {
      this.session = s;
      this.resetInputsForCurrentExercise();
      this.loadExerciseInfo(s);
    });
    this.timerSub = interval(1000).subscribe(() => this.elapsedSeconds++);
  }

  ngOnDestroy() {
    this.timerSub?.unsubscribe();
    this.restTimer?.unsubscribe();
  }

  get currentExercise(): SessionExercise | null {
    return this.session?.exercises[this.currentExerciseIndex] ?? null;
  }

  get progress(): number {
    if (!this.session) return 0;
    const total = this.session.exercises.length;
    return total ? (this.currentExerciseIndex / total) * 100 : 0;
  }

  get completedSets(): number {
    return this.currentExercise?.sets.length ?? 0;
  }

  get plannedSets(): number {
    return this.currentExercise?.plannedSets ?? 3;
  }

  get isExerciseDone(): boolean {
    return (
      this.completedSets >= this.plannedSets ||
      this.currentExercise?.status === 'SKIPPED' ||
      this.currentExercise?.status === 'COMPLETED'
    );
  }

  get isLastExercise(): boolean {
    return (
      this.currentExerciseIndex === (this.session?.exercises.length ?? 1) - 1
    );
  }

  get currentExerciseVolume(): number {
    return this.currentExercise?.sets.reduce((sum, s) => sum + s.weightKg * s.reps, 0) ?? 0;
  }

  get currentExerciseHasPR(): boolean {
    return this.currentExercise?.sets.some(s => s.personalRecord) ?? false;
  }

  get pendingExerciseCount(): number {
    if (!this.session) return 0;
    return this.session.exercises.filter(
      (ex) => ex.status !== 'SKIPPED' && ex.status !== 'COMPLETED' && ex.sets.length === 0,
    ).length;
  }

  get formattedTime(): string {
    const m = Math.floor(this.elapsedSeconds / 60);
    const s = this.elapsedSeconds % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  }

  get restDisplay(): string {
    const m = Math.floor(this.restSeconds / 60);
    const s = this.restSeconds % 60;
    return `${m}:${s.toString().padStart(2, '0')}`;
  }

  startRest(seconds = 90) {
    this.restTimer?.unsubscribe();
    this.restSeconds = seconds;
    this.restRunning = true;
    this.restTimer = interval(1000).subscribe(() => {
      if (this.restSeconds > 0) {
        this.restSeconds--;
      } else {
        this.restRunning = false;
        this.restTimer?.unsubscribe();
      }
    });
  }

  adjustRest(delta: number) {
    this.restSeconds = Math.max(0, this.restSeconds + delta);
  }

  decWeight() {
    this.weight = Math.max(0, this.roundWeight(this.weight - 2.5));
  }
  incWeight() {
    this.weight = Math.min(999, this.roundWeight(this.weight + 2.5));
  }

  /** Valor digitado no campo de carga (aceita vírgula ou ponto, ex.: 42,5). */
  setWeight(value: unknown) {
    const n = typeof value === 'number' ? value : parseFloat(String(value ?? '').replace(',', '.'));
    this.weight = Number.isFinite(n) ? Math.min(999, Math.max(0, this.roundWeight(n))) : 0;
  }

  setReps(value: unknown) {
    const n = typeof value === 'number' ? value : parseInt(String(value ?? ''), 10);
    this.reps = Number.isFinite(n) ? Math.min(999, Math.max(0, Math.round(n))) : 0;
  }

  get canLogSet(): boolean {
    return this.reps >= 1;
  }

  selectAll(event: Event) {
    (event.target as HTMLInputElement).select();
  }

  private roundWeight(n: number): number {
    return Math.round(n * 100) / 100;
  }

  decReps() {
    this.reps = Math.max(1, this.reps - 1);
  }

  logSet() {
    if (!this.session || !this.currentExercise || this.savingSet || !this.canLogSet) return;
    this.savingSet = true;
    this.sessionService
      .logSet(this.session.id, this.currentExercise.id, {
        reps: this.reps,
        weightKg: this.weight,
      })
      .subscribe({
        next: (s) => {
          this.savingSet = false;
          this.session = s;
          this.startRest(this.currentExercise?.restSeconds ?? 90);
        },
        error: async () => {
          // A série NÃO foi salva: mantém os valores na tela para o usuário tentar de novo.
          this.savingSet = false;
          const t = await this.toastCtrl.create({
            message: 'A série não foi registrada. Verifique a conexão e toque em "Confirmar série" de novo.',
            duration: 4000,
            position: 'top',
            color: 'danger',
          });
          await t.present();
        },
      });
  }

  /** Percepção de esforço só faz sentido para exercício feito (com séries), não pulado. */
  get canRateEffort(): boolean {
    const ex = this.currentExercise;
    return !!ex && ex.status !== 'SKIPPED' && ex.sets.length > 0;
  }

  /** Toque no chip já selecionado limpa a avaliação. */
  rateEffort(value: number) {
    const ex = this.currentExercise;
    if (!this.session || !ex || this.savingEffort) return;
    const effort = ex.perceivedEffort === value ? null : value;
    const previous = ex.perceivedEffort ?? null;
    ex.perceivedEffort = effort; // otimista: o chip responde na hora
    this.savingEffort = true;
    this.sessionService.setPerceivedEffort(this.session.id, ex.id, effort).subscribe({
      next: (s) => {
        this.savingEffort = false;
        this.session = s;
      },
      error: async () => {
        this.savingEffort = false;
        ex.perceivedEffort = previous;
        const t = await this.toastCtrl.create({
          message: 'Não foi possível salvar a percepção de esforço. Tente novamente.',
          duration: 3000,
          position: 'top',
          color: 'danger',
        });
        await t.present();
      },
    });
  }

  /** Há outro exercício ainda não feito além do atual? (senão, não existe "depois"). */
  get canPostpone(): boolean {
    const cur = this.currentExercise;
    if (!this.session || !cur) return false;
    return this.session.exercises.some((ex) => ex.id !== cur.id && this.isPending(ex));
  }

  private isPending(ex: SessionExercise): boolean {
    return ex.status === 'PENDING' || ex.status === 'IN_PROGRESS';
  }

  async skipExercise() {
    if (!this.session || !this.currentExercise) return;
    const canPostpone = this.canPostpone;
    const a = await this.alert.create({
      header: canPostpone ? 'Pular ou deixar pra depois?' : 'Pular exercício?',
      message: canPostpone
        ? 'Aparelho ocupado? Deixe pra depois e o exercício volta no fim do treino.'
        : undefined,
      inputs: [
        { name: 'reason', type: 'text', placeholder: 'Motivo do pulo (opcional)' },
      ],
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        ...(canPostpone
          ? [{ text: 'Deixar pra depois', handler: () => { this.postponeExercise(); } }]
          : []),
        {
          text: 'Pular',
          handler: (data) => {
            this.sessionService
              .skipExercise(this.session!.id, this.currentExercise!.id, {
                reason: data.reason,
              })
              .subscribe((s) => {
                this.session = s;
                this.nextExercise();
              });
          },
        },
      ],
    });
    await a.present();
  }

  private postponeExercise() {
    if (!this.session || !this.currentExercise) return;
    const postponed = this.currentExercise;
    this.sessionService.postponeExercise(this.session.id, postponed.id).subscribe({
      next: async (s) => {
        this.session = s;
        // O próximo exercício "desliza" pro índice atual. Se o adiado estava no fim da
        // lista, cai no primeiro pendente a partir do começo.
        const list = s.exercises;
        const from = Math.min(this.currentExerciseIndex, list.length - 1);
        let target = list.findIndex((ex, i) => i >= from && ex.id !== postponed.id && this.isPending(ex));
        if (target < 0) target = list.findIndex((ex) => ex.id !== postponed.id && this.isPending(ex));
        this.goToExercise(target >= 0 ? target : from);
        const t = await this.toastCtrl.create({
          message: `${postponed.exerciseName} vai voltar no fim do treino.`,
          duration: 2500,
          position: 'top',
        });
        await t.present();
      },
      error: async () => {
        const t = await this.toastCtrl.create({
          message: 'Não foi possível deixar o exercício pra depois. Tente novamente.',
          duration: 3000,
          position: 'top',
          color: 'danger',
        });
        await t.present();
      },
    });
  }

  nextExercise() {
    if (!this.session || !this.currentExercise) return;
    const ex = this.currentExercise;
    if (ex.status === 'IN_PROGRESS' && this.isExerciseDone) {
      this.sessionService.completeExercise(this.session.id, ex.id).subscribe((s) => {
        this.session = s;
        this.moveToNext();
      });
    } else {
      this.moveToNext();
    }
  }

  private moveToNext() {
    if (!this.session) return;
    if (this.currentExerciseIndex < this.session.exercises.length - 1) {
      this.goToExercise(this.currentExerciseIndex + 1);
    }
  }

  private goToExercise(index: number) {
    this.currentExerciseIndex = index;
    this.restTimer?.unsubscribe();
    this.restRunning = false;
    this.restSeconds = 0;
    this.infoExpanded = false;
    this.resetInputsForCurrentExercise();
  }

  async completeExercise() {
    if (!this.session || !this.currentExercise) return;
    const remaining = this.plannedSets - this.completedSets;
    const message =
      remaining > 0
        ? `Ainda ${remaining > 1 ? 'restam' : 'resta'} ${remaining} série${remaining > 1 ? 's' : ''} planejada${remaining > 1 ? 's' : ''}. Deseja concluir mesmo assim?`
        : undefined;
    const a = await this.alert.create({
      header: 'Concluir exercício?',
      message,
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        {
          text: 'Concluir',
          handler: () => {
            this.sessionService
              .completeExercise(this.session!.id, this.currentExercise!.id)
              .subscribe((s) => {
                this.session = s;
              });
          },
        },
      ],
    });
    await a.present();
  }

  prevExercise() {
    if (this.currentExerciseIndex > 0) {
      this.currentExerciseIndex--;
      this.infoExpanded = false;
      this.resetInputsForCurrentExercise();
    }
  }

  private loadExerciseInfo(s: Session) {
    s.exercises.forEach((ex) => {
      if (!this.exerciseInfoMap.has(ex.exerciseId)) {
        this.exerciseService.get(ex.exerciseId).subscribe((info) => {
          this.exerciseInfoMap.set(ex.exerciseId, info);
        });
      }
    });
  }

  get currentExerciseInfo(): Exercise | null {
    const id = this.currentExercise?.exerciseId;
    return id ? (this.exerciseInfoMap.get(id) ?? null) : null;
  }

  toggleInfo(event: Event) {
    event.stopPropagation();
    this.infoExpanded = !this.infoExpanded;
  }

  private resetInputsForCurrentExercise() {
    const ex = this.currentExercise;
    this.reps = ex?.plannedRepsMax ?? ex?.plannedRepsMin ?? 10;
    // Carga: última série já feita neste exercício > carga planejada no treino > 0.
    const lastSet = ex?.sets.length ? ex.sets[ex.sets.length - 1] : null;
    this.weight = lastSet?.weightKg ?? ex?.plannedWeightKg ?? 0;
  }

  async finish() {
    if (!this.session) return;
    const pending = this.pendingExerciseCount;
    const message =
      pending > 0
        ? `Você ainda tem ${pending} exercício${pending > 1 ? 's' : ''} não concluído${pending > 1 ? 's' : ''}. Deseja finalizar mesmo assim?`
        : undefined;
    const a = await this.alert.create({
      header: 'Finalizar treino?',
      message,
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        {
          text: pending > 0 ? 'Finalizar mesmo assim' : 'Finalizar',
          handler: () => {
            this.sessionService
              .finishSession(this.session!.id)
              .subscribe((summary) => {
                this.router.navigate(['/session', this.session!.id, 'finish'], {
                  state: { summary },
                });
              });
          },
        },
      ],
    });
    await a.present();
  }

  async abandon() {
    if (!this.session) return;
    const a = await this.alert.create({
      header: 'Abandonar treino?',
      message: 'O progresso desta sessão será perdido.',
      buttons: [
        { text: 'Continuar treinando', role: 'cancel' },
        {
          text: 'Abandonar',
          role: 'destructive',
          handler: () => {
            this.sessionService
              .abandonSession(this.session!.id)
              .subscribe(() => {
                this.router.navigate(['/tabs/home']);
              });
          },
        },
      ],
    });
    await a.present();
  }
}
