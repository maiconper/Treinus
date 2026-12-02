import { Component } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { Location } from '@angular/common';
import { ActionSheetController, AlertController, ToastController } from '@ionic/angular';
import { RecoveryService } from '../../core/services/recovery.service';
import {
  PhysioExercise,
  PhysioSession,
  PHYSIO_LOCATION_LABELS,
  PHYSIO_MODALITY_LABELS,
} from '../../core/models';
import { formatIso, painLevel } from './recovery.utils';

@Component({
  selector: 'app-physio-detail',
  templateUrl: './physio-detail.page.html',
  styleUrls: ['./recovery.scss'],
  standalone: false,
})
export class PhysioDetailPage {
  session: PhysioSession | null = null;
  loading = true;

  readonly locationLabels = PHYSIO_LOCATION_LABELS;
  readonly modalityLabels = PHYSIO_MODALITY_LABELS;
  readonly painLevel = painLevel;

  private caseId = '';
  private sessionId = '';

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
    this.sessionId = this.route.snapshot.paramMap.get('sessionId') ?? '';
    this.recoveryService.getSession(this.caseId, this.sessionId).subscribe({
      next: s => {
        this.session = s;
        this.loading = false;
      },
      error: () => { this.loading = false; },
    });
  }

  get dateText(): string {
    if (!this.session) return '';
    const text = formatIso(this.session.performedOn, {
      weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
    });
    return text.charAt(0).toUpperCase() + text.slice(1);
  }

  exerciseDetail(e: PhysioExercise): string {
    const parts: string[] = [];
    if (e.sets && e.reps) parts.push(`${e.sets} × ${e.reps}`);
    else if (e.sets) parts.push(`${e.sets} série${e.sets !== 1 ? 's' : ''}`);
    else if (e.reps) parts.push(`${e.reps} reps`);
    if (e.holdSeconds) parts.push(`${e.holdSeconds}s de sustentação`);
    if (e.load) parts.push(e.load);
    return parts.join(' · ');
  }

  async openOptions() {
    const sheet = await this.actionSheet.create({
      buttons: [
        {
          text: 'Editar',
          icon: 'create-outline',
          handler: () => {
            this.router.navigate(['/tabs/home/recovery', this.caseId, 'sessions', this.sessionId, 'edit']);
          },
        },
        { text: 'Excluir', icon: 'trash-outline', role: 'destructive', handler: () => { this.confirmDelete(); } },
        { text: 'Cancelar', role: 'cancel' },
      ],
    });
    await sheet.present();
  }

  private async confirmDelete() {
    const alert = await this.alertCtrl.create({
      header: 'Excluir sessão?',
      message: 'Essa ação não pode ser desfeita.',
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        {
          text: 'Excluir',
          role: 'destructive',
          handler: () => {
            this.recoveryService.deleteSession(this.caseId, this.sessionId).subscribe({
              next: () => this.location.back(),
              error: async () => {
                const t = await this.toast.create({
                  message: 'Não foi possível excluir. Tente novamente.',
                  duration: 2200,
                  position: 'bottom',
                });
                t.present();
              },
            });
          },
        },
      ],
    });
    await alert.present();
  }

  goBack() {
    this.location.back();
  }
}
