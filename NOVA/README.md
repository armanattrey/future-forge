# NOVA — Local Autonomous AI Agent & Solar Particle Command Center

> **Platform:** macOS Apple Silicon (Local Ollama + Native Touch ID)  
> **Spend Policy:** Strict **$0.00 Zero-Spend Default** (Cloud subscriptions kept on standby for future use)  
> **Architecture Spec:** [DECISIONS_REGISTER.md](DECISIONS_REGISTER.md)

## Quick Start

### 1. Prerequisites
- **Ollama** running locally on `http://localhost:11434` with at least one pulled model (for example: `ollama pull qwen2.5-coder:7b` for Coding, `ollama pull llama3.2:3b` for Light/Fast, `ollama pull deepseek-r1:8b` for Reasoning).
- **Bun** or **Node.js 22+**.

### 2. Run Locally (Development or Unified Server)
```bash
npm run dev
# Or run unified production server (UI + API on Port 4001):
npm run build && npm start
```

### 3. Free Public HTTPS Server (Cloudflare Tunnel — $0.00, No Account Needed)
Expose your local Mac NOVA server (with full Ollama, Touch ID, and local task access) over a free encrypted HTTPS URL:
```bash
npm run start:public
# Or directly:
./start-nova-public.sh
```

### 4. Build & Test
```bash
npm run build
npm test
```

## Key Features

### 1. Live Talk Agent & Expressive Neural Voice
- **Interactive Voice + Text Companion**: Talk directly to NOVA using live microphone speech recognition and hear natural, expressive neural speech synthesis (`msedge-tts` neural voices like Ava, Andrew, Emma, Brian, Sonia, and Neerja, with automatic offline macOS `say` fallback).
- **Natural Conversational Flow**: Responses are tuned for spoken cadence and stripped of raw markdown syntax before synthesis.

### 2. Real-Time Solar Particle Morphing Visualizer
- **Audio-Reactive Particle Field**: Medium-density solar-silver particles with soft, organic edge diffusion (no harsh borders) that pulse in real time to both your microphone input and NOVA's voice output.
- **Live Shape Morphing**: Say or select any shape to morph the particle cloud in real time:
  - `Circle` (default voice orb), `Triangle`, `Square`, `Star`, `Umbrella`, `Human`, `Male`, and `Female`.
- **Dark-First + True Monochrome Light Theme**: Switch cleanly between deep obsidian dark mode and a monochrome light theme.

### 3. Work-Categorized Ollama Models (Light & Heavy Switching)
- **Light vs. Heavy Mode**: Switch instantly between fast, low-memory (`Light`) models and higher-capacity (`Heavy`) models.
- **Categorized by Work Need**: Installed Ollama models are automatically grouped under **Coding & Engineering**, **Deep Reasoning**, **General & Live Conversation**, **Lightweight & Instant**, **Vision**, and **Embeddings**, with clear descriptions of what each category is built for.
- **Real Ollama Controls**: Load/unload models directly in Ollama (`/api/generate` with `keep_alive`), inspect live VRAM residency (`/api/ps`), and run real 6-metric local inference benchmarks.

### 4. Biometric Gate & Autonomous Local Execution
- **macOS Touch ID / LocalAuthentication**: Unlock low-restriction local execution (shell commands via `run: <cmd>`, workspace file operations, and autonomous multi-step Ollama tasks) using native macOS authentication (`LAContext`).
- **Encrypted Storage & Snapshots**: Credentials are stored in macOS Keychain + AES-256-GCM encrypted `.nova/vault.enc`. Workspace snapshots are encrypted on disk with SHA-256 checksums, restore support, and 30-daily / 12-monthly retention.
- **Cloud AI Standby**: Anthropic, OpenAI, Google Gemini, and Groq adapters remain on standby at `$0.00` until you decide to add API keys in the future.

## Workspaces
1. **Live Talk (`⌘1`)**: Solar Particle visualizer, live voice/text chat, neural voice picker, Light/Heavy switcher, and shape controls.
2. **Development (`⌘2`)**: Recursive workspace file browser, live code editor, Darwin zsh shell, and Git commit log.
3. **Tasks (`⌘3`)**: Multi-step autonomous task runner powered by local Ollama with step outputs and fallback model retries.
4. **Files (`⌘4`)**: 4-tier data classification (`Public`, `Internal`, `Confidential`, `Restricted`) with conservative defaults and AES-256-GCM snapshot archive/restore.
5. **System (`⌘5`)**: Categorized Ollama model manager, 6-metric benchmarks, Standby Cloud AI + Keychain Vault, Integrations, and cryptographic Audit Trail.
