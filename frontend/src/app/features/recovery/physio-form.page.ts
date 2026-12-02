import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { Location } from '@angular/common';
import { ToastController } from '@ionic/angular';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { RecoveryService } from '../../core/services/recovery.service';
import {
  PhysioExercise,
  PhysioLocation,
  PhysioModality,
  PhysioSession,
  PHYSIO_LOCATION_LABELS,
  PHYSIO_MODALITY_LABELS,
} from '../../core/models';
import { formatIso, painLevel, todayIso } from './recovery.utils';

interface ExerciseEntry {
  name: string;
  sets: number | null;
  reps: number | null;
  holdSeconds: number | null;
  load: string;
  notes: string;
}

@Component({
  selector: 'app-physio-form',
  templateUrl: './physio-form.page.html',
  styleUrls: ['./recovery.scss'],
  standalone: false,
})
export class PhysioFormPage implements OnInit {
  caseId = '';
  sessionId: string | null = null;
  loading = true;
  saving = false;

  performedOn = todayIso();
  location: PhysioLocation = 'CLINIC';
  durationMinutes: number | null = null;
  painBefore: number | null = null;
  painAfter: number | null = null;
  modalities = new Set<PhysioModality>();
  notes = '';
  exercises: ExerciseEntry[] = [];

  lastSession: PhysioSession | null = null;
  exerciseNames: string[] = [];

  readonly maxDate = todayIso();
  readonly painScale = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  readonly painLevel = painLevel;
  readonly locations: PhysioLocation[] = ['CLINIC', 'HOME'];
  readonly locationLabels = PHYSIO_LOCATION_LABELS;
  readonly modalityOptions = Object.keys(PHYSIO_MODALITY_LABELS) as PhysioModality[];
  readonly modalityLabels = PHYSIO_MODALITY_LABELS;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private nav: Location,
    private recoveryService: RecoveryService,
    private toast: ToastController,
  ) {}

  ngOnInit() {
    this.caseId = this.route.snapshot.paramMap.get('id') ?? '';
    this.sessionId = this.route.snapshot.paramMap.get('sessionId');

    forkJoin({
      recoveryCase: this.recoveryService.getCase(this.caseId),
      names: this.recoveryService.exerciseNames().pipe(catchError(() => of([] as string[]))),
    }).subscribe({
      next: ({ recoveryCase, names }) => {
        this.exerciseNames = names;
        if (this.sessionId) {
          const s = recoveryCase.sessions.find(x => x.id === this.sessionId);
          if (s) this.fillFrom(s, true);
        } else {
          this.lastSession = recoveryCase.sessions[0] ?? null;
          this.exercises = [this.emptyExercise()];
        }
        this.loading = false;
      },
      error: () => { this.loading = false; },
    });
  }

  get isEdit(): boolean {
    return this.sessionId !== null;
  }

  get lastSessionLabel(): string {
    if (!this.lastSession) return '';
    return formatIso(this.lastSession.performedOn, { day: 'numeric', month: 'short' }).replace('.', '');
  }

  /** Preenche o formulário a partir de uma sessão. Na cópia, data e dor não são reaproveitadas. */
  private fillFrom(s: PhysioSession, includeDayData: boolean) {
    this.location = s.location;
    this.durationMinutes = s.durationMinutes;
    this.modalities = new Set(s.modalities);
    this.exercises = s.exercises.map(e => this.toEntry(e));
    if (includeDayData) {
      this.performedOn = s.performedOn;
      this.painBefore = s.painBefore;
      this.painAfter = s.painAfter;
      this.notes = s.notes ?? '';
    }
  }

  copyLastSession() {
    if (this.lastSession) this.fillFrom(this.lastSession, false);
  }

  private toEntry(e: PhysioExercise): ExerciseEntry {
    return {
      name: e.name,
      sets: e.sets,
      reps: e.reps,
      holdSeconds: e.holdSeconds,
      load: e.load ?? '',
      notes: e.notes ?? '',
    };
  }

  private emptyExercise(): ExerciseEntry {
    return { name: '', sets: null, reps: null, holdSeconds: null, load: '', notes: '' };
  }

  setPainBefore(v: number) {
    this.painBefore = this.painBefore === v ? null : v;
  }

  setPainAfter(v: number) {
    this.painAfter = this.painAfter === v ? null : v;
  }

  toggleModality(m: PhysioModality) {
    if (this.modalities.has(m)) this.modalities.delete(m);
    else this.modalities.add(m);
  }

  addExercise() {
    this.exercises = [...this.exercises, this.emptyExercise()];
  }

  removeExercise(i: number) {
    this.exercises = this.exercises.filter((_, idx) => idx !== i);
  }

  /** Exercícios com nome preenchido — cards em branco são ignorados no envio. */
  private get filledExercises(): ExerciseEntry[] {
    return this.exercises.filter(e => e.name.trim().length > 0);
  }

  get canSave(): boolean {
    if (!this.performedOn || this.performedOn > this.maxDate) return false;
    return this.filledExercises.length > 0 || this.modalities.size > 0;
  }

  save() {
    if (!this.canSave || this.saving) return;
    this.saving = true;

    const positive = (n: number | null) => (n !== null && n > 0 ? n : undefined);
    const req = {
      performedOn: this.performedOn,
      durationMinutes: positive(this.durationMinutes),
      location: this.location,
      painBefore: this.painBefore ?? undefined,
      painAfter: this.painAfter ?? undefined,
      modalities: this.modalityOptions.filter(m => this.modalities.has(m)),
      notes: this.notes.trim() || undefined,
      exercises: this.filledExercises.map(e => ({
        name: e.name.trim(),
        sets: positive(e.sets),
        reps: positive(e.reps),
        holdSeconds: positive(e.holdSeconds),
        load: e.load.trim() || undefined,
        notes: e.notes.trim() || undefined,
      })),
    };

    const request$ = this.sessionId
      ? this.recoveryService.updateSession(this.caseId, this.sessionId, req)
      : this.recoveryService.addSession(this.caseId, req);

    request$.subscribe({
      next: async () => {
        const t = await this.toast.create({
          message: this.isEdit ? 'Sessão atualizada.' : 'Sessão de fisioterapia registrada!',
          duration: 2000,
          position: 'bottom',
          color: 'success',
          icon: 'checkmark-circle-outline',
        });
        await t.present();
        this.nav.back();
      },
      error: async () => {
        this.saving = false;
        const t = await this.toast.create({
          message: 'Não foi possível salvar a sessão. Tente novamente.',
          duration: 2500,
          position: 'bottom',
        });
        t.present();
      },
    });
  }

  goBack() {
    this.nav.back();
  }
}
