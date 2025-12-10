# Contributing to LLM Panel

First off, thank you for your interest in LLM Panel! 

We are currently in a **"Building in Public"** phase. This means the project is active, the codebase is evolving rapidly, and we are sharing our progress with the community.

## Current State of Contribution

Because the core architecture is still undergoing significant changes, **we are not actively seeking code contributions or Pull Requests for major features at this time.**

We want to avoid a situation where you spend hours working on a PR, only for it to conflict with a refactor we are currently pushing.

### How You Can Help

Even without writing code, there are huge ways you can help us improve:

1.  **Bug Reports:** If you find a bug, please open an issue! Be sure to include:
    *   Steps to reproduce.
    *   Expected vs. actual behavior.
    *   Screenshots or error logs if applicable.
2.  **Feature Requests:** We are building this for ourselves, but we want it to be useful for you too. If you have an idea for a tool or a workflow, start a Discussion or an Issue tagged `enhancement`.
3.  **Feedback:** Tell us what you think about this project, its direction, and usability.

## Development Setup

If you want to poke around the code to understand how we implemented this interface:

1.  **Structure:**
    *   `src/editor`: Contains the core Lexical logic.
    *   `src/agent`: Handles the LLM communication.
    *   `src/ipc`: Electron Inter-Process Communication.

2.  **Running:**
    ```bash
    cd app
    npm install
    npm start
    ```

Thank you for following our journey.