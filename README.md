# Origami Agent Plugin

An OpenBot agent plugin that drives [Origami](https://origami.chat) research and enrichment agents via the [v2 Agent API](https://docs.origami.chat/agents/quickstart).

## Features

- Starts a new Origami agent or continues an existing one in the same thread
- Polls run status and streams progress with `agentOutput` on each step
- Surfaces tables, pending questions, and suggested next actions when a run finishes

## Configuration

Provide an Origami API key (paid plan required):

- Plugin config: `apiKey`
- Environment variable: `ORIGAMI_API_KEY`

Optional:

- `model`: `origami-lite` or `origami-max` (default: `origami-max`)

## Development

```bash
npm install
npm run build
```
