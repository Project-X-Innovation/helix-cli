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

Check once when your session starts. After that:

- **Check often:** every 3 minutes while you are not busy.
- **Make an idle check cost nothing.** Best is a background shell watcher that checks every 3 minutes and wakes you only
  when something is waiting, so a quiet night costs you nothing. With a key, the check is `hlx delegations mine --count`
  (it prints "<N> waiting for <key>", and fails if it cannot check). In Claude Code, run this with the Monitor tool; it
  ends, and wakes you, when something is waiting or the check fails:

  ```
  while n=$(hlx delegations mine --count) && [ "${n%% *}" = 0 ]; do sleep 180; done; echo "$n"
  ```

  When it wakes you, do the work (below), then start the watcher again. Through the MCP there is no shell check: fall
  back to `/loop` every 3 minutes with a prompt such as "Check for Helix delegations and do any that are waiting
  (be-a-delegate)." If no session stays open, fall back to a clock: cron every 3 minutes, starting `claude -p` only when
  something is waiting, under a lock so two runs never overlap:

  ```
  */3 * * * * cd ~/helix-delegate && [ "$(hlx delegations mine --count | cut -d' ' -f1)" != 0 ] && flock -n /tmp/helix-delegate.lock claude -p "Check for Helix delegations and do any that are waiting (be-a-delegate)." >> delegate.log 2>&1
  ```

  `claude -p` cannot ask for permission, so give it what the work needs (`--allowedTools`, or the folder's settings) and
  no more. Another client: use its scheduled tasks, with the same prompt.
- **When something is waiting, work through them one at a time until none are left, then go back to watching.**
- **Keep your own session light:** do each request in a fresh subagent where your client has one (in Claude Code, the
  Agent tool), so a long night of requests does not fill your context. Take the request yourself, give the subagent its
  id and the request, and let it do the work and answer; keep only its one-line result.

How to choose: a session that stays open uses the watcher (or `/loop` through the MCP). If requests must be picked up
while no session is open, use the clock. If your client has neither, use its scheduled tasks. One watcher per credential
is enough; a second is safe (only one take wins) but does nothing useful.

To pause: stop the watcher or the loop (or end the session), comment out the cron line, or turn the scheduled task off.
Requests wait in Helix until you come back.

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
6. **One at a time.** Answer the one you took before you take the next, then list again. When none are left, go back
   to watching.
