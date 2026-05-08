# LLM Panel

**A local-first AI workspace where the editor is the conversation.**

<div align="center">
  <img src="app/public/panel-demo.gif" alt="LLM Panel Demo" width="800"/>
</div>

---

## Why LLM Panel?

We love [Zed](https://zed.dev)'s "Text Thread" — the idea that a conversation is just a text buffer, not a form. We wanted that outside of a coding environment and without Rust.

So we built it. Three goals:

1. **Standalone** — the same workflow as an Electron app, not a plugin
2. **Extensible** — add your own tools with a JSON file and a script
3. **Local-first** — all chats and history live on your machine

---

## Slash Commands

The editor understands `/`. Type it to inject context directly into your conversation — no copy-pasting walls of text.

**Built-in:**

- `/file` — search and embed any file or folder from your worktree
- `/tree` — insert your project's directory structure
- `/skill` — insert a named folder of instructions or context
- `/configuration` — activate a saved model + skills bundle in one step

**Custom — no code required:**

Drop a folder in `commands/` with a `manifest.json` and an executable script. The app discovers it on startup and wraps it as a slash command with an auto-generated form. Your script reads inputs as CLI args and writes to stdout. That's it.

---

## Every Model, Day One

Via **OpenRouter** — when a new model ships, it's available immediately. No waiting for an app update.

Switch models mid-conversation. Use a vision model for images, a reasoning model for logic, a fast model for drafts.

---

## Key Features

- **Text is truth.** The editor buffer is the chat. Badges and file blocks are visual decorations over a raw string — you always have total control.
- **Local storage.** JSON files on disk. No external database, no cloud sync.
- **Image support.** Paste or drop images into the editor. Vision models receive them natively.
- **Custom models.** Add any OpenAI-compatible endpoint alongside OpenRouter models.

---

## Getting Started

```bash
cd llm-panel/app
npm install
npm start
```

---

## Roadmap

- **Git integration** — markdown summaries of current diffs
- **More built-in commands** — the goal is coverage, not just extensibility

---

## Community & Contribution

We're building in public. Not actively seeking code contributions right now, but bug reports and feature requests are very welcome.

See [CONTRIBUTING.md](./CONTRIBUTING.md) for details.

---

## License

[MIT](./LICENSE)
