import { hasFlag, isHelpRequested } from "../lib/flags.js";
import { DelegationApiError, formatDelegationError, resolveDelegateConfig } from "./http.js";
import { cmdAnswer, cmdMine, cmdTake } from "./commands.js";

/** Flags on `hlx delegations` subcommands that take a value. */
const VALUE_FLAGS = new Set(["--org", "--label", "--summary", "--answer-file", "--file", "--link"]);

/** Positional args, skipping value-taking flags and their values. Exported for tests. */
export function positionals(args: string[]): string[] {
  const result: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg.startsWith("--")) {
      if (VALUE_FLAGS.has(arg)) i++;
      continue;
    }
    result.push(arg);
  }
  return result;
}

/**
 * The value of a flag given at most once, or undefined when it is absent. A flag given with no value, or followed by
 * another flag, is an error: never a silent default (an empty --org would act on the current org) and never the next
 * flag as the value (--summary --file x would send "--file" as the summary). Exported for tests.
 */
export function flagValue(args: string[], flag: string): string | undefined {
  const values = allFlags(args, flag);
  if (values.length > 1) throw new Error(`${flag} is given more than once.`);
  return values[0];
}

/** Every value of a repeatable flag, in order. Exported for tests. */
export function allFlags(args: string[], flag: string): string[] {
  const values: string[] = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] !== flag) continue;
    const value = args[i + 1];
    if (value === undefined || value === "" || value.startsWith("--")) throw new Error(`${flag} needs a value.`);
    values.push(value);
    i++;
  }
  return values;
}

function delegationsUsage(exitCode: number = 1): never {
  const output = exitCode === 0 ? console.log : console.error;
  output(`Usage:
  hlx delegations mine [--all] [--count] [--label <l>]  List the delegations sent to this key, and its address (you.address)
  hlx delegations take <id> --label <label>    "I'm taking this one"; the label names your session
  hlx delegations answer <id> --summary <text> [--answer-file <path>] [--file <path>]... [--link <url>]... [--label <label>]

Common flags:
  --org <id|alias>   Use this configured org's key (default: HELIX_API_KEY + HELIX_URL, then the current org)

A delegation is a request a Helix play sent to exactly this key. Take it, do the work, answer it.
Refusals: ALREADY_TAKEN or WITHDRAWN on a take means stop; ALREADY_ANSWERED on a retried answer means it landed.`);
  process.exit(exitCode);
}

export async function runDelegations(args: string[]): Promise<void> {
  const subcommand = args[0];
  const rest = args.slice(1);

  if (!subcommand || subcommand === "--help" || subcommand === "-h") {
    delegationsUsage(0);
  }

  try {
    switch (subcommand) {
      case "mine": {
        if (isHelpRequested(rest)) {
          console.log(`Usage: hlx delegations mine [--all] [--count [--label <label>]] [--org <id|alias>]

Prints {you: {address, label}, delegations: [...]} as JSON: the open ones (asked or taken), or the last 50 of any status with --all.
--count prints one line instead: "<N> waiting for <key>", N being the ones not yet taken. With --label, N also counts the
ones taken under that label and not answered (a take left half done), and the line says how many of each.`);
          process.exit(0);
        }
        const config = resolveDelegateConfig(flagValue(rest, "--org"));
        console.log(await cmdMine(config, { all: hasFlag(rest, "--all"), count: hasFlag(rest, "--count"), label: flagValue(rest, "--label") }));
        break;
      }

      case "take": {
        if (isHelpRequested(rest)) {
          console.log(`Usage: hlx delegations take <id> --label <label> [--org <id|alias>]

Retrying with the same label succeeds if your take landed. ALREADY_TAKEN or WITHDRAWN: stop, do not do the work.`);
          process.exit(0);
        }
        const [id] = positionals(rest);
        if (!id) {
          console.error("Error: <id> is required. Usage: hlx delegations take <id> --label <label>");
          process.exit(1);
        }
        const config = resolveDelegateConfig(flagValue(rest, "--org"));
        console.log(await cmdTake(config, id, { label: flagValue(rest, "--label") }));
        break;
      }

      case "answer": {
        if (isHelpRequested(rest)) {
          console.log(`Usage: hlx delegations answer <id> --summary <text> [--answer-file <path>] [--file <path>]... [--link <url>]... [--label <label>] [--org <id|alias>]

--summary      the result, at most 1,000 characters
--answer-file  the full answer (text or markdown), up to 30,000 characters
--file         a file to attach (repeat; at most 5, 1.4 MB together; PDF, images, Word, Excel, PowerPoint, CSV, text, markdown)
--link         an http(s) link (repeat; at most 10)
ALREADY_ANSWERED on a retry means your answer landed.`);
          process.exit(0);
        }
        const [id] = positionals(rest);
        const summary = flagValue(rest, "--summary");
        if (!id || summary === undefined) {
          console.error("Error: <id> and --summary are required. Usage: hlx delegations answer <id> --summary <text>");
          process.exit(1);
        }
        const config = resolveDelegateConfig(flagValue(rest, "--org"));
        console.log(
          await cmdAnswer(config, id, {
            summary,
            answerFile: flagValue(rest, "--answer-file"),
            files: allFlags(rest, "--file"),
            links: allFlags(rest, "--link"),
            label: flagValue(rest, "--label"),
          }),
        );
        break;
      }

      default:
        console.error(`Unknown delegations command: ${subcommand}`);
        delegationsUsage();
    }
  } catch (error) {
    if (error instanceof DelegationApiError) {
      console.error(`Error: ${formatDelegationError(error)}`);
    } else {
      console.error(`Error: ${error instanceof Error ? error.message : String(error)}`);
    }
    process.exit(1);
  }
}
