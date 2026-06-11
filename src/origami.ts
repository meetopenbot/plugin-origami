const BASE_URL = 'https://origami.chat/api/v2';

export type OrigamiModel = 'origami-lite' | 'origami-max';

export type RunStatus =
  | 'running'
  | 'completed'
  | 'needs_input'
  | 'step_cap_hit'
  | 'incomplete'
  | 'cancelled'
  | 'errored'
  | 'timed_out';

export interface RunSteps {
  completed: number;
  max: number;
}

export interface RunAction {
  type: string;
  tableId: string;
  tableName?: string | null;
  columnName?: string | null;
  leadCount?: number | null;
  count?: number;
}

export interface OrigamiTable {
  id: string;
  name: string;
  leadCount: number;
  url: string;
}

export interface PendingQuestion {
  type: 'single-choice' | 'confirm';
  question: string;
  suggestedAnswers: string[];
  freeformOption: string;
}

export interface OrigamiRun {
  id: string;
  agentId: string;
  status: RunStatus;
  prompt: string;
  model: OrigamiModel;
  steps: RunSteps;
  startedAt: string;
  completedAt?: string | null;
  response?: {
    text?: string | null;
    actions: RunAction[];
    tables: OrigamiTable[];
  } | null;
  todo: {
    pendingQuestions: PendingQuestion[];
    nextActions: Array<{ label: string; type?: string }>;
  };
}

export interface CreateAgentResponse {
  agent: { id: string; name: string };
  run: OrigamiRun;
  workspace: { id: string; name: string };
}

export interface SendRunResponse {
  run: OrigamiRun;
}

export class OrigamiError extends Error {
  constructor(
    message: string,
    readonly code?: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = 'OrigamiError';
  }
}

export class OrigamiClient {
  constructor(private readonly apiKey: string) {}

  private async request<T>(
    path: string,
    init?: RequestInit,
  ): Promise<{ data: T; retryAfter?: number }> {
    const res = await fetch(`${BASE_URL}${path}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
        ...init?.headers,
      },
    });

    const retryAfterHeader = res.headers.get('Retry-After');
    const retryAfter = retryAfterHeader ? Number.parseInt(retryAfterHeader, 10) : undefined;

    const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;

    if (!res.ok) {
      throw new OrigamiError(
        typeof body.error === 'string' ? body.error : res.statusText,
        typeof body.code === 'string' ? body.code : undefined,
        res.status,
      );
    }

    return { data: body as T, retryAfter: Number.isFinite(retryAfter) ? retryAfter : undefined };
  }

  createAgent(
    prompt: string,
    options?: { name?: string; model?: OrigamiModel },
  ): Promise<CreateAgentResponse> {
    return this.request<CreateAgentResponse>('/agents', {
      method: 'POST',
      body: JSON.stringify({ prompt, ...options }),
    }).then(({ data }) => data);
  }

  sendRun(
    agentId: string,
    prompt: string,
    options?: { model?: OrigamiModel; focusTableIds?: string[] },
  ): Promise<SendRunResponse> {
    return this.request<SendRunResponse>(`/agents/${agentId}/runs`, {
      method: 'POST',
      body: JSON.stringify({
        prompt,
        focusTableIds: options?.focusTableIds ?? [],
        ...options,
      }),
    }).then(({ data }) => data);
  }

  getRun(
    agentId: string,
    runId: string,
  ): Promise<{ run: OrigamiRun; retryAfter?: number }> {
    return this.request<OrigamiRun>(`/agents/${agentId}/runs/${runId}`).then(
      ({ data, retryAfter }) => ({ run: data, retryAfter }),
    );
  }
}

export const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
