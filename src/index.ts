import {
  agentOutput,
  definePlugin,
  shouldHandleInvoke,
  type AgentInvokeEvent,
  type PluginHandlerContext,
} from '@meetopenbot/plugin-sdk';
import { formatAction, formatStepProgress, formatTerminalRun } from './format.js';
import {
  OrigamiClient,
  OrigamiError,
  sleep,
  type OrigamiModel,
  type OrigamiRun,
} from './origami.js';
import { persistOrigamiState, readPersistedState } from './state.js';

const ORIGAMI_API_KEY_ENV_VAR = 'ORIGAMI_API_KEY';

export default definePlugin({
  id: 'origami',
  name: 'Origami',
  description: 'Research and enrich leads using Origami agents.',
  configSchema: {
    type: 'object',
    properties: {
      apiKey: {
        type: 'string',
        description: 'Origami API key (Settings → API keys).',
        format: 'password',
      },
      model: {
        type: 'string',
        description: 'Origami model to use.',
        enum: ['origami-lite', 'origami-max'],
        default: 'origami-max',
      },
    },
  },
  factory: (context) => {
    const getCredentials = async () => {
      const config = context.config as { apiKey?: string; model?: OrigamiModel };
      const variables = await context.storage.getVariables();

      const resolve = (key: string, envKey: string) => {
        if (config[key as keyof typeof config]) {
          return config[key as keyof typeof config] as string;
        }
        if (process.env[envKey]) return process.env[envKey] as string;
        const variable = variables[envKey];
        return typeof variable === 'string' ? variable : variable?.value;
      };

      return {
        apiKey: resolve('apiKey', ORIGAMI_API_KEY_ENV_VAR),
        model: (config.model ?? 'origami-max') as OrigamiModel,
      };
    };

    return (builder) => {
      builder.on('agent:invoke', async function* (
        event: AgentInvokeEvent,
        handlerCtx: PluginHandlerContext,
      ) {
        if (!shouldHandleInvoke(event, context.agentId)) return;

        const threadId = event.meta?.threadId ?? handlerCtx.state.threadId;
        const prompt = (event.data.content ?? '').trim();

        if (!prompt) {
          yield agentOutput({
            agentId: context.agentId,
            content:
              'Describe what you want Origami to research or build — for example, "Find 20 SaaS founders in Austin who raised seed in the last 6 months."',
            threadId,
          });
          return;
        }

        const { apiKey, model } = await getCredentials();
        if (!apiKey) {
          yield agentOutput({
            agentId: context.agentId,
            content:
              'Origami API key required. Set `ORIGAMI_API_KEY` in your environment or plugin config (Settings → API keys at origami.chat).',
            threadId,
          });
          return;
        }

        const client = new OrigamiClient(apiKey);
        const persisted = readPersistedState(handlerCtx.state);

        let agentId = persisted.origamiAgentId;
        let run: OrigamiRun;

        try {
          if (agentId) {
            yield agentOutput({
              agentId: context.agentId,
              content: 'Sending follow-up to your Origami agent…',
              threadId,
            });

            const response = await client.sendRun(agentId, prompt, {
              model,
              focusTableIds: persisted.focusTableIds,
            });
            run = response.run;
          } else {
            yield agentOutput({
              agentId: context.agentId,
              content: 'Starting a new Origami agent…',
              threadId,
            });

            const response = await client.createAgent(prompt, { model });
            agentId = response.agent.id;
            run = response.run;

            await persistOrigamiState(handlerCtx.state, context.storage, {
              origamiAgentId: agentId,
            });
          }
        } catch (error) {
          const message =
            error instanceof OrigamiError
              ? `${error.message}${error.code ? ` (${error.code})` : ''}`
              : error instanceof Error
                ? error.message
                : String(error);

          yield agentOutput({
            agentId: context.agentId,
            content: `Could not start Origami run: ${message}`,
            threadId,
          });
          return;
        }

        let lastSteps = -1;
        let lastActionCount = 0;
        let retryAfter = 15;

        while (run.status === 'running') {
          if (run.steps.completed > lastSteps) {
            lastSteps = run.steps.completed;
            yield agentOutput({
              agentId: context.agentId,
              content: formatStepProgress(run),
              threadId,
            });
          }

          const actions = run.response?.actions ?? [];
          if (actions.length > lastActionCount) {
            for (let i = lastActionCount; i < actions.length; i++) {
              yield agentOutput({
                agentId: context.agentId,
                content: formatAction(actions[i]),
                threadId,
              });
            }
            lastActionCount = actions.length;
          }

          await sleep((retryAfter ?? 15) * 1000);

          try {
            const polled = await client.getRun(agentId, run.id);
            run = polled.run;
            retryAfter = polled.retryAfter ?? 15;
          } catch (error) {
            const message =
              error instanceof OrigamiError
                ? `${error.message}${error.code ? ` (${error.code})` : ''}`
                : error instanceof Error
                  ? error.message
                  : String(error);

            yield agentOutput({
              agentId: context.agentId,
              content: `Lost connection while polling Origami: ${message}`,
              threadId,
            });
            return;
          }
        }

        const tableIds = run.response?.tables?.map((table) => table.id) ?? [];
        if (tableIds.length > 0) {
          await persistOrigamiState(handlerCtx.state, context.storage, {
            origamiAgentId: agentId,
            focusTableIds: tableIds,
          });
        }

        yield agentOutput({
          agentId: context.agentId,
          content: formatTerminalRun(run),
          threadId,
        });
      });
    };
  },
});
