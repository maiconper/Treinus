import { Component } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { Location } from '@angular/common';
import { ActionSheetController, AlertController, ToastController } from '@ionic/angular';
import { RecoveryService } from '../../core/services/recovery.service';
import {
  HomeExercise,
  PhysioSession,
  RecoveryCase,
  RecoveryMetric,
  RecoveryMilestone,
  PHYSIO_LOCATION_LABELS,
  RECOVERY_TYPE_LABELS,
} from '../../core/models';
import {
  adherence,
  Adherence,
  daysSince,
  exerciseDose,
  formatIso,
  formatNumber,
  linePoints,
  metricDomain,
  metricSummary,
  MetricSummary,
  MILESTONE_SUGGESTIONS,
  painLevel,
  parseIso,
  sessionPain,
  timesDoneOn,
  todayIso,
} from './recovery.utils';

interface PainPoint {
  x: number;
  y: number;
  pain: number;
  level: string;
}

// Área de plot do SVG (viewBox 300×120)
const CHART = { left: 22, right: 292, top: 10, bottom: 100 };
const CHART_MAX_POINTS = 20;
// Mini-gráfico dos cards de medida (viewBox 100×28)
const SPARK = { left: 2, right: 98, top: 3, bottom: 25 };

@Component({
  selector: 'app-recovery-case-detail',
  templateUrl: './case-detail.page.html',
  styleUrls: ['./recovery.scss'],
  standalone: false,
})
export class CaseDetailPage {
  recoveryCase: RecoveryCase | null = null;
  loading = true;
  painPoints: PainPoint[] = [];

  readonly typeLabels = RECOVERY_TYPE_LABELS;
  readonly locationLabels = PHYSIO_LOCATION_LABELS;
  readonly painLevel = painLevel;
  readonly sessionPain = sessionPain;
  readonly chart = CHART;
  readonly exerciseDose = exerciseDose;
  readonly formatNumber = formatNumber;

  /** Exercícios do plano em casa com marcação em andamento (evita toque duplo). */
  busyExercises = new Set<string>();

  private caseId = '';

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private location: Location,
    private recoveryService: RecoveryService,
    private actionSheet: ActionSheetController,
    private alertCtrl: AlertController,
    private toast: ToastController,
  ) {}

  ionViewWillEnter() {
    this.caseId = this.route.snapshot.paramMap.get('id') ?? '';
    this.load();
  }

  private load() {
    this.recoveryService.getCase(this.caseId).subscribe({
      next: c => {
        this.recoveryCase = c;
        this.painPoints = this.buildPainPoints(c.sessions);
        this.buildMetricViews(c.metrics);
        this.loading = false;
      },
      error: () => { this.loading = false; },
    });
  }

  get isActive(): boolean {
    return this.recoveryCase?.status === 'ACTIVE';
  }

  get daysCount(): number | null {
    return daysSince(this.recoveryCase?.eventDate ?? null);
  }

  get daysLabel(): string {
    if (this.recoveryCase?.type === 'SURGERY') return 'Dias pós-op';
    if (this.recoveryCase?.type === 'INJURY') return 'Dias da lesão';
    return 'Dias';
  }

  get eventDateText(): string {
    const c = this.recoveryCase;
    if (!c?.eventDate) return '';
    const prefix = c.type === 'SURGERY' ? 'Cirurgia em' : c.type === 'INJURY' ? 'Lesão em' : 'Início em';
    return `${prefix} ${formatIso(c.eventDate, { day: 'numeric', month: 'long', year: 'numeric' })}`;
  }

  get endedText(): string {
    const ended = this.recoveryCase?.endedAt;
    if (!ended) return '';
    return new Date(ended).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' });
  }

  get sessionsLast7Days(): number {
    const today = parseIso(todayIso()).getTime();
    return (this.recoveryCase?.sessions ?? []).filter(s => {
      const diff = (today - parseIso(s.performedOn).getTime()) / 86_400_000;
      return diff >= 0 && diff < 7;
    }).length;
  }

  /** Variação entre a primeira e a última dor registrada (negativo = melhorou). */
  get painTrend(): number | null {
    if (this.painPoints.length < 2) return null;
    return this.painPoints[this.painPoints.length - 1].pain - this.painPoints[0].pain;
  }

  get painPolyline(): string {
    return this.painPoints.map(p => `${p.x},${p.y}`).join(' ');
  }

  painY(pain: number): number {
    return CHART.bottom - (pain / 10) * (CHART.bottom - CHART.top);
  }

  private buildPainPoints(sessions: PhysioSession[]): PainPoint[] {
    // sessions vem do mais recente pro mais antigo; o gráfico é cronológico
    const withPain = sessions
      .filter(s => sessionPain(s) !== null)
      .slice(0, CHART_MAX_POINTS)
      .reverse();
    const n = withPain.length;
    const width = CHART.right - CHART.left;
    return withPain.map((s, i) => {
      const pain = sessionPain(s)!;
      return {
        x: n === 1 ? CHART.left + width / 2 : CHART.left + (i * width) / (n - 1),
        y: this.painY(pain),
        pain,
        level: painLevel(pain)!,
      };
    });
  }

  // ── Plano em casa ──────────────────────────────────────────────────────

  get activeHomeExercises(): HomeExercise[] {
    return (this.recoveryCase?.homeExercises ?? []).filter(e => e.active);
  }

  get today(): string {
    return todayIso();
  }

  doneToday(e: HomeExercise): number {
    return timesDoneOn(e, this.today);
  }

  isDoneToday(e: HomeExercise): boolean {
    return this.doneToday(e) >= e.timesPerDay;
  }

  get homeDoneTodayCount(): number {
    return this.activeHomeExercises.filter(e => this.isDoneToday(e)).length;
  }

  get homeAdherence7(): Adherence {
    return adherence(this.activeHomeExercises, 7);
  }

  /** Toque no checklist: marca mais uma execução; se já completou o dia, desfaz a última. */
  toggleHomeExercise(e: HomeExercise) {
    if (!this.isActive || this.busyExercises.has(e.id)) return;
    this.busyExercises.add(e.id);
    const request = this.isDoneToday(e)
      ? this.recoveryService.undoHomeExerciseLog(this.caseId, e.id, this.today)
      : this.recoveryService.logHomeExercise(this.caseId, e.id, this.today);
    request.subscribe({
      next: updated => {
        this.busyExercises.delete(e.id);
        this.replaceHomeExercise(updated);
      },
      error: () => {
        this.busyExercises.delete(e.id);
        this.showToast('Não foi possível salvar. Tente novamente.');
      },
    });
  }

  /** Desfaz uma execução de hoje sem precisar completar o dia (ícone de desfazer). */
  undoHomeExercise(e: HomeExercise, event: Event) {
    event.stopPropagation();
    if (this.doneToday(e) === 0 || this.busyExercises.has(e.id)) return;
    this.busyExercises.add(e.id);
    this.recoveryService.undoHomeExerciseLog(this.caseId, e.id, this.today).subscribe({
      next: updated => {
        this.busyExercises.delete(e.id);
        this.replaceHomeExercise(updated);
      },
      error: () => {
        this.busyExercises.delete(e.id);
        this.showToast('Não foi possível desfazer. Tente novamente.');
      },
    });
  }

  private replaceHomeExercise(updated: HomeExercise) {
    if (!this.recoveryCase) return;
    this.recoveryCase = {
      ...this.recoveryCase,
      homeExercises: this.recoveryCase.homeExercises.map(x => (x.id === updated.id ? updated : x)),
    };
  }

  editHomePlan() {
    this.router.navigate(['/tabs/home/recovery', this.caseId, 'home-plan']);
  }

  // ── Medidas ────────────────────────────────────────────────────────────

  summaries = new Map<string, MetricSummary>();
  sparklines = new Map<string, string>();

  private buildMetricViews(metrics: RecoveryMetric[]) {
    this.summaries = new Map(metrics.map(m => [m.id, metricSummary(m)]));
    this.sparklines = new Map(
      metrics
        .filter(m => m.measurements.length >= 2)
        .map(m => {
          const { min, max } = metricDomain(m);
          const pts = linePoints(m.measurements.map(x => Number(x.value)), SPARK, min, max);
          return [m.id, pts.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')];
        }),
    );
  }

  summary(m: RecoveryMetric): MetricSummary {
    return this.summaries.get(m.id) ?? metricSummary(m);
  }

  changeLabel(m: RecoveryMetric): string {
    const s = this.summary(m);
    if (s.change === null) return '';
    if (s.change === 0) return 'sem mudança';
    const sign = s.change > 0 ? '+' : '−';
    return `${sign}${formatNumber(Math.abs(s.change))}${m.unit} desde a 1ª`;
  }

  newMetric() {
    this.router.navigate(['/tabs/home/recovery', this.caseId, 'metrics', 'new']);
  }

  openMetric(m: RecoveryMetric) {
    this.router.navigate(['/tabs/home/recovery', this.caseId, 'metrics', m.id]);
  }

  // ── Marcos ─────────────────────────────────────────────────────────────

  get milestoneSuggestions(): string[] {
    const existing = new Set((this.recoveryCase?.milestones ?? []).map(m => m.title.toLowerCase()));
    return MILESTONE_SUGGESTIONS.filter(t => !existing.has(t.toLowerCase())).slice(0, 4);
  }

  milestoneDate(m: RecoveryMilestone): string {
    return m.achievedOn ? formatIso(m.achievedOn, { day: 'numeric', month: 'short' }).replace('.', '') : '';
  }

  toggleMilestone(m: RecoveryMilestone) {
    if (!this.isActive) return;
    const achievedOn = m.achievedOn ? null : this.today;
    this.saveMilestone(m, { title: m.title, achievedOn });
  }

  async addMilestone(title?: string) {
    if (!this.isActive) return;
    if (title) {
      this.createMilestone(title);
      return;
    }
    const alert = await this.alertCtrl.create({
      header: 'Novo marco',
      message: 'Algo que você quer voltar a fazer.',
      inputs: [{ name: 'title', type: 'text', placeholder: 'Ex.: Subir escadas sem dor', attributes: { maxlength: 150 } }],
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        {
          text: 'Adicionar',
          handler: data => {
            const t = (data?.title ?? '').trim();
            if (!t) return false;
            this.createMilestone(t);
            return true;
          },
        },
      ],
    });
    await alert.present();
  }

  private createMilestone(title: string) {
    this.recoveryService.addMilestone(this.caseId, { title }).subscribe({
      next: m => {
        if (!this.recoveryCase) return;
        this.recoveryCase = {
          ...this.recoveryCase,
          milestones: [...this.recoveryCase.milestones, m],
          milestonesTotal: this.recoveryCase.milestonesTotal + 1,
        };
      },
      error: () => this.showToast('Não foi possível adicionar o marco.'),
    });
  }

  async milestoneOptions(m: RecoveryMilestone, event: Event) {
    event.stopPropagation();
    if (!this.isActive) return;
    const sheet = await this.actionSheet.create({
      header: m.title,
      buttons: [
        { text: 'Renomear', icon: 'create-outline', handler: () => { this.renameMilestone(m); } },
        ...(m.achievedOn
          ? [{ text: 'Alterar data', icon: 'calendar-outline', handler: () => { this.changeMilestoneDate(m); } }]
          : []),
        {
          text: 'Excluir',
          icon: 'trash-outline',
          role: 'destructive',
          handler: () => {
            this.recoveryService.deleteMilestone(this.caseId, m.id).subscribe({
              next: () => this.load(),
              error: () => this.showToast('Não foi possível excluir o marco.'),
            });
          },
        },
        { text: 'Cancelar', role: 'cancel' },
      ],
    });
    await sheet.present();
  }

  private async renameMilestone(m: RecoveryMilestone) {
    const alert = await this.alertCtrl.create({
      header: 'Renomear marco',
      inputs: [{ name: 'title', type: 'text', value: m.title, attributes: { maxlength: 150 } }],
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        {
          text: 'Salvar',
          handler: data => {
            const t = (data?.title ?? '').trim();
            if (!t) return false;
            this.saveMilestone(m, { title: t, achievedOn: m.achievedOn });
            return true;
          },
        },
      ],
    });
    await alert.present();
  }

  private async changeMilestoneDate(m: RecoveryMilestone) {
    const alert = await this.alertCtrl.create({
      header: 'Alcançado em',
      inputs: [{ name: 'date', type: 'date', value: m.achievedOn ?? this.today, max: this.today }],
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        {
          text: 'Salvar',
          handler: data => {
            const date = data?.date;
            if (!date || date > this.today) return false;
            this.saveMilestone(m, { title: m.title, achievedOn: date });
            return true;
          },
        },
      ],
    });
    await alert.present();
  }

  private saveMilestone(m: RecoveryMilestone, req: { title: string; achievedOn: string | null }) {
    this.recoveryService.updateMilestone(this.caseId, m.id, req).subscribe({
      next: updated => {
        if (!this.recoveryCase) return;
        const milestones = this.recoveryCase.milestones.map(x => (x.id === updated.id ? updated : x));
        this.recoveryCase = {
          ...this.recoveryCase,
          milestones,
          milestonesAchieved: milestones.filter(x => x.achievedOn).length,
        };
      },
      error: () => this.showToast('Não foi possível salvar o marco.'),
    });
  }

  // ── Relatório ──────────────────────────────────────────────────────────

  openReport() {
    this.router.navigate(['/tabs/home/recovery', this.caseId, 'report']);
  }

  sessionDay(s: PhysioSession): string {
    return formatIso(s.performedOn, { day: '2-digit' });
  }

  sessionMonth(s: PhysioSession): string {
    return formatIso(s.performedOn, { month: 'short' }).replace('.', '');
  }

  sessionSummary(s: PhysioSession): string {
    const parts: string[] = [];
    if (s.exercises.length > 0) {
      parts.push(`${s.exercises.length} exercício${s.exercises.length !== 1 ? 's' : ''}`);
    }
    if (s.modalities.length > 0) {
      parts.push(`${s.modalities.length} recurso${s.modalities.length !== 1 ? 's' : ''}`);
    }
    if (s.durationMinutes) parts.push(`${s.durationMinutes} min`);
    return parts.join(' · ');
  }

  registerSession() {
    this.router.navigate(['/tabs/home/recovery', this.caseId, 'sessions', 'new']);
  }

  openSession(s: PhysioSession) {
    this.router.navigate(['/tabs/home/recovery', this.caseId, 'sessions', s.id]);
  }

  async openOptions() {
    if (!this.recoveryCase) return;
    const sheet = await this.actionSheet.create({
      buttons: [
        {
          text: 'Relatório para o fisioterapeuta',
          icon: 'document-text-outline',
          handler: () => { this.openReport(); },
        },
        {
          text: 'Editar',
          icon: 'create-outline',
          handler: () => { this.router.navigate(['/tabs/home/recovery', this.caseId, 'edit']); },
        },
        this.isActive
          ? { text: 'Marcar como concluída', icon: 'checkmark-done-outline', handler: () => { this.confirmComplete(); } }
          : { text: 'Reabrir acompanhamento', icon: 'refresh-outline', handler: () => { this.reopen(); } },
        { text: 'Excluir', icon: 'trash-outline', role: 'destructive', handler: () => { this.confirmDelete(); } },
        { text: 'Cancelar', role: 'cancel' },
      ],
    });
    await sheet.present();
  }

  private async confirmComplete() {
    const alert = await this.alertCtrl.create({
      header: 'Concluir recuperação?',
      message: 'O acompanhamento sai da tela inicial. Você pode reabri-lo depois, se precisar.',
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        {
          text: 'Concluir',
          handler: () => {
            this.recoveryService.completeCase(this.caseId).subscribe({
              next: () => { this.load(); this.showToast('Recuperação concluída. Parabéns!'); },
              error: () => this.showToast('Não foi possível concluir. Tente novamente.'),
            });
          },
        },
      ],
    });
    await alert.present();
  }

  private reopen() {
    this.recoveryService.reopenCase(this.caseId).subscribe({
      next: () => this.load(),
      error: () => this.showToast('Não foi possível reabrir. Tente novamente.'),
    });
  }

  private async confirmDelete() {
    const count = this.recoveryCase?.sessionsCount ?? 0;
    const alert = await this.alertCtrl.create({
      header: 'Excluir acompanhamento?',
      message: count > 0
        ? `As ${count} sessões registradas também serão excluídas. Essa ação não pode ser desfeita.`
        : 'Essa ação não pode ser desfeita.',
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        {
          text: 'Excluir',
          role: 'destructive',
          handler: () => {
            this.recoveryService.deleteCase(this.caseId).subscribe({
              next: () => this.location.back(),
              error: () => this.showToast('Não foi possível excluir. Tente novamente.'),
            });
          },
        },
      ],
    });
    await alert.present();
  }

  private async showToast(message: string) {
    const t = await this.toast.create({ message, duration: 2200, position: 'bottom' });
    t.present();
  }

  goBack() {
    this.location.back();
  }
}
