import type { AgentRunDetail, PlanStep } from '../../lib/types';

export type StepStatus = 'waiting' | 'running' | 'done' | 'error' | 'approval';

function byTool(step: PlanStep, run: AgentRunDetail): StepStatus {
  const calls = run.steps.filter((s) => s.tool_name === step.tool && s.type === 'tool_call');
  const results = run.steps.filter((s) => s.tool_name === step.tool && s.type === 'tool_result');
  const waiting = run.steps.some(
    (s) =>
      s.type === 'approval_request' &&
      s.tool_name === step.tool &&
      run.pending_actions.some(
        (a) => a.id === s.output?.pending_action_id && a.status === 'pending',
      ),
  );
  if (waiting) return 'approval';
  if (calls.length > results.length) return 'running';
  if (results.length) return results.some((r) => r.status === 'ok') ? 'done' : 'error';
  return 'waiting';
}

/**
 * Status tiap langkah rencana, diturunkan dari langkah yang benar-benar dijalankan.
 * Rencana hasil revisi kadang tidak menyebut tool per langkah; untuk itu status diperkirakan
 * dari urutan (langkah sebelum gerbang persetujuan dianggap selesai).
 */
export function planStatuses(run: AgentRunDetail): StepStatus[] {
  const plan = run.plan ?? [];
  if (run.status === 'completed') return plan.map(() => 'done');
  const toolResults = run.steps.filter((s) => s.type === 'tool_result').length;
  const active = run.status === 'planning' || run.status === 'running';
  return plan.map((step, i) => {
    if (step.tool) return byTool(step, run);
    if (run.status === 'awaiting_approval') return i === plan.length - 1 ? 'approval' : 'done';
    if (!active) return 'waiting';
    return i < toolResults ? 'done' : i === toolResults ? 'running' : 'waiting';
  });
}

/** Ringkasan kemajuan untuk bilah progres di atas hasil run. */
export function progressOf(run: AgentRunDetail) {
  const st = planStatuses(run);
  const done = st.filter((s) => s === 'done').length;
  return { done, total: st.length, statuses: st };
}
