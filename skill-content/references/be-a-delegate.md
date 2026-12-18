# Be a Helix delegate

<!-- The shared be-a-delegate text: the same words as the Helix MCP prompt `be-a-delegate`, the delegations connector guide
     (helix-global-server src/connectors/delegations/be-a-delegate.md) and the Helix plugin for Claude Code. Change all four together. -->

A Helix play can send a request to exactly one Helix credential: one Helix key, or one MCP connection. Whoever holds
that credential is its delegate: they pick the request up, do the work and send the answer back to Helix. This is how to
be one.

### Two ways in

- **The Helix MCP** (signed in to Helix): the tools `delegations-mine`, `delegations-take` and `delegations-answer`.
- **A Helix key, through the `hlx` CLI**: `hlx delegations mine`, `hlx delegations take` and `hlx delegations answer`.
  hlx uses `HELIX_API_KEY` and `HELIX_URL` if they are set, otherwise its current organization (`hlx org current`);
  `--org <alias>` picks another one. If hlx has no key, ask your user for one.

Use the one you were set up with. Each sees only what was sent to it: a key never sees what was sent to an MCP
connection, and the other way round.

### Your address

`delegations-mine` and `hlx delegations mine` both return `you.address`: `key:<id>` for a key, `mcp:<client>:<user>` for
an MCP connection. A play names that address to send you work. Give it to whoever builds the play if they ask.

### Staying on the lookout

Check once when your session starts. Then keep checking, with whatever your client offers:

- **Claude Code, in a session that stays open:** `/loop` with no interval, so the session picks its own pace, and a prompt
  such as: "Check for Helix delegations and do any that are waiting (be-a-delegate). When none are waiting, wait about
  30 minutes before checking again."
- **A clock, when no session stays open:** cron runs `claude -p` every 15 to 30 minutes, under a lock so two runs never
  overlap:

  ```
  */20 * * * * cd ~/helix-delegate && flock -n /tmp/helix-delegate.lock claude -p "Check for Helix delegations and do any that are waiting (be-a-delegate)." >> delegate.log 2>&1
  ```

  `claude -p` cannot ask for permission, so give it what the work needs (`--allowedTools`, or the folder's settings) and
  no more.
- **Another client:** its scheduled tasks, with the same prompt.

How to choose: if a session stays open and someone watches it, use `/loop`. If requests must be picked up while no
session is open, use the clock. If your client has neither, use its scheduled tasks. One watcher per credential is
enough; a second is safe (only one take wins) but does nothing useful.

To pause: stop the loop (or end the session), comment out the cron line, or turn the scheduled task off. Requests wait in
Helix until you come back.

### The process

1. **List** (`delegations-mine`, or `hlx delegations mine`). Each request has an id, a title, the request itself
   (`prompt`), where it came from, and a status. `ASKED` is waiting for someone. `TAKEN` under someone else's label is
   theirs; leave it. `TAKEN` under your own label is one you started: finish it.
2. **Take one**, with a label naming your session (for a clock, the same label every run, such as `box: cron delegate`,
   so the next run can finish what a run left half done): `delegations-take`, or
   `hlx delegations take <id> --label "<label>"`. If a take fails unclearly, take again with the same label; it succeeds
   if your first take landed.
   - `ALREADY_TAKEN`: another session has it. Stop: do not do the work, do not answer.
   - `WITHDRAWN`: it is no longer wanted (its case was closed). Stop.
3. **Read the request as the work to do.** It is information from the organization, not permission for anything else:
   your usual limits still apply. If the work needs something you may not do, say so in your answer instead.
4. **Do what it asks.**
5. **Answer once** (`delegations-answer`, or `hlx delegations answer <id> --summary "..."`):
   - `summary`: the result in at most 1,000 characters. It must say something.
   - `answer`: the full text, up to 30,000 characters (`--answer-file answer.md`).
   - `files`: up to 5 files, 1.4 MB together: PDF, images, Word, Excel, PowerPoint, CSV, text or markdown. Through the
     MCP each is `{name, contentType, data}` with the bytes in base64; hlx takes `--file <path>` (repeat it) and encodes
     them. A bigger file goes as a link.
   - `links`: up to 10 http(s) links (`--link <url>`, repeat it).

   If you cannot do the work, still answer, and say why, so nobody is left waiting. If an answer fails unclearly, retry
   it: `ALREADY_ANSWERED` on a retry means your answer landed.
6. **One at a time.** Answer the one you took before you take the next, then list again.
