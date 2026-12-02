import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { Location } from '@angular/common';
import { ToastController } from '@ionic/angular';
import { RecoveryService } from '../../core/services/recovery.service';
import { RecoveryCaseType, RECOVERY_TYPE_LABELS } from '../../core/models';
import { todayIso } from './recovery.utils';

@Component({
  selector: 'app-recovery-case-form',
  templateUrl: './case-form.page.html',
  styleUrls: ['./recovery.scss'],
  standalone: false,
})
export class CaseFormPage implements OnInit {
  caseId: string | null = null;
  loading = false;
  saving = false;

  title = '';
  type: RecoveryCaseType = 'INJURY';
  bodyRegion = '';
  eventDate = '';
  notes = '';

  readonly maxDate = todayIso();
  readonly types: RecoveryCaseType[] = ['INJURY', 'SURGERY', 'OTHER'];
  readonly typeLabels = RECOVERY_TYPE_LABELS;
  readonly regionSuggestions = [
    'Joelho', 'Ombro', 'Tornozelo', 'Coluna lombar', 'Coluna cervical',
    'Quadril', 'Cotovelo', 'Punho', 'Mão',
  ];

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private location: Location,
    private recoveryService: RecoveryService,
    private toast: ToastController,
  ) {}

  ngOnInit() {
    this.caseId = this.route.snapshot.paramMap.get('id');
    if (!this.caseId) return;

    this.loading = true;
    this.recoveryService.getCase(this.caseId).subscribe({
      next: c => {
        this.title = c.title;
        this.type = c.type;
        this.bodyRegion = c.bodyRegion ?? '';
        this.eventDate = c.eventDate ?? '';
        this.notes = c.notes ?? '';
        this.loading = false;
      },
      error: () => { this.loading = false; },
    });
  }

  get isEdit(): boolean {
    return this.caseId !== null;
  }

  get eventDateLabel(): string {
    if (this.type === 'SURGERY') return 'Data da cirurgia';
    if (this.type === 'INJURY') return 'Data da lesão';
    return 'Data de início';
  }

  get titlePlaceholder(): string {
    return this.type === 'SURGERY' ? 'Ex.: Reconstrução do LCA' : 'Ex.: Entorse no tornozelo direito';
  }

  get canSave(): boolean {
    return this.title.trim().length > 0 && (!this.eventDate || this.eventDate <= this.maxDate);
  }

  save() {
    if (!this.canSave || this.saving) return;
    this.saving = true;

    const req = {
      title: this.title.trim(),
      type: this.type,
      bodyRegion: this.bodyRegion.trim() || undefined,
      eventDate: this.eventDate || undefined,
      notes: this.notes.trim() || undefined,
    };
    const request$ = this.caseId
      ? this.recoveryService.updateCase(this.caseId, req)
      : this.recoveryService.createCase(req);

    request$.subscribe({
      next: c => {
        if (this.isEdit) {
          this.location.back();
        } else {
          this.router.navigate(['/tabs/home/recovery', c.id], { replaceUrl: true });
        }
      },
      error: async () => {
        this.saving = false;
        const t = await this.toast.create({
          message: 'Não foi possível salvar. Tente novamente.',
          duration: 2500,
          position: 'bottom',
        });
        t.present();
      },
    });
  }

  goBack() {
    this.location.back();
  }
}
