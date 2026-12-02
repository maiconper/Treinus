import { Component, ElementRef, ViewChild } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { Location } from '@angular/common';
import { ToastController } from '@ionic/angular';
import { AuthService } from '../../core/services/auth.service';
import { RecoveryService } from '../../core/services/recovery.service';
import { RecoveryCase } from '../../core/models';
import { buildReportHtml, buildReportText } from './recovery-report';

/**
 * Relatório para o fisioterapeuta. O documento é gerado como HTML independente e exibido num
 * iframe (pré-visualização = o que vai para o PDF). "Salvar PDF" usa a impressão do sistema.
 */
@Component({
  selector: 'app-recovery-report',
  templateUrl: './report.page.html',
  styleUrls: ['./recovery.scss'],
  standalone: false,
})
export class ReportPage {
  @ViewChild('frame') frameRef?: ElementRef<HTMLIFrameElement>;

  loading = true;
  recoveryCase: RecoveryCase | null = null;

  /** No app nativo (Capacitor) o WebView não tem impressão: só o compartilhamento em texto. */
  readonly canPrint = !(window as any).Capacitor?.isNativePlatform?.();

  private caseId = '';
  private html = '';

  constructor(
    private route: ActivatedRoute,
    private nav: Location,
    private recoveryService: RecoveryService,
    private auth: AuthService,
    private toast: ToastController,
  ) {}

  ionViewWillEnter() {
    this.caseId = this.route.snapshot.paramMap.get('id') ?? '';
    this.recoveryService.getCase(this.caseId).subscribe({
      next: c => {
        this.recoveryCase = c;
        this.html = buildReportHtml(c, this.auth.currentUser?.name ?? null);
        this.loading = false;
        // o iframe só existe depois que loading=false é renderizado
        setTimeout(() => this.renderFrame());
      },
      error: () => { this.loading = false; },
    });
  }

  private renderFrame() {
    const frame = this.frameRef?.nativeElement;
    if (!frame) return;
    frame.onload = () => {
      const doc = frame.contentDocument;
      if (doc) frame.style.height = `${doc.documentElement.scrollHeight + 4}px`;
    };
    // Atribuído direto no elemento (não via binding) porque o sanitizer do Angular removeria
    // <style> e <svg>. O conteúdo do usuário já é escapado em buildReportHtml.
    frame.srcdoc = this.html;
  }

  print() {
    const win = this.frameRef?.nativeElement.contentWindow;
    if (!win) return;
    win.focus();
    win.print();
  }

  async share() {
    if (!this.recoveryCase) return;
    const text = buildReportText(this.recoveryCase);
    const nav = navigator as Navigator & { share?: (d: ShareData) => Promise<void> };
    if (nav.share) {
      try {
        await nav.share({ title: `Recuperação: ${this.recoveryCase.title}`, text });
        return;
      } catch (err) {
        if ((err as DOMException)?.name === 'AbortError') return; // usuário cancelou
      }
    }
    try {
      await navigator.clipboard.writeText(text);
      this.showToast('Resumo copiado. Cole na conversa com o fisioterapeuta.');
    } catch {
      this.showToast('Não foi possível compartilhar neste dispositivo.');
    }
  }

  private async showToast(message: string) {
    const t = await this.toast.create({ message, duration: 2500, position: 'bottom' });
    t.present();
  }

  goBack() {
    this.nav.back();
  }
}
