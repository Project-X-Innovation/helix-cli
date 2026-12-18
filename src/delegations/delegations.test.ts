import { describe, it } from "node:test";
import { strict as assert } from "node:assert";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { delegationsRequest, DelegationApiError, formatDelegationError, resolveDelegateConfig, toDelegationApiError } from "./http.js";
import { answerBody, cmdAnswer, cmdMine, cmdTake, contentTypeOf, countLine, FILES_TOTAL_MAX_BYTES } from "./commands.js";
import { allFlags, flagValue, positionals } from "./index.js";
import { getSkillContentDir } from "../skill/paths.js";

const KEY = { apiKey: "hxi_test", url: "https://helix.example/lab", orgId: "org-1", orgName: "Org" };

type Seen = { url: string; method: string; headers: Record<string, string>; body: unknown };

function fakeFetch(status: number, body: unknown, seen: Seen[] = []) {
  const impl = async (url: string, init: RequestInit) => {
    seen.push({
      url,
      method: String(init.method),
      headers: init.headers as Record<string, string>,
      body: init.body === undefined ? undefined : JSON.parse(String(init.body)),
    });
    return new Response(typeof body === "string" ? body : JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  };
  return { impl, seen };
}

const MINE = {
  you: { address: "key:k-1", label: "key 'box'" },
  delegations: [
    { id: "d-1", status: "ASKED", title: "Count the pallets" },
    { id: "d-2", status: "TAKEN", title: "Check the invoice", takenLabel: "box: cron delegate" },
    { id: "d-4", status: "TAKEN", title: "Price the quote", takenLabel: "laptop" },
    { id: "d-3", status: "ASKED", title: "Find the PO" },
  ],
};

describe("resolveDelegateConfig", () => {
  it("--org names a configured org's key and server", () => {
    const config = resolveDelegateConfig("prod", (o) => (o === "prod" ? { token: "hxi_p", url: "https://x.example/lab/", orgId: "o-p", orgName: "P" } : undefined), () => null);
    assert.deepStrictEqual(config, { apiKey: "hxi_p", url: "https://x.example/lab", orgId: "o-p", orgName: "P" });
  });

  it("an unknown --org is an error, never a fall back to the current org", () => {
    assert.throws(() => resolveDelegateConfig("nope", () => undefined, () => KEY), /No configured org "nope"/);
  });

  it("without --org, the current config (env first, then the current org)", () => {
    assert.strictEqual(resolveDelegateConfig(undefined, () => undefined, () => KEY), KEY);
    assert.throws(() => resolveDelegateConfig(undefined, () => undefined, () => null), /Not authenticated/);
  });
});

describe("delegationsRequest", () => {
  it("calls {url}/api/delegations with the key in X-API-Key and its org", async () => {
    const { impl, seen } = fakeFetch(200, MINE);
    await delegationsRequest(KEY, "GET", "/mine", { query: { include: "all" }, fetchImpl: impl });
    assert.strictEqual(seen[0].url, "https://helix.example/lab/api/delegations/mine?include=all");
    assert.strictEqual(seen[0].method, "GET");
    assert.strictEqual(seen[0].headers["X-API-Key"], "hxi_test");
    assert.strictEqual(seen[0].headers["X-Helix-Org-ID"], "org-1");
    assert.strictEqual(seen[0].headers["Authorization"], undefined);
  });

  it("a refusal carries the server's code and words", async () => {
    const { impl } = fakeFetch(409, { error: "Taken by 'other'. Another session took it; stop.", code: "ALREADY_TAKEN" });
    await assert.rejects(
      () => delegationsRequest(KEY, "POST", "/d-1/take", { body: { label: "me" }, fetchImpl: impl }),
      (error: unknown) => error instanceof DelegationApiError && error.code === "ALREADY_TAKEN" && error.status === 409,
    );
  });
});

describe("toDelegationApiError / formatDelegationError", () => {
  it("reads {error, code}, and falls back to the raw text", () => {
    assert.strictEqual(formatDelegationError(toDelegationApiError(409, '{"error":"It is answered; do nothing.","code":"ALREADY_ANSWERED"}')), "ALREADY_ANSWERED: It is answered; do nothing. (HTTP 409)");
    assert.strictEqual(formatDelegationError(toDelegationApiError(502, "Bad gateway")), "Bad gateway (HTTP 502)");
  });

  it("KEY_ONLY says a Helix key is needed", () => {
    assert.match(formatDelegationError(toDelegationApiError(403, '{"error":"Only the key...","code":"KEY_ONLY"}')), /hlx token add/);
  });
});

describe("hlx delegations mine", () => {
  it("prints the whole result as JSON, open ones by default", async () => {
    const { impl, seen } = fakeFetch(200, MINE);
    const out = await cmdMine(KEY, { fetchImpl: impl });
    assert.deepStrictEqual(JSON.parse(out), MINE);
    assert.ok(seen[0].url.endsWith("/api/delegations/mine"));
  });

  it("--count prints the ones not yet taken, and for which key", async () => {
    const { impl } = fakeFetch(200, MINE);
    assert.strictEqual(await cmdMine(KEY, { count: true, fetchImpl: impl }), "2 waiting for key 'box'");
    assert.strictEqual(countLine({ you: MINE.you, delegations: [] }), "0 waiting for key 'box'");
  });

  it("--count --label also counts the ones taken under that label and not answered, and says so", async () => {
    const { impl } = fakeFetch(200, MINE);
    assert.strictEqual(
      await cmdMine(KEY, { count: true, label: "box: cron delegate", fetchImpl: impl }),
      `3 waiting for key 'box' (2 not taken, 1 taken as "box: cron delegate" and not answered)`,
    );
    // A half-done take alone wakes the watcher: nothing is ASKED, yet the count is 1.
    const halfDone = { you: MINE.you, delegations: [MINE.delegations[1]] };
    assert.strictEqual(countLine(halfDone), "0 waiting for key 'box'");
    assert.match(countLine(halfDone, "box: cron delegate"), /^1 waiting for key 'box' \(0 not taken, 1 taken as/);
    // Another session's take is not this delegate's to finish.
    assert.match(countLine(halfDone, "laptop"), /^0 waiting /);
  });
});

describe("hlx delegations take", () => {
  it("posts the label to /:id/take", async () => {
    const { impl, seen } = fakeFetch(200, { id: "d 1", status: "TAKEN" });
    await cmdTake(KEY, "d 1", { label: "box: delegate", fetchImpl: impl });
    assert.ok(seen[0].url.endsWith("/api/delegations/d%201/take"));
    assert.strictEqual(seen[0].method, "POST");
    assert.deepStrictEqual(seen[0].body, { label: "box: delegate" });
  });
});

describe("hlx delegations answer", () => {
  const files: Record<string, Buffer> = { "/w/answer.md": Buffer.from("The full answer."), "/w/count.csv": Buffer.from("a,b\n1,2\n") };
  const readFile = (path: string) => {
    const content = files[path];
    if (!content) throw new Error(`ENOENT ${path}`);
    return content;
  };

  it("reads the answer file, base64-encodes the files, and sends links and label", async () => {
    const { impl, seen } = fakeFetch(200, { id: "d-1", status: "ANSWERED" });
    await cmdAnswer(KEY, "d-1", { summary: "42 pallets.", answerFile: "/w/answer.md", files: ["/w/count.csv"], links: ["https://x.example/a"], label: "box", fetchImpl: impl, readFile });
    assert.ok(seen[0].url.endsWith("/api/delegations/d-1/answer"));
    assert.deepStrictEqual(seen[0].body, {
      summary: "42 pallets.",
      answer: "The full answer.",
      links: ["https://x.example/a"],
      files: [{ name: "count.csv", contentType: "text/csv", data: Buffer.from("a,b\n1,2\n").toString("base64") }],
      label: "box",
    });
  });

  it("only the summary when that is all there is", () => {
    assert.deepStrictEqual(answerBody({ summary: "Done.", readFile }), { summary: "Done." });
  });

  it("refuses an empty summary, more than 5 files, too many bytes, and a type Helix does not keep, before sending", () => {
    assert.throws(() => answerBody({ summary: "  ", readFile }), /must say something/);
    assert.throws(() => answerBody({ summary: "x", files: ["a.md", "b.md", "c.md", "d.md", "e.md", "f.md"], readFile: () => Buffer.from("x") }), /At most 5 files/);
    assert.throws(() => answerBody({ summary: "x", files: ["big.pdf"], readFile: () => Buffer.alloc(FILES_TOTAL_MAX_BYTES + 1) }), /at most 1400000/);
    assert.throws(() => contentTypeOf("archive.zip"), /as a link/);
    assert.strictEqual(contentTypeOf("Report.PDF"), "application/pdf");
  });
});

describe("argument parsing", () => {
  it("positionals skip value flags; repeatable flags collect every value", () => {
    const args = ["d-1", "--summary", "s", "--file", "a.pdf", "--link", "https://a", "--file", "b.csv", "--org", "prod"];
    assert.deepStrictEqual(positionals(args), ["d-1"]);
    assert.deepStrictEqual(allFlags(args, "--file"), ["a.pdf", "b.csv"]);
    assert.deepStrictEqual(allFlags(args, "--link"), ["https://a"]);
    assert.throws(() => allFlags(["--file"], "--file"), /needs a value/);
  });

  it("a value flag with no value, or with another flag where its value should be, is an error, never a default", () => {
    assert.throws(() => flagValue(["--count", "--org"], "--org"), /--org needs a value/);
    assert.throws(() => flagValue(["--org", ""], "--org"), /--org needs a value/);
    assert.throws(() => flagValue(["d2", "--summary", "--file", "a.txt"], "--summary"), /--summary needs a value/);
    assert.throws(() => flagValue(["d2", "--label", "--org", "p"], "--label"), /--label needs a value/);
    assert.throws(() => flagValue(["--answer-file"], "--answer-file"), /--answer-file needs a value/);
    assert.throws(() => flagValue(["--org", "a", "--org", "b"], "--org"), /more than once/);
    assert.strictEqual(flagValue(["--summary", "Done: 3 pallets"], "--summary"), "Done: 3 pallets");
    assert.strictEqual(flagValue(["--count"], "--org"), undefined);
  });
});

describe("the bundled skill teaches the delegate", () => {
  it("references/be-a-delegate.md exists and SKILL.md links it", () => {
    const dir = getSkillContentDir();
    const reference = join(dir, "references", "be-a-delegate.md");
    assert.ok(existsSync(reference));
    assert.match(readFileSync(reference, "utf8"), /hlx delegations take <id> --label/);
    assert.match(readFileSync(join(dir, "SKILL.md"), "utf8"), /references\/be-a-delegate\.md/);
  });
});
