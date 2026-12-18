#!/usr/bin/env node

import { requireConfig, loadConfig } from "./lib/config.js";
import { isHelpRequested } from "./lib/flags.js";
import { runComments } from "./comments/index.js";
import { runInspect } from "./inspect/index.js";
import { runLogin } from "./login.js";
import { runOrg } from "./org/index.js";
import { runToken } from "./token/index.js";
import { runTickets } from "./tickets/index.js";
import { runGoals } from "./goals/index.js";
import { getPackageVersion } from "./update/version.js";
import { runUpdate, checkAutoUpdate } from "./update/index.js";
import { runSkill } from "./skill/index.js";
import { runLibrary } from "./library/index.js";
import { runPreview } from "./preview/index.js";
import { runPlaybook } from "./playbook/index.js";
import { runConnectors } from "./connectors/index.js";
import { runDelegations } from "./delegations/index.js";

const args = process.argv.slice(2);
const command = args[0];

/**
 * Get config, but allow help requests to proceed without authentication.
 * For help-only invocations, provides a stub config so the router can
 * intercept --help before any API calls.
 */
function configOrHelp(subArgs: string[]) {
  if (isHelpRequested(subArgs) || subArgs.length === 0) {
    // Try loading config, but don't fail — help should always work
    const config = loadConfig();
    if (config) return config;
    // Return stub config; the router will exit for help before any API call
    return { apiKey: "", url: "" };
  }
  return requireConfig();
}

function usage(exitCode: number = 1): never {
  const output = exitCode === 0 ? console.log : console.error;
  output(`hlx — Helix CLI workbench

Usage:
  hlx login <server-url>          Authenticate with a Helix server
  hlx login --manual              Paste API key manually
  hlx token add --token <key> [--url <server>] [--name <alias>] [--current]
  hlx org current|list|switch     Manage org context
  hlx tickets list|latest|get     Discover and inspect tickets
  hlx tickets create|rerun|continue  Ticket actions
  hlx tickets artifacts|artifact  Inspect step artifacts
  hlx tickets bundle <id> --out <dir>  Bundle for Codex
  hlx goals create|list|get|terminate  Manage Goals
  hlx playbook check <ruleId>     Trigger a compliance check and poll
  hlx playbook checks <ruleId>    List check history
  hlx connectors list             List connectors enabled for the org
  hlx connectors skill <name>     Print a connector's SKILL.md
  hlx connectors schema <name> [resource]  Print a connector's $schema
  hlx connectors read <name> <resource> [--limit N] [--cursor C] [--id <id>]
  hlx delegations mine [--count]  List requests a Helix play sent to this key
  hlx delegations take <id> --label <label>
  hlx delegations answer <id> --summary <text> [--answer-file f] [--file f]... [--link url]...
  hlx inspect repos               List repositories and inspection types
  hlx inspect db --repo <name> "<sql>"
  hlx inspect logs --repo <name> "<query>"
  hlx inspect api --repo <name> <path>
  hlx comments list [--ticket <id>] [--helix-only] [--since <iso-date>]
  hlx comments post [--ticket <id>] <message>
  hlx preview db-url <ticket-ref>  Print Neon preview branch connection URI
  hlx library list                List library items
  hlx library show <ref>          Show report with section annotations
  hlx library comments list <ref> List section-grouped comments
  hlx library comments post <ref> Post a section rating
  hlx skill show                Print the bundled hlx-cli skill to stdout
  hlx skill install [flags]     Install the skill to an agent's skills directory
  hlx update                    Check for and apply updates from GitHub
  hlx update --enable-auto      Enable automatic update checks
  hlx update --disable-auto     Disable automatic update checks
  hlx --version                 Show version`);

  process.exit(exitCode);
}

// Commands that skip the auto-update check
const SKIP_AUTO_UPDATE = new Set(["--version", "-v", "update", "--help", "-h", "skill"]);

try {
  // Run auto-update check before command dispatch (unless skipped)
  if (!SKIP_AUTO_UPDATE.has(command)) {
    await checkAutoUpdate();
  }

  switch (command) {
    case "login":
      await runLogin(args.slice(1));
      break;

    case "token":
      await runToken(args.slice(1));
      break;

    case "inspect": {
      const config = configOrHelp(args.slice(1));
      await runInspect(config, args.slice(1));
      break;
    }

    case "comments": {
      const config = configOrHelp(args.slice(1));
      await runComments(config, args.slice(1));
      break;
    }

    case "preview": {
      const config = configOrHelp(args.slice(1));
      await runPreview(config, args.slice(1));
      break;
    }

    case "library": {
      const config = configOrHelp(args.slice(1));
      await runLibrary(config, args.slice(1));
      break;
    }

    case "org":
      await runOrg(args.slice(1));
      break;

    case "tickets": {
      const config = configOrHelp(args.slice(1));
      await runTickets(config, args.slice(1));
      break;
    }

    case "goals": {
      const config = configOrHelp(args.slice(1));
      await runGoals(config, args.slice(1));
      break;
    }

    case "playbook": {
      const config = configOrHelp(args.slice(1));
      await runPlaybook(config, args.slice(1));
      break;
    }

    case "connectors":
      // Connector auth is self-contained (--url/--token flags, HELIX_CONNECT_URL /
      // HELIX_CONNECTOR_TOKEN env, org config url fallback) — no hxi_ config required.
      await runConnectors(args.slice(1));
      break;

    case "delegations":
      // The key's own calls (hxi_): --org, else HELIX_API_KEY + HELIX_URL, else the current org.
      await runDelegations(args.slice(1));
      break;

    case "skill":
      runSkill(args.slice(1));
      break;

    case "update":
      await runUpdate(args.slice(1));
      break;

    case "--version":
    case "-v": {
      const version = getPackageVersion();
      console.log(version);
      if (!version.includes("(")) {
        console.error("Run 'hlx update' to refresh install metadata.");
      }
      break;
    }

    case "--help":
    case "-h":
      usage(0);
      break;

    default:
      if (command) console.error(`Unknown command: ${command}`);
      usage();
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}
