# LLM Panel

**LLM Panel** is a customizable, local-first AI workspace where text is the single source of truth, designed to give people total control over their chat context.

<div align="center">
  <img src="app/public/panel-demo.gif" alt="LLM Panel Demo" width="800"/>
</div>

---

## Why LLM Panel?

We love the [Zed IDE](https://zed.dev) and its "Text Thread" approach to AI interaction. However, we often found ourselves needing that specific workflow outside of a coding environment, or simply preferring a different IDE while missing Zed's AI interface.

Since Zed is written in Rust, contributing custom tools or extensions can be a high barrier to entry for us. So we developed **LLM Panel** and focused on three main goals:
1.  **Decoupling the Chat:** Bringing the experience to a standalone Electron app.
2.  **Simplifying Extensibility:** Allowing users to add custom tools via simple JSON configuration.
3.  **Local-First:** All chats, prompts, and history are stored locally on your machine.

---

## The Power of Commands

The core strength of LLM Panel lies in its **Slash Commands**. They allow you to surgically inject context into your conversation without copy-pasting massive blocks of text.

### Built-in Commands
We provide essential commands out of the box to manage your workspace context:

*   `/file`: Instantly reference and embed specific files into the context.
*   `/tree`: Visualize and include your project's directory structure.
*   There are many more to come.

### Custom Commands
You are not limited to what we provide. LLM Panel allows you to define **Custom Commands** using simple JSON configuration.

If you have a script, a CLI tool, or a specific workflow, you can wrap it in a command. This makes the editor infinitely extensible without needing to touch the application's source code.

---

## Instant Access to SOTA Models

We don't just support "various providers". We leverage **OpenRouter** to give you immediate access to every major model in the world.

*   **Day-One Availability:** When a new model is released (e.g., the latest **DeepSeek**, **Claude**, or **GPT**), you don't have to wait for an app update. If it's on OpenRouter, it's in LLM Panel immediately.
*   **Model Agnostic:** Switch between models mid-conversation to compare results or utilize specific strengths (e.g., using a vision model for images and a reasoning model for logic).

---

## Key Features

-   **"Text is Truth" Philosophy:** The UI (badges, file blocks) is merely a visual layer over a raw string. You have total control over the text buffer.
-   **Local Storage:** Complete privacy. Your data never leaves your machine unless you explicitly send it to an LLM provider.
-   **JSON-Based Tooling:** Add your own tools/scripts easily.

---

## Getting Started

### Installation

To run the project locally in development mode:

```bash
cd llm-panel/app

npm install
npm start
```

---

## Roadmap

We have released a first simple version, but we are actively developing new features:

- **PDF Support:** Interpret PDF files directly in markdown.
- **Image Support:** Paste images into the editor for vision-model interpretation.
- **Git Integration:** Markdown summaries of current git diffs.
- **Advanced Tooling:** Expanded JSON configuration options for external tools.

Our goal is to provide as many commands as possible, while still allowing you to bring your own tools.

---

## Community & Contribution

We are currently **Building in Public**.

While we are not actively seeking code contributions at this exact moment, we highly value feedback, bug reports, and feature requests.

Please see [CONTRIBUTING.md](./CONTRIBUTING.md) for more details on how to get involved.

---

## License

[MIT](./LICENSE)