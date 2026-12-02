import { Component, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { Location } from '@angular/common';
import { ToastController } from '@ionic/angular';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { RecoveryService } from '../../core/services/recovery.service';
import { HomeExercise, PhysioSession } from '../../core/models';
import { formatIso } from './recovery.utils';

interface PlanEntry {
  id?: string;
  name: string;
  sets: number | null;
  reps: number | null;
  holdSeconds: number | null;
  load: string;
  notes: string;
  timesPerDay: number;
}

/** Editor do plano de exercícios em casa (lista completa, salva de uma vez). */
@Component({
  selector: 'app-recovery-home-plan',
  templateUrl: './home-plan.page.html',
  styleUrls: ['./recovery.scss'],
  standalone: false,
})
export class HomePlanPage implements OnInit {
  loading = true;
  saving = false;
  entries: PlanEntry[] = [];
  lastSession: PhysioSession | null = null;
  exerciseNames: string[] = [];

  readonly timesOptions = [1, 2, 3];

  /** Exercícios do plano que já têm execuções registradas. */
  private loggedIds = new Set<string>();
  private caseId = '';

  constructor(
    private route: ActivatedRoute,
    private nav: Location,
    private recoveryService: RecoveryService,
    private toast: ToastController,
  ) {}

  ngOnInit() {
    this.caseId = this.route.snapshot.paramMap.get('id') ?? '';
    forkJoin({
      recoveryCase: this.recoveryService.getCase(this.caseId),
      names: this.recoveryService.exerciseNames().pipe(catchError(() => of([] as string[]))),
    }).subscribe({
      next: ({ recoveryCase, names }) => {
        this.exerciseNames = names;
        this.lastSession = recoveryCase.sessions.find(s => s.exercises.length > 0) ?? null;
        const active = recoveryCase.homeExercises.filter(e => e.active);
        this.loggedIds = new Set(active.filter(e => e.logDates.length > 0).map(e => e.id));
        this.entries = active.length ? active.map(e => this.toEntry(e)) : [this.emptyEntry()];
        this.loading = false;
      },
      error: () => { this.loading = false; },
    });
  }

  get lastSessionLabel(): string {
    return this.lastSession
      ? formatIso(this.lastSession.performedOn, { day: 'numeric', month: 'short' }).replace('.', '')
      : '';
  }

  /** Acrescenta ao plano os exercícios da última sessão que ainda não estão nele. */
  importFromLastSession() {
    if (!this.lastSession) return;
    const existing = new Set(this.filled.map(e => e.name.trim().toLowerCase()));
    const toAdd: PlanEntry[] = this.lastSession.exercises
      .filter(e => !existing.has(e.name.trim().toLowerCase()))
      .map(e => ({
        name: e.name,
        sets: e.sets,
        reps: e.reps,
        holdSeconds: e.holdSeconds,
        load: e.load ?? '',
        notes: e.notes ?? '',
        timesPerDay: 1,
      }));
    this.entries = [...this.filled, ...toAdd];
    if (this.entries.length === 0) this.entries = [this.emptyEntry()];
  }

  addEntry() {
    this.entries = [...this.entries, this.emptyEntry()];
  }

  removeEntry(i: number) {
    this.entries = this.entries.filter((_, idx) => idx !== i);
  }

  setTimes(entry: PlanEntry, n: number) {
    entry.timesPerDay = n;
  }

  private get filled(): PlanEntry[] {
    return this.entries.filter(e => e.name.trim().length > 0);
  }

  /** Algum exercício com execuções registradas está saindo do plano? */
  get removesLoggedExercise(): boolean {
    const kept = new Set(this.filled.map(e => e.id).filter(Boolean));
    return [...this.loggedIds].some(id => !kept.has(id));
  }

  save() {
    if (this.saving) return;
    this.saving = true;
    const positive = (n: number | null) => (n !== null && n > 0 ? Math.round(n) : undefined);
    const payload = this.filled.map(e => ({
      id: e.id,
      name: e.name.trim(),
      sets: positive(e.sets),
      reps: positive(e.reps),
      holdSeconds: positive(e.holdSeconds),
      load: e.load.trim() || undefined,
      notes: e.notes.trim() || undefined,
      timesPerDay: e.timesPerDay,
    }));

    this.recoveryService.replaceHomePlan(this.caseId, payload).subscribe({
      next: async () => {
        const t = await this.toast.create({
          message: payload.length ? 'Plano em casa salvo.' : 'Plano em casa removido.',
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
          message: 'Não foi possível salvar o plano. Tente novamente.',
          duration: 2500,
          position: 'bottom',
        });
        t.present();
      },
    });
  }

  private toEntry(e: HomeExercise): PlanEntry {
    return {
      id: e.id,
      name: e.name,
      sets: e.sets,
      reps: e.reps,
      holdSeconds: e.holdSeconds,
      load: e.load ?? '',
      notes: e.notes ?? '',
      timesPerDay: e.timesPerDay,
    };
  }

  private emptyEntry(): PlanEntry {
    return { name: '', sets: null, reps: null, holdSeconds: null, load: '', notes: '', timesPerDay: 1 };
  }

  goBack() {
    this.nav.back();
  }
}
