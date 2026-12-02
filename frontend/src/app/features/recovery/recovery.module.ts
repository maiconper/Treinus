import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IonicModule } from '@ionic/angular';
import { RouterModule } from '@angular/router';
import { IconComponent } from '../../shared/icon/icon.component';
import { RecoveryListPage } from './recovery-list.page';
import { CaseFormPage } from './case-form.page';
import { CaseDetailPage } from './case-detail.page';
import { PhysioFormPage } from './physio-form.page';
import { PhysioDetailPage } from './physio-detail.page';
import { HomePlanPage } from './home-plan.page';
import { MetricFormPage } from './metric-form.page';
import { MetricDetailPage } from './metric-detail.page';
import { ReportPage } from './report.page';

@NgModule({
  imports: [
    CommonModule,
    FormsModule,
    IonicModule,
    IconComponent,
    RouterModule.forChild([
      { path: '', component: RecoveryListPage },
      { path: 'new', component: CaseFormPage },
      { path: ':id', component: CaseDetailPage },
      { path: ':id/edit', component: CaseFormPage },
      { path: ':id/sessions/new', component: PhysioFormPage },
      { path: ':id/sessions/:sessionId', component: PhysioDetailPage },
      { path: ':id/sessions/:sessionId/edit', component: PhysioFormPage },
      { path: ':id/home-plan', component: HomePlanPage },
      { path: ':id/metrics/new', component: MetricFormPage },
      { path: ':id/metrics/:metricId', component: MetricDetailPage },
      { path: ':id/metrics/:metricId/edit', component: MetricFormPage },
      { path: ':id/report', component: ReportPage },
    ]),
  ],
  declarations: [
    RecoveryListPage,
    CaseFormPage,
    CaseDetailPage,
    PhysioFormPage,
    PhysioDetailPage,
    HomePlanPage,
    MetricFormPage,
    MetricDetailPage,
    ReportPage,
  ],
})
export class RecoveryModule {}
