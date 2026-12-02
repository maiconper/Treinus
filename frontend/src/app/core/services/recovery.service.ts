import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  HomeExercise,
  HomeExerciseEntry,
  PhysioSession,
  PhysioSessionRequest,
  RecoveryCase,
  RecoveryCaseRequest,
  RecoveryCaseStatus,
  RecoveryMeasurementRequest,
  RecoveryMetric,
  RecoveryMetricRequest,
  RecoveryMilestone,
  RecoveryMilestoneRequest,
} from '../models';

@Injectable({ providedIn: 'root' })
export class RecoveryService {
  private url = `${environment.apiUrl}/recovery`;

  constructor(private http: HttpClient) {}

  listCases(status?: RecoveryCaseStatus): Observable<RecoveryCase[]> {
    const params = status ? new HttpParams().set('status', status) : undefined;
    return this.http.get<RecoveryCase[]>(`${this.url}/cases`, { params });
  }

  getCase(id: string): Observable<RecoveryCase> {
    return this.http.get<RecoveryCase>(`${this.url}/cases/${id}`);
  }

  createCase(req: RecoveryCaseRequest): Observable<RecoveryCase> {
    return this.http.post<RecoveryCase>(`${this.url}/cases`, req);
  }

  updateCase(id: string, req: RecoveryCaseRequest): Observable<RecoveryCase> {
    return this.http.put<RecoveryCase>(`${this.url}/cases/${id}`, req);
  }

  completeCase(id: string): Observable<RecoveryCase> {
    return this.http.post<RecoveryCase>(`${this.url}/cases/${id}/complete`, {});
  }

  reopenCase(id: string): Observable<RecoveryCase> {
    return this.http.post<RecoveryCase>(`${this.url}/cases/${id}/reopen`, {});
  }

  deleteCase(id: string): Observable<void> {
    return this.http.delete<void>(`${this.url}/cases/${id}`);
  }

  getSession(caseId: string, sessionId: string): Observable<PhysioSession> {
    return this.http.get<PhysioSession>(`${this.url}/cases/${caseId}/sessions/${sessionId}`);
  }

  addSession(caseId: string, req: PhysioSessionRequest): Observable<PhysioSession> {
    return this.http.post<PhysioSession>(`${this.url}/cases/${caseId}/sessions`, req);
  }

  updateSession(caseId: string, sessionId: string, req: PhysioSessionRequest): Observable<PhysioSession> {
    return this.http.put<PhysioSession>(`${this.url}/cases/${caseId}/sessions/${sessionId}`, req);
  }

  deleteSession(caseId: string, sessionId: string): Observable<void> {
    return this.http.delete<void>(`${this.url}/cases/${caseId}/sessions/${sessionId}`);
  }

  exerciseNames(): Observable<string[]> {
    return this.http.get<string[]>(`${this.url}/exercise-names`);
  }

  // ── Medidas funcionais ──────────────────────────────────────────────────

  addMetric(caseId: string, req: RecoveryMetricRequest): Observable<RecoveryMetric> {
    return this.http.post<RecoveryMetric>(`${this.url}/cases/${caseId}/metrics`, req);
  }

  updateMetric(caseId: string, metricId: string, req: RecoveryMetricRequest): Observable<RecoveryMetric> {
    return this.http.put<RecoveryMetric>(`${this.url}/cases/${caseId}/metrics/${metricId}`, req);
  }

  deleteMetric(caseId: string, metricId: string): Observable<void> {
    return this.http.delete<void>(`${this.url}/cases/${caseId}/metrics/${metricId}`);
  }

  addMeasurement(caseId: string, metricId: string, req: RecoveryMeasurementRequest): Observable<RecoveryMetric> {
    return this.http.post<RecoveryMetric>(`${this.url}/cases/${caseId}/metrics/${metricId}/measurements`, req);
  }

  deleteMeasurement(caseId: string, metricId: string, measurementId: string): Observable<void> {
    return this.http.delete<void>(
      `${this.url}/cases/${caseId}/metrics/${metricId}/measurements/${measurementId}`,
    );
  }

  // ── Marcos ──────────────────────────────────────────────────────────────

  addMilestone(caseId: string, req: RecoveryMilestoneRequest): Observable<RecoveryMilestone> {
    return this.http.post<RecoveryMilestone>(`${this.url}/cases/${caseId}/milestones`, req);
  }

  updateMilestone(caseId: string, milestoneId: string, req: RecoveryMilestoneRequest): Observable<RecoveryMilestone> {
    return this.http.put<RecoveryMilestone>(`${this.url}/cases/${caseId}/milestones/${milestoneId}`, req);
  }

  deleteMilestone(caseId: string, milestoneId: string): Observable<void> {
    return this.http.delete<void>(`${this.url}/cases/${caseId}/milestones/${milestoneId}`);
  }

  // ── Plano em casa ───────────────────────────────────────────────────────

  replaceHomePlan(caseId: string, exercises: HomeExerciseEntry[]): Observable<HomeExercise[]> {
    return this.http.put<HomeExercise[]>(`${this.url}/cases/${caseId}/home-plan`, { exercises });
  }

  logHomeExercise(caseId: string, exerciseId: string, performedOn: string): Observable<HomeExercise> {
    return this.http.post<HomeExercise>(
      `${this.url}/cases/${caseId}/home-exercises/${exerciseId}/logs`,
      { performedOn },
    );
  }

  undoHomeExerciseLog(caseId: string, exerciseId: string, date: string): Observable<HomeExercise> {
    const params = new HttpParams().set('date', date);
    return this.http.delete<HomeExercise>(
      `${this.url}/cases/${caseId}/home-exercises/${exerciseId}/logs`,
      { params },
    );
  }
}
