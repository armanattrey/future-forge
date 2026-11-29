# NOVA — Complete Choices and Decisions Register

> **System:** NOVA Autonomous AI System & Command Center  
> **Target Platform:** macOS Local Runtime & Managed Cloud Hybrid  
> **Status:** Ratified Architectural Baseline  
> **Version:** 1.0.0  

---

## Executive Summary

This register serves as the authoritative, binding architectural decisions record (ADR) and specification baseline for **NOVA**. It codifies 124 explicit architectural, security, operational, model execution, integration, and UI/UX decisions across 8 core operational domains.

```mermaid
flowchart TD
    subgraph UI ["Interface & Command Center (Decisions 97-124)"]
        DarkMonochrome["Dark-First Monochrome UI\nSubtle Silver Accents & Restrained Glow"]
        Workspace["Customizable Workspace\nProfiles: Dev, Research, Productivity, File & Sys"]
    end

    subgraph Core ["Core Engine & Orchestration"]
        Auth["Biometric / Passkey / Keychain\n(Decisions 9-18)"]
        RecoveryEngine["Intelligent Recovery & Checkpoints\n(Decisions 89-96)"]
        Classifier["Automated 4-Tier Data Classifier\n(Decisions 19-26)"]
    end

    subgraph Integration ["Integration & Plugin Hub (Decisions 64-88)"]
        Hub["Centralized Integration Hub"]
        Sandbox["Process Isolation & Sandboxing\nCapability-based Grants"]
    end

    subgraph Models ["Dual AI Model Subsystems"]
        CloudAI["Cloud AI Providers (Decisions 27-42)\nMulti-Provider | Zero-Spend Default\nPer-Task Approval for Paid APIs"]
        LocalAI["Local AI Models (Decisions 43-63)\nAdaptive Quality-First Multi-Model\nDynamic VRAM/RAM Offloading"]
    end

    subgraph Infra ["Hybrid Infrastructure (Decisions 1-8)"]
        LocalMac["Local Mac Runtime\nClient-Side E2EE"]
        CloudManaged["Managed Cloud\nContinuous Sync & 30d/12m Snapshots"]
    end

    UI --> Core
    Core --> Integration
    Core --> Models
    Core --> Infra
```

---

## 1. Hosting and Infrastructure

| # | Domain Decision | Specification & Architectural Policy |
|---|---|---|
| **1** | **Hosting Architecture** | **Hybrid hosting.** Combines the privacy, low-latency, and hardware acceleration of a local workstation with the elastic compute and persistent redundancy of cloud services. |
| **2** | **Cloud Infrastructure** | **Managed cloud.** High-reliability managed services for encrypted backup synchronization, remote compute burst capabilities, and coordination. |
| **3** | **Local Infrastructure** | **Local Mac runtime.** Native macOS application runtime optimized for Apple Silicon (Metal Performance Shaders, Unified Memory, Apple Neural Engine). |
| **4** | **Deployment Approach** | **Cloud and local components work together.** Asynchronous mesh where local Mac retains primary control while the cloud acts as an encrypted collaborator. |
| **5** | **Data Synchronization** | **Selective hybrid synchronization.** User-specified and rule-driven synchronization rather than indiscriminate mirroring. |
| **6** | **Synchronization Permissions** | **Granular custom permissions.** Matrix-based authorization evaluated per folder, application, agent, and data classification. |
| **7** | **Backup Strategy** | **Continuous protection plus daily snapshots.** Real-time journaled differential protection combined with immutable point-in-time daily snapshots. |
| **8** | **Backup Retention** | **30 daily snapshots and 12 monthly snapshots.** Strict retention policy to guarantee recovery while pruning expired archives. |

---

## 2. Authentication and Account Recovery

| # | Domain Decision | Specification & Architectural Policy |
|---|---|---|
| **9** | **Primary Authentication** | **Biometric / passkey authentication.** Touch ID / Apple Passkeys / FIDO2 WebAuthn as the primary local gatekeeper. |
| **10** | **Account Recovery** | **Recovery key plus trusted device.** Dual-factor disaster recovery utilizing an offline high-entropy recovery key paired with a verified secondary hardware device. |
| **11** | **Integration Authentication** | **OAuth wherever officially supported.** PKCE-secured OAuth 2.0 / OpenID Connect flows; never capture direct credentials when federated auth is viable. |
| **12** | **Manual Authentication** | **API-key entry when OAuth is unavailable or unsuitable.** Clean, masked input channels with immediate hardware keychain offload. |
| **13** | **Credential Storage** | **Encrypted macOS Keychain storage.** Zero plain-text credentials on disk; all tokens, keys, and secrets reside in the secure OS-level keychain (`kSecClassGenericPassword`). |
| **14** | **Password Handling** | **Avoid storing account passwords.** No storing of plaintext or reversible user account passwords in application state. |
| **15** | **Permission Scopes** | **Minimum required scopes.** Principle of least privilege enforced on all third-party connector tokens. |
| **16** | **Consent Explanations** | **Explain requested permissions before authorization.** Plain-language security impact breakdown presented prior to firing auth modals. |
| **17** | **Revocation** | **Independent permission revocation.** Revoke individual scopes or provider access without breaking unrelated system subsystems. |
| **18** | **Provider Controls** | **Separate controls for each cloud provider.** Isolated connection states, token caches, and permission toggles for each external vendor. |

---

## 3. Encryption and Data Protection

| # | Domain Decision | Specification & Architectural Policy |
|---|---|---|
| **19** | **Encryption Architecture** | **Client-side end-to-end encryption (E2EE).** Sensitive stored and synchronized payloads are encrypted locally before leaving the Mac (AES-256-GCM / ChaCha20-Poly1305) with user-derived keys. |
| **20** | **Data Classification** | **Four distinct tiers:**<br>1. `Public`<br>2. `Internal`<br>3. `Confidential`<br>4. `Restricted` |
| **21** | **Automatic Classification** | **Automatic data classification engine.** Heuristic and embedding-driven inspection to label incoming context, files, and outputs. |
| **22** | **Classification Defaults** | **Conservative defaults.** Unclassified or ambiguous inputs default to the highest applicable security classification (`Restricted` or `Confidential`). |
| **23** | **Synchronization Controls** | **Multi-dimensional sync permissions.** Enforced across four vectors: `Folder` × `Application` × `Agent` × `Classification Tier`. |
| **24** | **Cloud Data Sharing** | **Provider-level authorization.** Explicit provider-level authorization configured, with exact treatment of `Restricted`/`Confidential` payloads gated on policy rules. |
| **25** | **Data-Sharing Transparency** | **Exact per-task data previews.** Displays the exact payload, prompt snippet, or file slice being transmitted before network egress. |
| **26** | **Reusable Approvals** | **Allowed for explicitly defined low-risk categories.** Low-risk, non-sensitive operations can bypass repeated prompts once safe-listed. |

---

## 4. Cloud AI Providers

| # | Domain Decision | Specification & Architectural Policy |
|---|---|---|
| **27** | **Provider Architecture** | **Multi-provider architecture.** Agnostic to single vendors; supports Anthropic, OpenAI, Google Gemini, Groq, Mistral, and custom endpoints. |
| **28** | **Provider Integration** | **Interchangeable adapters.** Unified interface abstraction decoupling orchestration logic from provider-specific APIs. |
| **29** | **Provider Selection** | **Dynamic multi-criteria routing.** Real-time routing based on task capability requirements, privacy tier, round-trip latency, and cost. |
| **30** | **Default Spending** | **Zero-spend baseline.** System starts in strict $0.00 mode; no credit consumption by default. |
| **31** | **Free Services** | **Prefer free tiers and existing authorized access.** Prioritizes rate-limited free tiers, local compute, and pre-existing allowances. |
| **32** | **Paid API Calls** | **Never make paid calls without explicit per-task approval.** Strict modal gate with estimated cost preview prior to firing billable endpoints. |
| **33** | **Provider Authentication** | **OAuth where officially supported.** Use provider authorization flows where native. |
| **34** | **API-Key Handling** | **Manual entry when necessary.** Secured input dialogs storing straight to the Keychain. |
| **35** | **Credential Security** | **Encrypted storage in macOS Keychain.** Provider API secrets never touch `.env` or plaintext configuration files. |
| **36** | **Provider Isolation** | **Independent provider controls.** Enable/disable, inspect, or cycle keys per provider independently. |
| **37** | **Cloud Fallback** | **Intelligent fallback engine.** Gracefully cascades through candidate providers upon failure or degradation. |
| **38** | **Outage Handling** | **Automated anomaly detection.** Immediate detection of HTTP 429 (rate limits), 503 (outages), network timeouts, and model degradations. |
| **39** | **Fallback Selection** | **Compare authorized alternatives.** Dynamically ranks next-best providers based on live authorized tokens and capability match. |
| **40** | **Local-First Fallback** | **Prefer local models when practical.** If cloud is unavailable or denied, route to compatible local LLMs before failing. |
| **41** | **Paid Fallback** | **Explicit approval required.** Cascading to a paid fallback tier requires interactive confirmation. |
| **42** | **New Permissions** | **Pre-authorization required.** Any fallback requiring ungranted scopes or new access must prompt before use. |

---

## 5. Local AI Models

| # | Domain Decision | Specification & Architectural Policy |
|---|---|---|
| **43** | **Model Architecture** | **Multi-model architecture.** Coordinated ensemble of specialized local models rather than a monolithic catch-all model. |
| **44** | **Primary Model** | **General-purpose model.** High-capacity primary model balancing instruction-following, conversation, and orchestration. |
| **45** | **Specialized Models** | **Domain-optimized models:** Dedicated weights for `Coding`, `Reasoning / Math`, `Vision`, `Embeddings`, and `Lightweight / Fast Tool-Use`. |
| **46** | **Model Loading** | **Adaptive model loading.** Smart memory manager monitoring Unified Memory (UMA) and thermal envelopes. |
| **47** | **Primary Model Availability** | **Keep ready when resources permit.** Primary orchestrator stays resident in VRAM/RAM when system pressure allows. |
| **48** | **Specialist Models** | **Load on demand.** Specialized models are dynamically loaded into memory upon task dispatch. |
| **49** | **Idle Models** | **Unload automatically.** Aggressive LRU garbage collection unloads inactive models after configurable timeout to free memory. |
| **50** | **Resource Management** | **Prioritize active tasks.** Throttles background workloads when foreground interactive tasks require compute. |
| **51** | **Model Quality** | **Adaptive quality-first selection.** Prioritizes output correctness and reasoning depth over raw generation speed. |
| **52** | **Complex Tasks** | **Stronger models.** Automatically routes complex planning, architectural design, and deep debugging to high-parameter models. |
| **53** | **Routine Tasks** | **Faster models.** Routes summarization, triage, classification, and simple conversions to fast quantized models. |
| **54** | **Model Evaluation** | **Automatic benchmark suite.** Built-in local harness validating weights upon installation. |
| **55** | **Benchmark Metrics** | **6 core dimensions:** Reasoning, Coding, Instruction Following, Latency (TTFT & tokens/sec), Memory Footprint, and Output Reliability. |
| **56** | **Model Updates** | **Test in isolation.** New model revisions are benchmarked in sandbox before replacing active checkpoints. |
| **57** | **Version Comparisons** | **Display benchmark differences.** Visual delta reports comparing old vs. new model capability prior to adoption. |
| **58** | **Model Replacement** | **Ask before replacing established models.** Explicit approval required before demoting or replacing a trusted model default. |
| **59** | **Model Sources** | **Verified multi-source registry.** Curated catalog referencing signed model sources. |
| **60** | **Repository Sources** | **Hugging Face and official publisher repositories.** Only pulls from verified official namespaces and authenticated endpoints. |
| **61** | **Integrity Checks** | **Signature and SHA-256 hash verification.** Downloads are verified against published hashes before execution. |
| **62** | **License Checks** | **Strict license compliance.** Automated validation of weights licenses (Apache 2.0, MIT, Llama Community, etc.). |
| **63** | **Unclear Licenses** | **Block until resolved and approved.** Non-commercial or ambiguous model licenses are quarantined until explicit approval. |

---

## 6. Integrations and Plugins

| # | Domain Decision | Specification & Architectural Policy |
|---|---|---|
| **64** | **Integration Management** | **Centralized Integration Hub.** Single-pane-of-glass dashboard for all active bridges, third-party connectors, and agents. |
| **65** | **Connector Architecture** | **Native connectors.** High-performance native bindings rather than fragile scrapers or generic wrappers. |
| **66** | **Connection Monitoring** | **Connection health monitoring.** Continuous pinging, heartbeat checks, and latency telemetry for all integrated services. |
| **67** | **Permission Management** | **Granular permissions.** Fine-grained access toggles down to individual read/write endpoints and resource types. |
| **68** | **Activity Monitoring** | **Integration activity history.** Immutable audit log capturing timestamped inbound and outbound calls. |
| **69** | **Plugin Management** | **Centralized plugin management.** Unified lifecycle manager (discovery, installation, updates, retirement). |
| **70** | **Plugin Verification** | **Automatic inspection and assessment.** Static code analysis, dependency auditing, and manifest parsing prior to install. |
| **71** | **Plugin Installation** | **User approval required.** No background or silent installations; manual sign-off required. |
| **72** | **Permission Grants** | **User approval required.** All capability declarations must be confirmed during setup. |
| **73** | **Plugin Updates** | **Automatically install verified low-risk updates.** Safe minor/patch releases pass automated verification and apply silently. |
| **74** | **Major Updates** | **Require approval.** Major version bumps or breaking changes require human authorization. |
| **75** | **Permission Changes** | **Require approval.** Any plugin update requesting broader access must be re-consented. |
| **76** | **Rollback** | **Maintain rollback capability.** One-click restoration of prior plugin versions and configuration states. |
| **77** | **Plugin Isolation** | **Strict sandboxing.** Execution confined to secure OS and runtime sandboxes. |
| **78** | **Process Isolation** | **Separate processes.** Plugins run in separate processes with IPC; crash in plugin cannot crash NOVA core. |
| **79** | **Filesystem Access** | **Restricted.** Plugins have scoped directory access only (designated scratch or explicit user pickers). |
| **80** | **Network Access** | **Restricted.** Domain-allowlisted outbound sockets; no raw socket opening or wildcard external calls. |
| **81** | **Resource Management** | **Resource limits.** Strict CPU, memory, and thread quotas enforced per plugin process. |
| **82** | **Permission Architecture** | **Capability-based permissions.** System dispenses unforgeable capability tokens rather than ambient permissions. |
| **83** | **Runtime Monitoring** | **Continuous monitoring.** Real-time supervision of memory consumption, syscall anomalies, and execution timeouts. |
| **84** | **Expired Connections** | **Pause affected operations.** Automatically halts dependent task graphs when auth tokens expire. |
| **85** | **Token Recovery** | **Attempt safe token refresh.** Executes automatic OAuth refresh token exchange without interrupting flow. |
| **86** | **Reauthorization** | **Notify user when needed.** Proactive notification if manual re-authentication or 2FA challenge is required. |
| **87** | **Task Continuity** | **Preserve checkpoints.** Suspended tasks serialize their state into encrypted storage. |
| **88** | **Reconnection** | **Resume eligible tasks after reconnection.** Restores in-flight state and resumes task execution once credentials refresh. |

---

## 7. Error Handling and Recovery

| # | Domain Decision | Specification & Architectural Policy |
|---|---|---|
| **89** | **Recovery Architecture** | **Intelligent recovery engine.** Self-healing orchestration loop designed to prevent work loss and isolate failures. |
| **90** | **Progress Preservation** | **Save task checkpoints.** State machines persist discrete checkpoints at every sub-agent decision node. |
| **91** | **Failure Diagnosis** | **Diagnose before retrying.** Classifies errors (transient network, rate limit, syntax, context limit, logic failure) before acting. |
| **92** | **Retry Strategy** | **Retry with backoff.** Exponential backoff with randomized jitter for transient failure recovery. |
| **93** | **Model Recovery** | **Switch compatible models when appropriate.** Automatically routes prompt to an equivalent fallback model if the primary stalls. |
| **94** | **Agent Recovery** | **Switch compatible agents when appropriate.** Substitutes specialized sub-agents if one encounters an unrecoverable failure. |
| **95** | **Escalation** | **Ask user when recovery is unsafe or unsuccessful.** Fails safe and presents contextual options rather than infinite looping. |
| **96** | **Security Boundary** | **Recovery must never bypass permission boundaries.** Self-healing routines are strictly forbidden from relaxing security constraints. |

---

## 8. Interface and Visual Identity

| # | Domain Decision | Specification & Architectural Policy |
|---|---|---|
| **97** | **Overall Design** | **Premium futuristic command center.** High-polish, precision engineering aesthetic suited for power users and orchestrators. |
| **98** | **Interface Style** | **Dark-first.** Native OLED/deep charcoal tones optimized for focus and visual comfort. |
| **99** | **Primary Palette** | **Monochrome.** Deep blacks, pitch graphite, crisp white typography, and nuanced grayscale gradients. |
| **100** | **Accent Colour** | **Subtle silver.** Muted metallic chrome/silver highlights (`#E2E8F0` / `#94A3B8`) providing sophisticated contrast without neon clutter. |
| **101** | **Typography** | **Refined typography.** Clean geometric sans-serif for UI hierarchy paired with high-legibility monospace for telemetry and code. |
| **102** | **Visual Effects** | **Restrained glow.** Precise, subtle luminescent edge highlights and focus halos that convey operational state without distraction. |
| **103** | **Panels** | **Clean professional panels.** Precision border bevels, translucent glassmorphism overlays (subtle backdrop blur), and crisp separation. |
| **104** | **Theme Options** | **Dark and light.** Dedicated light mode counterpart maintaining the same monochrome silver-accented discipline. |
| **105** | **Theme Switching** | **Scheduled switching.** Configurable time-based automatic shifting between dark and light themes. |
| **106** | **macOS Appearance** | **Automatic appearance synchronization.** Follows macOS system-wide Dark/Light mode transitions in real-time. |
| **107** | **Motion** | **Subtle premium motion.** Physics-based spring animations with micro-durations (120–240ms) for high tactile responsiveness. |
| **108** | **Transitions** | **Smooth transitions.** Cohesive cross-fade and shared-element transitions between views and modals. |
| **109** | **Agent Indicators** | **Agent activity indicators.** Live subtle visual pulses signaling agent thought, streaming, and tool execution. |
| **110** | **Panel Animations** | **Restrained panel animations.** Smooth layout rearrangement without jarring layout shifts or frame drops. |
| **111** | **Micro-Interactions** | **Subtle micro-interactions.** Tactile hover states, micro-haptics (where supported), and immediate visual feedback on controls. |
| **112** | **Information Density** | **Balanced adaptive density.** Scales visual content based on active viewport size and user task context. |
| **113** | **Default Information** | **Clean overview.** High-signal summary cards showing key statuses, active agents, and top-level tasks. |
| **114** | **Technical Information** | **Expandable details.** Deep inspector drawers revealing raw logs, ASTs, token stats, and network telemetry on demand. |
| **115** | **Customization** | **Customizable panel density.** Quick toggles between Compact, Standard, and Spacious information packing. |
| **116** | **Workspace** | **Fully customizable workspace.** Modular grid allowing personalized arrangement of panels and instruments. |
| **117** | **Panel Movement** | **Drag-and-drop.** Fluid drag reordering with snapping grid guides. |
| **118** | **Panel Sizing** | **Resizable.** Intuitive dual-axis resizing handles with minimum constraint bounds. |
| **119** | **Panel Visibility** | **Hide and pin.** Quick toggle to collapse panels to ribbons or pin them to stay floating. |
| **120** | **Layouts** | **Save layouts and restore defaults.** Persisted layout presets with instant factory reset capabilities. |
| **121** | **Workspace Profiles** | **Dedicated profiles.** Preset arrangements tuned to specific modes of work. |
| **122** | **Context Suggestions** | **Automatic workspace suggestions.** Intelligent prompts suggesting optimal layouts based on active workloads. |
| **123** | **Profile Switching** | **Manual switching.** Quick-switcher keyboard shortcuts (`Cmd+1..5`) and command palette toggling. |
| **124** | **Example Profiles** | **5 Core Profiles:**<br>1. **Development:** Code editor, terminal, AST inspector, Git graph.<br>2. **Research:** Web browser, citation tree, knowledge graph, markdown scratchpad.<br>3. **Productivity:** Daily task queue, calendar integration, note stream, quick actions.<br>4. **File Management:** Local directory browser, E2EE sync status, cloud bucket manager.<br>5. **System Management:** Model VRAM/RAM monitor, API spend tracker, agent diagnostics, audit log. |

---

## Technical Architecture Blueprint

```
┌────────────────────────────────────────────────────────────────────────┐
│                        NOVA COMMAND CENTER UI                          │
│     Monochrome Dark-First · Subtle Silver Accent · Restrained Glow     │
│   [Dev Profile] [Research Profile] [Productivity] [Files] [System]    │
├───────────────────────────────────┬────────────────────────────────────┤
│         ORCHESTRATION CORE        │        SECURITY & IDENTITY         │
│  - Task DAG Planner & Dispatcher  │  - Biometric / Passkey / WebAuthn  │
│  - Checkpoint Engine (Resumption) │  - macOS Keychain (Zero Plaintext) │
│  - Self-Healing & Diagnostic Loop │  - 4-Tier Data Classifier          │
│  - Context Window Manager         │  - E2EE Engine (AES-256-GCM)       │
├───────────────────────────────────┼────────────────────────────────────┤
│         INTEGRATIONS & HUB        │         DUAL-MODEL INFERENCE       │
│  - Centralized Plugin Manager     │  - Cloud Router (Zero-Spend Base)  │
│  - Sandboxed Process Workers      │    * Anthropic / OpenAI / Gemini   │
│  - Granular Capability Tokens     │    * Per-Task Cost Previews        │
│  - Native Connectors & Health Mon │  - Local Metal/MPS Model Engine    │
│  - Auto-Refresh & Expired Pauses  │    * Primary Orchestrator          │
│                                   │    * Dynamic Specialist Offload    │
├───────────────────────────────────┴────────────────────────────────────┤
│                     HYBRID STORAGE & BACKUP FABRIC                     │
│   Local Mac Storage (Priority) <── Selective E2EE ──> Managed Cloud    │
│   Snapshots: Continuous Journal + 30 Daily Snaps + 12 Monthly Snaps    │
└────────────────────────────────────────────────────────────────────────┘
```

---

*Document recorded and validated against user architecture requirements.*
