import {
  HomeExercise,
  PHYSIO_LOCATION_LABELS,
  PHYSIO_MODALITY_LABELS,
  PhysioSession,
  RECOVERY_TYPE_LABELS,
  RecoveryCase,
  RecoveryMetric,
} from '../../core/models';
import {
  adherence,
  addDaysIso,
  daysSince,
  exerciseDose,
  formatIso,
  formatNumber,
  linePoints,
  metricSummary,
  painLevel,
  sessionPain,
  todayIso,
} from './recovery.utils';

/**
 * Relatório do acompanhamento para levar ao fisioterapeuta.
 *
 * Gera um documento HTML completo e independente (tema claro, pensado para impressão/PDF),
 * exibido num iframe na tela do relatório. Todo texto vindo do usuário passa por `esc()`.
 */

const esc = (v: unknown): string =>
  String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const dateBr = (iso: string | null) =>
  iso ? formatIso(iso, { day: '2-digit', month: '2-digit', year: 'numeric' }) : '—';

const PAIN_COLORS: Record<string, string> = { low: '#1b7f5c', mid: '#a86a00', high: '#c0392b' };

function painSpan(p: number | null): string {
  if (p === null || p === undefined) return '—';
  return `<span style="color:${PAIN_COLORS[painLevel(p)!]};font-weight:700">${p}</span>`;
}

/** Sessões em ordem cronológica (a API devolve da mais recente para a mais antiga). */
function chronological(sessions: PhysioSession[]): PhysioSession[] {
  return [...sessions].sort((a, b) => a.performedOn.localeCompare(b.performedOn));
}

function painChartSvg(sessions: PhysioSession[]): string {
  const withPain = chronological(sessions).filter(s => sessionPain(s) !== null);
  if (withPain.length < 2) return '';
  const box = { left: 28, right: 590, top: 12, bottom: 132 };
  const pts = linePoints(withPain.map(s => sessionPain(s)!), box, 0, 10);
  const grid = [0, 5, 10]
    .map(g => {
      const y = box.bottom - (g / 10) * (box.bottom - box.top);
      return `<line x1="${box.left}" x2="${box.right}" y1="${y}" y2="${y}" stroke="#e3e3e3"/>` +
        `<text x="${box.left - 8}" y="${y + 3}" text-anchor="end" font-size="10" fill="#888">${g}</text>`;
    })
    .join('');
  const first = withPain[0].performedOn;
  const last = withPain[withPain.length - 1].performedOn;
  const dots = pts
    .map((p, i) => `<circle cx="${p.x}" cy="${p.y}" r="3.5" fill="${PAIN_COLORS[painLevel(sessionPain(withPain[i]))!]}"/>`)
    .join('');
  return `
    <svg viewBox="0 0 600 152" width="100%" role="img" aria-label="Evolução da dor">
      ${grid}
      <polyline points="${pts.map(p => `${p.x},${p.y}`).join(' ')}" fill="none" stroke="#555" stroke-width="1.5"/>
      ${dots}
      <text x="${box.left}" y="150" font-size="10" fill="#888">${esc(dateBr(first))}</text>
      <text x="${box.right}" y="150" font-size="10" fill="#888" text-anchor="end">${esc(dateBr(last))}</text>
    </svg>`;
}

function metricsTable(metrics: RecoveryMetric[]): string {
  if (metrics.length === 0) return '<p class="muted">Nenhuma medida registrada.</p>';
  const rows = metrics
    .map(m => {
      const s = metricSummary(m);
      const ms = m.measurements;
      const unit = esc(m.unit);
      const first = ms.length ? `${formatNumber(s.first)}${unit}<br><small>${dateBr(ms[0].measuredOn)}</small>` : '—';
      const last = ms.length ? `${formatNumber(s.last)}${unit}<br><small>${dateBr(s.lastDate)}</small>` : '—';
      const change = s.change === null
        ? '—'
        : `<span class="${s.improved === true ? 'good' : s.improved === false ? 'bad' : ''}">` +
          `${s.change > 0 ? '+' : s.change < 0 ? '−' : ''}${formatNumber(Math.abs(s.change))}${unit}</span>`;
      const target = m.targetValue === null
        ? '—'
        : `${formatNumber(m.targetValue)}${unit}<br><small>${s.targetReached ? 'atingida' : s.targetPct !== null ? s.targetPct + '% do caminho' : ''}</small>`;
      return `<tr>
        <td><strong>${esc(m.name)}</strong><br><small>${m.higherIsBetter ? 'maior é melhor' : 'menor é melhor'} · ${ms.length} medição${ms.length !== 1 ? 'ões' : ''}</small></td>
        <td>${first}</td><td>${last}</td><td>${change}</td><td>${target}</td>
      </tr>`;
    })
    .join('');
  return `<table><thead><tr><th>Medida</th><th>Primeira</th><th>Atual</th><th>Variação</th><th>Meta</th></tr></thead><tbody>${rows}</tbody></table>`;
}

function homePlanTable(exercises: HomeExercise[], today: string): string {
  if (exercises.length === 0) return '<p class="muted">Nenhum plano em casa registrado.</p>';
  const rows = exercises
    .map(e => {
      const a30 = adherence([e], 30, today);
      return `<tr>
        <td><strong>${esc(e.name)}</strong>${e.active ? '' : ' <small>(removido do plano)</small>'}
          ${e.notes ? `<br><small>${esc(e.notes)}</small>` : ''}</td>
        <td>${esc(exerciseDose(e)) || '—'}</td>
        <td>${e.timesPerDay}×/dia</td>
        <td>${a30.pct === null ? '—' : a30.pct + '%'}<br><small>${a30.done}/${a30.expected}</small></td>
      </tr>`;
    })
    .join('');
  return `<table><thead><tr><th>Exercício</th><th>Dose</th><th>Frequência</th><th>Adesão (30 dias)</th></tr></thead><tbody>${rows}</tbody></table>`;
}

function sessionsTable(sessions: PhysioSession[]): string {
  if (sessions.length === 0) return '<p class="muted">Nenhuma sessão registrada.</p>';
  const rows = sessions
    .map(s => {
      const pain = s.painBefore !== null || s.painAfter !== null
        ? `${painSpan(s.painBefore)} → ${painSpan(s.painAfter)}`
        : '—';
      const exercises = s.exercises
        .map(e => `${esc(e.name)}${exerciseDose(e) ? ` <small>(${esc(exerciseDose(e))})</small>` : ''}`)
        .join('<br>');
      const modalities = s.modalities.map(m => esc(PHYSIO_MODALITY_LABELS[m])).join(', ');
      return `<tr>
        <td>${dateBr(s.performedOn)}<br><small>${esc(PHYSIO_LOCATION_LABELS[s.location])}${s.durationMinutes ? ` · ${s.durationMinutes} min` : ''}</small></td>
        <td class="nowrap">${pain}</td>
        <td>${exercises || '—'}${modalities ? `<br><small>Recursos: ${modalities}</small>` : ''}
          ${s.notes ? `<br><small class="note">${esc(s.notes)}</small>` : ''}</td>
      </tr>`;
    })
    .join('');
  return `<table><thead><tr><th>Data</th><th>Dor antes → depois</th><th>Exercícios e recursos</th></tr></thead><tbody>${rows}</tbody></table>`;
}

export function buildReportHtml(c: RecoveryCase, patientName: string | null, today = todayIso()): string {
  const sessionsAsc = chronological(c.sessions);
  const withPain = sessionsAsc.filter(s => sessionPain(s) !== null);
  const firstPain = withPain.length ? sessionPain(withPain[0]) : null;
  const lastPain = withPain.length ? sessionPain(withPain[withPain.length - 1]) : null;
  const clinic = c.sessions.filter(s => s.location === 'CLINIC').length;
  const last30 = c.sessions.filter(s => s.performedOn >= addDaysIso(today, -29)).length;
  const activePlan = c.homeExercises.filter(e => e.active);
  const adh7 = adherence(activePlan, 7, today);
  const adh30 = adherence(c.homeExercises, 30, today);
  const days = daysSince(c.eventDate);
  const eventLabel = c.type === 'SURGERY' ? 'Cirurgia' : c.type === 'INJURY' ? 'Lesão' : 'Início';

  const milestones = c.milestones.length
    ? `<ul class="milestones">${c.milestones
        .map(m => `<li class="${m.achievedOn ? 'done' : ''}">${m.achievedOn ? '✓' : '○'} ${esc(m.title)}
          <small>${m.achievedOn ? 'alcançado em ' + dateBr(m.achievedOn) : 'pendente'}</small></li>`)
        .join('')}</ul>`
    : '<p class="muted">Nenhum marco registrado.</p>';

  const chart = painChartSvg(c.sessions);

  return `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Relatório de recuperação — ${esc(c.title)}</title>
<style>
  * { box-sizing: border-box; }
  body { font-family: -apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif; color: #1d1d1f;
         background: #fff; margin: 0; padding: 20px; font-size: 13px; line-height: 1.45; }
  h1 { font-size: 20px; margin: 0 0 2px; }
  h2 { font-size: 13px; text-transform: uppercase; letter-spacing: .06em; color: #555;
       border-bottom: 1px solid #e3e3e3; padding-bottom: 4px; margin: 22px 0 10px; }
  .eyebrow { font-size: 10px; text-transform: uppercase; letter-spacing: .14em; color: #777; margin: 0 0 4px; }
  .sub { color: #555; margin: 0; }
  .muted { color: #888; }
  small { color: #777; font-size: 11px; }
  .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(120px, 1fr)); gap: 8px; }
  .cell { border: 1px solid #e3e3e3; border-radius: 8px; padding: 8px 10px; }
  .cell b { display: block; font-size: 17px; }
  .cell span { font-size: 11px; color: #777; }
  table { width: 100%; border-collapse: collapse; }
  th { text-align: left; font-size: 10px; text-transform: uppercase; letter-spacing: .05em; color: #777;
       border-bottom: 1px solid #ccc; padding: 6px 6px; }
  td { border-bottom: 1px solid #eee; padding: 7px 6px; vertical-align: top; }
  tr { page-break-inside: avoid; }
  .nowrap { white-space: nowrap; }
  .good { color: #1b7f5c; font-weight: 700; }
  .bad { color: #c0392b; font-weight: 700; }
  .note { font-style: italic; }
  .milestones { list-style: none; padding: 0; margin: 0; }
  .milestones li { padding: 4px 0; }
  .milestones li.done { color: #1b7f5c; }
  .milestones li small { margin-left: 6px; }
  .notes { white-space: pre-wrap; border: 1px solid #e3e3e3; border-radius: 8px; padding: 8px 10px; }
  footer { margin-top: 24px; font-size: 10px; color: #999; border-top: 1px solid #eee; padding-top: 8px; }
  @media print { body { padding: 0; } @page { margin: 14mm; } h2 { page-break-after: avoid; } }
</style></head>
<body>
  <p class="eyebrow">Relatório de recuperação funcional</p>
  <h1>${esc(c.title)}</h1>
  <p class="sub">
    ${esc(RECOVERY_TYPE_LABELS[c.type])}${c.bodyRegion ? ' · ' + esc(c.bodyRegion) : ''}
    ${c.eventDate ? ` · ${eventLabel} em ${dateBr(c.eventDate)}${days !== null ? ` (${days} dia${days !== 1 ? 's' : ''})` : ''}` : ''}
  </p>
  <p class="sub">
    ${patientName ? `Paciente: <strong>${esc(patientName)}</strong> · ` : ''}
    ${c.status === 'COMPLETED' ? `Concluído em ${c.endedAt ? esc(new Date(c.endedAt).toLocaleDateString('pt-BR')) : '—'}` : 'Em andamento'}
    · Gerado em ${dateBr(today)}
  </p>

  <h2>Resumo</h2>
  <div class="grid">
    <div class="cell"><b>${c.sessions.length}</b><span>sessões (${clinic} na clínica, ${c.sessions.length - clinic} em casa)</span></div>
    <div class="cell"><b>${last30}</b><span>sessões nos últimos 30 dias</span></div>
    <div class="cell"><b>${firstPain === null ? '—' : `${painSpan(firstPain)} → ${painSpan(lastPain)}`}</b><span>dor: primeira → última (0–10)</span></div>
    <div class="cell"><b>${adh7.pct === null ? '—' : adh7.pct + '%'}</b><span>adesão ao plano em casa, 7 dias${adh30.pct !== null ? ` (30 dias: ${adh30.pct}%)` : ''}</span></div>
    <div class="cell"><b>${c.milestonesAchieved}/${c.milestonesTotal}</b><span>marcos alcançados</span></div>
  </div>

  ${chart ? `<h2>Evolução da dor</h2>${chart}` : ''}

  <h2>Medidas funcionais</h2>
  ${metricsTable(c.metrics)}

  <h2>Marcos</h2>
  ${milestones}

  <h2>Plano de exercícios em casa</h2>
  ${homePlanTable(c.homeExercises, today)}

  <h2>Sessões</h2>
  ${sessionsTable(c.sessions)}

  ${c.notes ? `<h2>Observações</h2><div class="notes">${esc(c.notes)}</div>` : ''}

  <footer>
    Gerado pelo Treinus a partir dos registros do paciente. A dor é autorrelatada (escala 0–10).
    Este relatório não substitui avaliação profissional.
  </footer>
</body></html>`;
}

/** Resumo curto em texto, para compartilhar por mensagem. */
export function buildReportText(c: RecoveryCase, today = todayIso()): string {
  const lines: string[] = [];
  lines.push(`Recuperação: ${c.title}`);
  const head = [RECOVERY_TYPE_LABELS[c.type], c.bodyRegion].filter(Boolean).join(' · ');
  const days = daysSince(c.eventDate);
  lines.push(head + (days !== null ? ` · ${days} dias` : ''));

  const withPain = chronological(c.sessions).filter(s => sessionPain(s) !== null);
  lines.push(`Sessões: ${c.sessions.length}`);
  if (withPain.length) {
    lines.push(`Dor: ${sessionPain(withPain[0])} → ${sessionPain(withPain[withPain.length - 1])} (0–10)`);
  }
  for (const m of c.metrics) {
    const s = metricSummary(m);
    if (s.last === null) continue;
    const change = s.change !== null && s.change !== 0
      ? ` (${s.change > 0 ? '+' : '−'}${formatNumber(Math.abs(s.change))}${m.unit})`
      : '';
    const target = m.targetValue !== null ? `, meta ${formatNumber(m.targetValue)}${m.unit}` : '';
    lines.push(`${m.name}: ${formatNumber(s.last)}${m.unit}${change}${target}`);
  }
  const adh7 = adherence(c.homeExercises.filter(e => e.active), 7, today);
  if (adh7.pct !== null) lines.push(`Plano em casa: ${adh7.pct}% de adesão em 7 dias`);
  if (c.milestones.length) {
    const done = c.milestones.filter(m => m.achievedOn).map(m => m.title);
    lines.push(`Marcos: ${c.milestonesAchieved}/${c.milestonesTotal}${done.length ? ' — ' + done.join(', ') : ''}`);
  }
  return lines.join('\n');
}
