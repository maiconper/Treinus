import { Component } from '@angular/core';
import { Router } from '@angular/router';
import { UserService } from '../../../core/services/user.service';
import { FitnessLevel, FitnessGoal } from '../../../core/models';
import { LoadingController, ToastController } from '@ionic/angular';

@Component({
  selector: 'app-onboarding',
  templateUrl: './onboarding.page.html',
  styleUrls: ['./onboarding.page.scss'],
  standalone: false,
})
export class OnboardingPage {
  step = 1; // 1=level, 2=goal, 3=days, 4=body (opcional), 5=ready

  // Passo 4 — dados corporais (opcionais)
  bodyWeightKg: number | null = null;
  heightCm: number | null = null;
  birthDate = '';
  readonly maxBirthDate = new Date().toISOString().slice(0, 10);

  level: FitnessLevel | null = null;
  goal: FitnessGoal | null = null;
  days = [
    { key: 1, label: 'S', selected: false },
    { key: 2, label: 'T', selected: false },
    { key: 3, label: 'Q', selected: false },
    { key: 4, label: 'Q', selected: false },
    { key: 5, label: 'S', selected: false },
    { key: 6, label: 'S', selected: false },
    { key: 0, label: 'D', selected: false },
  ];

  levels = [
    { value: 'BEGINNER' as FitnessLevel, label: 'Iniciante', desc: 'Menos de 1 ano ou voltando depois de pausa', icon: 'leaf-outline' },
    { value: 'INTERMEDIATE' as FitnessLevel, label: 'Intermediário', desc: '1–3 anos, treinando com regularidade', icon: 'flame-outline' },
    { value: 'ADVANCED' as FitnessLevel, label: 'Avançado', desc: 'Mais de 3 anos, domina os movimentos básicos', icon: 'trophy-outline' },
  ];

  goals = [
    { value: 'GAIN_MUSCLE' as FitnessGoal, label: 'Hipertrofia', desc: 'Ganhar massa muscular', icon: 'barbell-outline' },
    { value: 'MAINTAIN' as FitnessGoal, label: 'Força', desc: 'Ficar mais forte', icon: 'fitness-outline' },
    { value: 'LOSE_WEIGHT' as FitnessGoal, label: 'Emagrecimento', desc: 'Perder gordura', icon: 'walk-outline' },
    { value: 'ENDURANCE' as FitnessGoal, label: 'Saúde', desc: 'Qualidade de vida', icon: 'heart-outline' },
  ];

  constructor(
    private userService: UserService,
    private router: Router,
    private loading: LoadingController,
    private toast: ToastController,
  ) {}

  get selectedDaysCount(): number {
    return this.days.filter(d => d.selected).length;
  }

  get daysHint(): string {
    const n = this.selectedDaysCount;
    if (n === 0) return 'Selecione os dias em que você treina.';
    if (n <= 2) return 'bom para treinar o corpo todo em cada sessão.';
    if (n <= 4) return 'bom para dividir o corpo em partes, um grupo muscular por dia.';
    return 'alta frequência: lembre-se de reservar dias para descansar.';
  }

  next() {
    if (this.step < 4) this.step++;
  }

  private toNumber(v: unknown, integer = false): number | undefined {
    if (v === null || v === undefined || v === '') return undefined;
    const n = Number(String(v).replace(',', '.'));
    if (!Number.isFinite(n)) return undefined;
    return integer ? Math.round(n) : n;
  }

  /** Validação leve dos dados opcionais (mesmos limites do back-end). */
  get bodyDataValid(): boolean {
    const w = this.toNumber(this.bodyWeightKg);
    const h = this.toNumber(this.heightCm);
    if (w != null && (w < 20 || w > 400)) return false;
    if (h != null && (h < 50 || h > 300)) return false;
    if (this.birthDate && this.birthDate > this.maxBirthDate) return false;
    return true;
  }

  skipBodyData() {
    this.bodyWeightKg = null;
    this.heightCm = null;
    this.birthDate = '';
    this.finish();
  }

  back() {
    if (this.step > 1) this.step--;
  }

  async finish() {
    const loader = await this.loading.create({ message: 'Configurando seu perfil...' });
    await loader.present();

    this.userService.completeOnboarding({
      fitnessLevel: this.level!,
      goal: this.goal!,
      availableDaysPerWeek: this.selectedDaysCount || 3,
      bodyWeightKg: this.toNumber(this.bodyWeightKg),
      heightCm: this.toNumber(this.heightCm, true),
      birthDate: this.birthDate || undefined,
    }).subscribe({
      next: () => {
        loader.dismiss();
        this.step = 5;
      },
      error: async () => {
        loader.dismiss();
        const t = await this.toast.create({ message: 'Erro ao salvar perfil. Tente novamente.', duration: 3000, color: 'danger' });
        t.present();
      },
    });
  }

  goToApp() {
    this.router.navigate(['/tabs/home']);
  }
}
