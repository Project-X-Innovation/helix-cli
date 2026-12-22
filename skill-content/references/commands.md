# hlx Command Reference

Detailed reference for all `hlx` CLI commands, flags, and usage patterns.

## Authentication

The CLI authenticates via one of two methods:

1. **Environment variables** (preferred for CI/automation):
   - `HELIX_API_KEY` — your Helix API key
   - `HELIX_URL` — the Helix server URL

2. **Config file** (interactive use):
   - Run `hlx token add` to configure credentials.
   - Config is stored at `~/.hlx/config.json`.

## hlx login

Authenticate with a Helix server.

Known problem: `hlx login` saves the older single-key config, which the other commands ignore, so they still answer
`Not authenticated`. Use `hlx token add` instead.

```
hlx login <server-url>          Open browser for OAuth login
hlx login --manual              Paste API key manually
```

| Flag | Description |
|------|-------------|
| `--manual` | Skip browser-based OAuth; paste API key directly |

## hlx token add

Add an API token directly without browser-based login.

```
hlx token add --token <key> [--url <server>] [--name <alias>] [--current]
```

| Flag | Required | Description |
|------|----------|-------------|
| `--token` | Yes | The API key (hxi_...) |
| `--url` | Only for the first org | Server URL (defaults to the first configured org's) |
| `--name` | No | Alias for the org entry |
| `--current` | No | Set this org as the active one |

## hlx org

Manage organization context. Multi-org setups use `org switch` to change the active org.

```
hlx org current                  Show active organization
hlx org list                     List all configured orgs (tokens are masked)
hlx org switch <org-id-or-alias> Switch to a different org
```

### hlx org current

Show the active organization's name and ID, and the user the key belongs to.

### hlx org list

List all configured organizations. API tokens are masked in the output.

### hlx org switch

Switch the active organization to a different configured org. Accepts an org ID or the alias set via `--name` on `hlx token add`.

```
hlx org switch <org-id-or-alias>
```

## hlx tickets

Discover, inspect, and manage tickets.

### hlx tickets list

```
hlx tickets list [--search <text>] [--user <email>] [--status <status>] [--status-not-in <s1,s2>] [--archived] [--sprint <id>] [--json]
```

| Flag | Description |
|------|-------------|
| `--search` | Filter tickets by title |
| `--user` | Filter by reporter, by email or name |
| `--status` | Filter by status |
| `--status-not-in` | Exclude tickets with these statuses (comma-separated) |
| `--archived` | Include archived tickets |
| `--sprint` | Filter by sprint ID |
| `--json` | Output as JSON |

### hlx tickets latest

```
hlx tickets latest [--status-not-in <s1,s2>] [--archived] [--sprint <id>]
```

| Flag | Description |
|------|-------------|
| `--status-not-in` | Exclude tickets with these statuses (comma-separated) |
| `--archived` | Include archived tickets |
| `--sprint` | Filter by sprint ID |

### hlx tickets get

```
hlx tickets get <ticket-ref> [--json]
```

| Flag | Description |
|------|-------------|
| `--json` | Output as JSON |

Ticket references accept: internal ID, short ID (e.g. BLD-339), or ticket number (e.g. 339).

### hlx tickets create

```
hlx tickets create --title <title> --description <desc> | --description-file <path> --repos <name1,name2> [--mode <AUTO|BUILD|FIX|RESEARCH|EXECUTE>] [--after <ticket-ref>] [--reference <ref1,ref2>] [--implement-from <ticket-ref>]
```

| Flag | Required | Description |
|------|----------|-------------|
| `--title` | Yes | Ticket title |
| `--description` | One of | Inline description text. Mutually exclusive with `--description-file`. CLI errors if the value resolves to a readable file path. |
| `--description-file` | One of | Path to a file containing the description. Mutually exclusive with `--description`. |
| `--repos` | Yes | Comma-separated repository names, keys, or internal IDs |
| `--mode` | No | Execution mode: `AUTO`, `BUILD`, `FIX`, `RESEARCH`, or `EXECUTE` |
| `--after` | No | Ticket ref for dependency — run after this ticket completes |
| `--reference` | No | Comma-separated ticket refs for cross-references (max 5) |
| `--implement-from` | No | Ticket ref for a research ticket to implement from |

### hlx tickets update-description

```
hlx tickets update-description <ticket-ref> --file <path> | --text <string>
```

| Flag | Required | Description |
|------|----------|-------------|
| `--file` | One of | Path to a file containing the new description |
| `--text` | One of | Inline text for the new description |

Ticket references accept: internal ID, short ID (e.g. BLD-339), or ticket number (e.g. 339).

### hlx tickets rerun

```
hlx tickets rerun <ticket-ref>
```

Ticket references accept: internal ID, short ID (e.g. BLD-339), or ticket number (e.g. 339).

### hlx tickets continue

```
hlx tickets continue <ticket-ref> "continuation context" [--dry-run]
```

| Flag | Description |
|------|-------------|
| `--dry-run` | Preview the continuation payload without starting a run |

Ticket references accept: internal ID, short ID (e.g. BLD-339), or ticket number (e.g. 339).

### hlx tickets artifacts

```
hlx tickets artifacts <ticket-ref> [--run <runId>]
```

| Flag | Description |
|------|-------------|
| `--run` | Specify a particular run ID (defaults to latest run) |

Ticket references accept: internal ID, short ID (e.g. BLD-339), or ticket number (e.g. 339).

### hlx tickets artifact

```
hlx tickets artifact <ticket-ref> --step <stepId> --repo <repoKey> [--run <runId>]
```

| Flag | Required | Description |
|------|----------|-------------|
| `--step` | Yes | Step ID to retrieve the artifact from |
| `--repo` | Yes | Repository key |
| `--run` | No | Specify a particular run ID (defaults to latest run) |

Ticket references accept: internal ID, short ID (e.g. BLD-339), or ticket number (e.g. 339).

### hlx tickets bundle

```
hlx tickets bundle <ticket-ref> --out <dir> [--run <runId>]
```

| Flag | Required | Description |
|------|----------|-------------|
| `--out` | Yes | Output directory for the bundle |
| `--run` | No | Specify a particular run ID (defaults to latest run) |

Ticket references accept: internal ID, short ID (e.g. BLD-339), or ticket number (e.g. 339).

## hlx goals

Create and manage Goals. The server answers `Goals feature is not available.` where the feature is off.

### hlx goals create

```
hlx goals create --title <title> --description <desc> [--repos <name1,name2>] [--max-children <n>] [--require-approval] [--sprint <id>]
```

| Flag | Required | Description |
|------|----------|-------------|
| `--title` | Yes | Goal title |
| `--description` | Yes | Goal description |
| `--repos` | No | Comma-separated repository names, keys, or internal IDs |
| `--max-children` | No | Maximum number of child tickets (a positive integer) |
| `--require-approval` | No | Turn approval mode on |
| `--sprint` | No | Sprint ID |

### hlx goals list

```
hlx goals list [--status <status>] [--limit <n>] [--json]
```

| Flag | Description |
|------|-------------|
| `--status` | Filter by status |
| `--limit` | Maximum number of goals to print (default 20) |
| `--json` | Output as JSON, with full goal IDs (the plain list shortens them) |

### hlx goals get

```
hlx goals get <goalId> [--json]
```

Show the goal's status, latest evaluation, child tickets and roadmap. Goal commands need the full internal ID.

### hlx goals terminate

```
hlx goals terminate <goalId> --verdict <complete|failed>
```

End a goal. `--verdict` is required.

### hlx goals resume

```
hlx goals resume <goalId>
```

## hlx playbook

Run and review compliance checks for playbook rules.

### hlx playbook check

```
hlx playbook check <ruleId> [--json]
```

Start a check and poll it every 5 seconds, for up to 10 minutes. Exits 0 on `PASS`, and 1 on `FAIL`, `ERROR` or a
timeout. With `--json`, progress lines are still printed before the JSON.

### hlx playbook checks

```
hlx playbook checks <ruleId> [--json]
```

List the rule's check history.

## hlx preview

### hlx preview db-url

```
hlx preview db-url <ticket-ref>
```

Print the connection URI of the ticket's latest Neon preview branch to stdout. The URI contains the database
credentials: do not log or share it. Fails if the ticket has no preview database branch.

Ticket references accept: internal ID, short ID (e.g. BLD-339), or ticket number (e.g. 339).

## hlx inspect

Read-only production inspection for databases, logs, and APIs.

### hlx inspect repos

```
hlx inspect repos
```

List all repositories and their available inspection types.

### hlx inspect db

```
hlx inspect db --repo <name> "<sql>"
hlx inspect db --repo <name> --query "<sql>"
hlx inspect db --repo <name> --query-file <path>
```

| Flag | Required | Description |
|------|----------|-------------|
| `--repo` | Yes | Repository name |
| `--query` | No | SQL query string (recommended form) |
| `--query-file` | No | Path to a `.sql` file containing the query |

The first positional argument after `--repo <name>` is treated as the SQL query if `--query` and `--query-file` are not provided.

### hlx inspect logs

```
hlx inspect logs --repo <name> "<query>" [--limit <N>]
```

| Flag | Required | Description |
|------|----------|-------------|
| `--repo` | Yes | Repository name |
| `--limit` | No | Maximum number of log entries to return |

### hlx inspect api

```
hlx inspect api --repo <name> <path>
```

| Flag | Required | Description |
|------|----------|-------------|
| `--repo` | Yes | Repository name |

### SQL Quoting Tips

- **Bash/Zsh**: Use single quotes around the query value.
- **PowerShell 7**: Use single quotes around `--query` value:
  `hlx inspect db --repo my-app --query 'SELECT "Col" FROM "Table" LIMIT 5'`
- **PowerShell 5.1**: Use double quotes with backtick-escaped inner quotes.
- **Any shell**: Use `--query-file` with a `.sql` file to avoid quoting issues entirely.

## hlx connectors

Read org data through the connector gateway (`{server}/api/connect/v1`). All subcommands are read-only — everything outbound is a play.

Auth resolution (all subcommands):

- URL: `--url` flag > `HELIX_CONNECT_URL` env > current org's url from `~/.hlx/config.json`
- Token: `--token` flag > `HELIX_CONNECTOR_TOKEN` env (connector tokens are `hct_...`, minted by an org admin; sandboxes get the env var injected)

| Flag | Description |
|------|-------------|
| `--url` | Gateway server URL |
| `--token` | Connector token (hct_...) |

### hlx connectors list

```
hlx connectors list
```

List the connectors enabled for the org (the gateway's `$connectors` index). Errors with an upgrade hint if the server does not expose `$connectors` yet.

### hlx connectors skill

```
hlx connectors skill <name>
```

Print the connector's SKILL.md (raw markdown) — semantics, gotchas, and usage rules for the connector.

### hlx connectors schema

```
hlx connectors schema <name> [resource]
```

Print the connector's `$schema` as pretty JSON — the whole document, or just one resource's schema when `[resource]` is given.

### hlx connectors read

```
hlx connectors read <name> <resource> [--limit <N>] [--cursor <C>] [--param key=value ...]
hlx connectors read <name> <resource> --id <id>
```

| Flag | Description |
|------|-------------|
| `--limit` | Page size |
| `--cursor` | Opaque cursor from a previous page's `nextCursor` |
| `--param` | Connector-specific query param as `key=value` (repeatable) |
| `--id` | Fetch a single record instead of a page |

Prints one page as `{data: [...], nextCursor?}` — pass `nextCursor` back as `--cursor` for the next page. With `--id`, prints the single record as `{data: {...}}`.

```
hlx connectors read files objects --limit 20 --param prefix=/receipts/
hlx connectors read files objects --id <fileId>
```

Git Bash on Windows: values that start with `/` (like `--param prefix=/receipts/`) get mangled by MSYS path conversion — prefix the command with `MSYS_NO_PATHCONV=1`.

## hlx delegations

Pick up and answer the requests (delegations) a Helix play sent to exactly this key. The server acts for the key the
call is made with; nothing names an address. How to set yourself up as a delegate:
[be-a-delegate.md](be-a-delegate.md).

Auth: `--org <id|alias>` (a configured org's key) > `HELIX_API_KEY` + `HELIX_URL` env > the current org. It must be a
Helix key (`hxi_...`); anything else is refused `KEY_ONLY`.

| Flag | Description |
|------|-------------|
| `--org` | Use this configured org's key |

### hlx delegations mine

```
hlx delegations mine [--all] [--count [--label <label>]]
```

Prints `{you: {address, label}, delegations: [...]}` as JSON: the open ones (asked or taken), or the last 50 of any
status with `--all`. `you.address` (`key:<id>`) is what a play names to send work here.

| Flag | Description |
|------|-------------|
| `--all` | The last 50 of any status, not only the open ones |
| `--count` | Print one line, `<N> waiting for <key>`, N being the ones not yet taken |
| `--label` | With `--count`: also count the ones taken under this label and not answered (a take left half done) |

### hlx delegations take

```
hlx delegations take <id> --label <label>
```

"I'm taking this one." The label names your session; retrying under the same label succeeds if your take landed.
`ALREADY_TAKEN` or `WITHDRAWN`: stop, do not do the work.

| Flag | Description |
|------|-------------|
| `--label` | Who is on it (at most 120 characters), e.g. `box: delegate` |

### hlx delegations answer

```
hlx delegations answer <id> --summary <text> [--answer-file <path>] [--file <path>]... [--link <url>]... [--label <label>]
```

Answers once. Answering an asked one takes it in the same call. `ALREADY_ANSWERED` on a retry means your answer landed.

| Flag | Description |
|------|-------------|
| `--summary` | The result, at most 1,000 characters (required) |
| `--answer-file` | The full answer from a text or markdown file, up to 30,000 characters |
| `--file` | A file to attach (repeat; at most 5, 1.4 MB together; PDF, images, Word, Excel, PowerPoint, CSV, text, markdown); hlx base64-encodes it |
| `--link` | An http(s) link (repeat; at most 10) |
| `--label` | Who answered, as on a take |

## hlx comments

Post and list ticket comments.

### hlx comments list

```
hlx comments list [--ticket <ref>] [--helix-only] [--since <iso-date>] [--json]
```

| Flag | Description |
|------|-------------|
| `--ticket` | Ticket reference. Without it: `HELIX_TICKET_ID`, then the first positional argument |
| `--helix-only` | Show only comments tagged for Helix |
| `--since` | Show comments after this ISO 8601 date |
| `--json` | Output as JSON, with comment IDs |

### hlx comments post

```
hlx comments post [--ticket <ref>] <message>
```

| Flag | Description |
|------|-------------|
| `--ticket` | Ticket reference to post the comment to. Without it: `HELIX_TICKET_ID` |

## hlx library

Browse and interact with library items (published research reports).

### hlx library list

```
hlx library list
```

List all library items with ID, title, status, and date.

### hlx library show

```
hlx library show <ref>
```

Show a report with section headings annotated with `[slug]` and comment summaries.

Item references accept: internal ID, ticket short ID (e.g. RSH-439), or title substring.

### hlx library comments list

```
hlx library comments list <ref> [--section <slug>]
```

| Flag | Description |
|------|-------------|
| `--section` | Filter comments to a specific section (slug or heading text, auto-slugified) |

### hlx library comments post

```
hlx library comments post <ref> --section <slug> --rating <value> [message]
hlx library comments post <ref> --section <slug> --reply-to <commentId> [--rating <value>] [message]
```

| Flag | Required | Description |
|------|----------|-------------|
| `--section` | Yes | Section slug or heading text (auto-slugified) |
| `--rating` | Yes (unless replying) | Rating value: `thumbs-up` (alias `up`), `thumbs-down` (alias `down`), or `love` |
| `--reply-to` | No | Comment ID to reply to (from `comments list` output). When replying, `--rating` becomes optional. |

Rating values: `thumbs-up` (alias `up`), `thumbs-down` (alias `down`), `love`.

## hlx update

Check for and apply CLI updates.

```
hlx update                       Check for updates and apply if available
hlx update --enable-auto         Enable automatic update checks
hlx update --disable-auto        Disable automatic update checks
```

| Flag | Description |
|------|-------------|
| `--enable-auto` | Enable automatic update checks before each command |
| `--disable-auto` | Disable automatic update checks |

## hlx skill

Access the bundled hlx-cli agent skill.

### hlx skill show

```
hlx skill show
```

Print the bundled skill content to stdout.

### hlx skill install

```
hlx skill install [--target <path>] [--for <claude|codex>] [--force]
```

| Flag | Description |
|------|-------------|
| `--target` | Install to `<path>/hlx-cli/`, ignoring auto-detection |
| `--for` | Install for a specific agent: `claude` or `codex` |
| `--force` | Overwrite existing installation |

Install behavior:
- With no flags: auto-detects `~/.claude/skills/` or `~/.codex/skills/`. If exactly one exists, installs there. If both exist, requires `--for`. If neither exists, requires `--target`.
- `--target <path>`: Installs to `<path>/hlx-cli/`.
- `--for claude`: Installs to `~/.claude/skills/hlx-cli/`.
- `--for codex`: Installs to `~/.codex/skills/hlx-cli/`.

## hlx --version

Print the installed CLI version.

```
hlx --version
hlx -v
```
