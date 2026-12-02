import { Component } from '@angular/core';
import { Router } from '@angular/router';
import { Location } from '@angular/common';
import { RecoveryService } from '../../core/services/recovery.service';
import { RecoveryCase, RECOVERY_TYPE_LABELS } from '../../core/models';
import { daysSinceLabel, painLevel } from './recovery.utils';

@Component({
  selector: 'app-recovery-list',
  templateUrl: './recovery-list.page.html',
  styleUrls: ['./recovery.scss'],
  standalone: false,
})
export class RecoveryListPage {
  cases: RecoveryCase[] = [];
  loading = true;

  readonly painLevel = painLevel;
  readonly daysSinceLabel = daysSinceLabel;

  constructor(
    private recoveryService: RecoveryService,
    private router: Router,
    private location: Location,
  ) {}

  ionViewWillEnter() {
    this.recoveryService.listCases().subscribe({
      next: cases => {
        this.cases = cases;
        this.loading = false;
      },
      error: () => { this.loading = false; },
    });
  }

  get activeCases(): RecoveryCase[] {
    return this.cases.filter(c => c.status === 'ACTIVE');
  }

  get completedCases(): RecoveryCase[] {
    return this.cases.filter(c => c.status === 'COMPLETED');
  }

  typeLabel(c: RecoveryCase): string {
    return RECOVERY_TYPE_LABELS[c.type];
  }

  openCase(c: RecoveryCase) {
    this.router.navigate(['/tabs/home/recovery', c.id]);
  }

  newCase() {
    this.router.navigate(['/tabs/home/recovery/new']);
  }

  goBack() {
    this.location.back();
  }
}
