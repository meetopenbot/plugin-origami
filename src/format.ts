import type { OrigamiRun, RunAction } from './origami.js';

export const formatAction = (action: RunAction): string => {
  const table = action.tableName ? `"${action.tableName}"` : action.tableId;

  switch (action.type) {
    case 'table_created':
      return `Created table ${table}.`;
    case 'column_added':
      return `Added column "${action.columnName ?? 'column'}" to ${table}.`;
    case 'columns_updated':
      return `Updated columns on ${table}.`;
    case 'columns_deleted':
      return `Deleted ${action.count ?? 0} column(s) from ${table}.`;
    case 'leads_added':
      return `Added ${action.leadCount ?? 0} lead(s) to ${table}.`;
    case 'leads_deleted':
      return `Deleted ${action.count ?? 0} lead(s) from ${table}.`;
    case 'leads_restored':
      return `Restored ${action.count ?? 0} lead(s) in ${table}.`;
    case 'columns_restored':
      return `Restored ${action.count ?? 0} column(s) on ${table}.`;
    case 'table_restored':
      return `Restored table ${table}.`;
    default:
      return `${action.type} on ${table}.`;
  }
};

export const formatStepProgress = (run: OrigamiRun): string =>
  `Working… step ${run.steps.completed}/${run.steps.max}.`;

export const formatTerminalRun = (run: OrigamiRun): string => {
  const lines: string[] = [];

  switch (run.status) {
    case 'completed':
      lines.push(run.response?.text?.trim() || 'Run completed.');
      break;
    case 'needs_input':
      lines.push(run.response?.text?.trim() || 'Origami needs your input.');
      for (const q of run.todo.pendingQuestions) {
        lines.push('');
        lines.push(`**${q.question}**`);
        if (q.suggestedAnswers.length > 0) {
          lines.push(q.suggestedAnswers.map((a) => `- ${a}`).join('\n'));
        }
        lines.push(`(${q.freeformOption})`);
      }
      break;
    case 'step_cap_hit':
      lines.push('Origami hit the step limit before finishing. Send a follow-up to continue.');
      if (run.response?.text?.trim()) lines.push('', run.response.text.trim());
      break;
    case 'incomplete':
      lines.push('Origami could not finish this run. Send a follow-up to continue.');
      if (run.response?.text?.trim()) lines.push('', run.response.text.trim());
      break;
    case 'cancelled':
      lines.push('Run cancelled.');
      break;
    case 'errored':
      lines.push('Origami encountered an error.');
      if (run.response?.text?.trim()) lines.push('', run.response.text.trim());
      break;
    case 'timed_out':
      lines.push('Origami timed out before finishing.');
      if (run.response?.text?.trim()) lines.push('', run.response.text.trim());
      break;
    default:
      lines.push(`Run finished with status: ${run.status}.`);
  }

  const tables = run.response?.tables ?? [];
  if (tables.length > 0) {
    lines.push('', '**Tables**');
    for (const table of tables) {
      lines.push(`- [${table.name}](${table.url}) — ${table.leadCount} lead(s)`);
    }
  }

  const nextActions = run.todo.nextActions ?? [];
  if (nextActions.length > 0) {
    lines.push('', '**Suggested next steps**');
    for (const action of nextActions) {
      lines.push(`- ${action.label}`);
    }
  }

  return lines.join('\n');
};
