import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { Location } from '@angular/common';
import { ToastController } from '@ionic/angular';
import { of } from 'rxjs';
import { switchMap } from 'rxjs/operators';
import { RecoveryService } from '../../core/services/recovery.service';
import { METRIC_SUGGESTIONS, todayIso } from './recovery.utils';

/** Criação e edição de uma medida funcional. Na criação, aceita a primeira medição. */
@Component({
  selector: 'app-recovery-metric-form',
  templateUrl: './metric-form.page.html',
  styleUrls: ['./recovery.scss'],
  standalone: false,
})
export class MetricFormPage implements OnInit {
  loading = true;
  saving = false;

  name = '';
  unit = '';
  targetValue: number | null = null;
  higherIsBetter = true;

  // Primeira medição (só na criação)
  firstValue: number | null = null;
  firstDate = todayIso();

  readonly maxDate = todayIso();
  readonly suggestions = METRIC_SUGGESTIONS;
  readonly unitOptions = ['°', 'kg', 'cm', 's', 'min', 'reps', 'm'];

  private caseId = '';
  private metricId: string | null = null;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private nav: Location,
    private recoveryService: RecoveryService,
    private toast: ToastController,
  ) {}

  ngOnInit() {
    this.caseId = this.route.snapshot.paramMap.get('id') ?? '';
    this.metricId = this.route.snapshot.paramMap.get('metricId');
    if (!this.metricId) {
      this.loading = false;
      return;
    }
    this.recoveryService.getCase(this.caseId).subscribe({
      next: c => {
        const m = c.metrics.find(x => x.id === this.metricId);
        if (m) {
          this.name = m.name;
          this.unit = m.unit;
          this.targetValue = m.targetValue;
          this.higherIsBetter = m.higherIsBetter;
        }
        this.loading = false;
      },
      error: () => { this.loading = false; },
    });
  }

  get isEdit(): boolean {
    return this.metricId !== null;
  }

  applySuggestion(s: { name: string; unit: string; higherIsBetter: boolean }) {
    this.name = s.name;
    this.unit = s.unit;
    this.higherIsBetter = s.higherIsBetter;
  }

  private num(v: unknown): number | null {
    if (v === null || v === undefined || v === '') return null;
    const n = Number(String(v).replace(',', '.'));
    return Number.isFinite(n) && n >= 0 ? n : null;
  }

  get canSave(): boolean {
    if (!this.name.trim() || !this.unit.trim()) return false;
    if (this.firstValue !== null && String(this.firstValue) !== '' && this.num(this.firstValue) === null) return false;
    if (!this.isEdit && this.num(this.firstValue) !== null && (!this.firstDate || this.firstDate > this.maxDate)) {
      return false;
    }
    return true;
  }

  save() {
    if (!this.canSave || this.saving) return;
    this.saving = true;
    const req = {
      name: this.name.trim(),
      unit: this.unit.trim(),
      targetValue: this.num(this.targetValue) ?? undefined,
      higherIsBetter: this.higherIsBetter,
    };
    const first = this.num(this.firstValue);

    const request$ = this.metricId
      ? this.recoveryService.updateMetric(this.caseId, this.metricId, req)
      : this.recoveryService.addMetric(this.caseId, req).pipe(
          switchMap(m =>
            first === null
              ? of(m)
              : this.recoveryService.addMeasurement(this.caseId, m.id, { measuredOn: this.firstDate, value: first }),
          ),
        );

    request$.subscribe({
      next: async m => {
        const t = await this.toast.create({
          message: this.isEdit ? 'Medida atualizada.' : 'Medida criada.',
          duration: 2000,
          position: 'bottom',
          color: 'success',
          icon: 'checkmark-circle-outline',
        });
        await t.present();
        if (this.isEdit) {
          this.nav.back();
        } else {
          this.router.navigate(['/tabs/home/recovery', this.caseId, 'metrics', m.id], { replaceUrl: true });
        }
      },
      error: async () => {
        this.saving = false;
        const t = await this.toast.create({
          message: 'Não foi possível salvar a medida. Tente novamente.',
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
