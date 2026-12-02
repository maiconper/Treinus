import { Component } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { Location } from '@angular/common';
import { ActionSheetController, AlertController, ToastController } from '@ionic/angular';
import { RecoveryService } from '../../core/services/recovery.service';
import { RecoveryMeasurement, RecoveryMetric } from '../../core/models';
import {
  ChartBox,
  formatIso,
  formatNumber,
  linePoints,
  metricDomain,
  metricSummary,
  MetricSummary,
  todayIso,
} from './recovery.utils';

const BOX: ChartBox = { left: 34, right: 292, top: 10, bottom: 100 };

@Component({
  selector: 'app-recovery-metric-detail',
  templateUrl: './metric-detail.page.html',
  styleUrls: ['./recovery.scss'],
  standalone: false,
})
export class MetricDetailPage {
  loading = true;
  saving = false;
  metric: RecoveryMetric | null = null;
  caseActive = true;
  summary: MetricSummary | null = null;

  // Nova medição
  value: number | null = null;
  measuredOn = todayIso();
  notes = '';

  // Gráfico
  readonly box = BOX;
  points: { x: number; y: number; m: RecoveryMeasurement }[] = [];
  polyline = '';
  gridLines: { y: number; label: string }[] = [];
  targetY: number | null = null;

  readonly maxDate = todayIso();
  readonly formatNumber = formatNumber;

  private caseId = '';
  private metricId = '';

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private nav: Location,
    private recoveryService: RecoveryService,
    private actionSheet: ActionSheetController,
    private alertCtrl: AlertController,
    private toast: ToastController,
  ) {}

  ionViewWillEnter() {
    this.caseId = this.route.snapshot.paramMap.get('id') ?? '';
    this.metricId = this.route.snapshot.paramMap.get('metricId') ?? '';
    this.recoveryService.getCase(this.caseId).subscribe({
      next: c => {
        this.caseActive = c.status === 'ACTIVE';
        this.setMetric(c.metrics.find(m => m.id === this.metricId) ?? null);
        this.loading = false;
      },
      error: () => { this.loading = false; },
    });
  }

  private setMetric(m: RecoveryMetric | null) {
    this.metric = m;
    this.summary = m ? metricSummary(m) : null;
    this.buildChart();
  }

  private buildChart() {
    const m = this.metric;
    this.points = [];
    this.polyline = '';
    this.gridLines = [];
    this.targetY = null;
    if (!m || m.measurements.length === 0) return;

    const { min, max } = metricDomain(m);
    const pts = linePoints(m.measurements.map(x => Number(x.value)), BOX, min, max);
    this.points = pts.map((p, i) => ({ ...p, m: m.measurements[i] }));
    this.polyline = pts.map(p => `${p.x},${p.y}`).join(' ');

    const toY = (v: number) => BOX.bottom - ((v - min) / (max - min || 1)) * (BOX.bottom - BOX.top);
    this.gridLines = [min, (min + max) / 2, max].map(v => ({ y: toY(v), label: formatNumber(Math.round(v)) }));
    if (m.targetValue !== null) this.targetY = toY(Number(m.targetValue));
  }

  get measurementsDesc(): RecoveryMeasurement[] {
    return [...(this.metric?.measurements ?? [])].reverse();
  }

  dateLabel(iso: string): string {
    return formatIso(iso, { day: 'numeric', month: 'short', year: 'numeric' }).replace('.', '');
  }

  /** Diferença em relação à medição anterior, com sinal: "+5°". */
  deltaLabel(m: RecoveryMeasurement): string {
    const list = this.metric?.measurements ?? [];
    const i = list.findIndex(x => x.id === m.id);
    if (i <= 0) return '';
    const d = Number(m.value) - Number(list[i - 1].value);
    if (d === 0) return '=';
    return `${d > 0 ? '+' : '−'}${formatNumber(Math.abs(d))}`;
  }

  deltaClass(m: RecoveryMeasurement): string {
    const list = this.metric?.measurements ?? [];
    const i = list.findIndex(x => x.id === m.id);
    if (i <= 0 || !this.metric) return '';
    const d = Number(m.value) - Number(list[i - 1].value);
    if (d === 0) return '';
    return (d > 0) === this.metric.higherIsBetter ? 'good' : 'bad';
  }

  private parsedValue(): number | null {
    if (this.value === null || (this.value as unknown) === '') return null;
    const n = Number(String(this.value).replace(',', '.'));
    return Number.isFinite(n) && n >= 0 ? n : null;
  }

  get canAdd(): boolean {
    return this.parsedValue() !== null && !!this.measuredOn && this.measuredOn <= this.maxDate;
  }

  addMeasurement() {
    const v = this.parsedValue();
    if (v === null || !this.canAdd || this.saving || !this.metric) return;
    this.saving = true;
    this.recoveryService
      .addMeasurement(this.caseId, this.metric.id, {
        measuredOn: this.measuredOn,
        value: v,
        notes: this.notes.trim() || undefined,
      })
      .subscribe({
        next: m => {
          this.saving = false;
          this.value = null;
          this.notes = '';
          this.measuredOn = todayIso();
          this.setMetric(m);
        },
        error: () => {
          this.saving = false;
          this.showToast('Não foi possível registrar a medição.');
        },
      });
  }

  async confirmDeleteMeasurement(m: RecoveryMeasurement) {
    const alert = await this.alertCtrl.create({
      header: 'Excluir medição?',
      message: `${formatNumber(m.value)}${this.metric?.unit ?? ''} em ${this.dateLabel(m.measuredOn)}.`,
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        {
          text: 'Excluir',
          role: 'destructive',
          handler: () => {
            if (!this.metric) return;
            const metric = this.metric;
            this.recoveryService.deleteMeasurement(this.caseId, metric.id, m.id).subscribe({
              next: () => this.setMetric({ ...metric, measurements: metric.measurements.filter(x => x.id !== m.id) }),
              error: () => this.showToast('Não foi possível excluir a medição.'),
            });
          },
        },
      ],
    });
    await alert.present();
  }

  async openOptions() {
    if (!this.metric) return;
    const sheet = await this.actionSheet.create({
      buttons: [
        ...(this.caseActive
          ? [{
              text: 'Editar medida',
              icon: 'create-outline',
              handler: () => { this.router.navigate(['/tabs/home/recovery', this.caseId, 'metrics', this.metricId, 'edit']); },
            }]
          : []),
        { text: 'Excluir medida', icon: 'trash-outline', role: 'destructive', handler: () => { this.confirmDeleteMetric(); } },
        { text: 'Cancelar', role: 'cancel' },
      ],
    });
    await sheet.present();
  }

  private async confirmDeleteMetric() {
    const count = this.metric?.measurements.length ?? 0;
    const alert = await this.alertCtrl.create({
      header: 'Excluir medida?',
      message: count > 0 ? `As ${count} medições também serão excluídas.` : 'Essa ação não pode ser desfeita.',
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        {
          text: 'Excluir',
          role: 'destructive',
          handler: () => {
            this.recoveryService.deleteMetric(this.caseId, this.metricId).subscribe({
              next: () => this.nav.back(),
              error: () => this.showToast('Não foi possível excluir a medida.'),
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
    this.nav.back();
  }
}
