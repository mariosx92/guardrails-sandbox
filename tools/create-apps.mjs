#!/usr/bin/env node
// Creates the sbx writer/reader GitHub Apps via the GitHub App Manifest flow.
// - Local server on 127.0.0.1 only; random `state` per App, single use.
// - The conversion response (pem, client_secret, webhook_secret) stays in memory:
//   the pem is piped via stdin to `gh secret set`, nothing secret is printed or written.
// - After creation the browser goes to the App's install page with this repo preselected;
//   the script then verifies the installation (App JWT, in memory) and prints only
//   repository names and permission names.
// No dependencies. Node >= 18.

import http from "node:http";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { spawn, execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const REPO = "mariosx92/guardrails-sandbox";
const GH = process.env.GH_BIN || "C:\\Program Files\\GitHub CLI\\gh.exe";
const HOST = "127.0.0.1";
const PORT = 8787;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const TIMEOUT_MS = 30 * 60 * 1000;

const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const rand = (n) => crypto.randomBytes(n).toString("hex");
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

function gh(args, stdinData) {
  return new Promise((resolve) => {
    const p = spawn(GH, args, { stdio: [stdinData === undefined ? "ignore" : "pipe", "ignore", "pipe"] });
    let err = "";
    p.stderr.on("data", (d) => (err += d));
    if (stdinData !== undefined) { p.stdin.write(stdinData); p.stdin.end(); }
    p.on("close", (code) => resolve({ code, err: err.slice(0, 300) }));
  });
}
function ghJson(args) {
  return JSON.parse(execFileSync(GH, args, { encoding: "utf8" }));
}
function openBrowser(url) {
  spawn("cmd", ["/c", "start", "", url], { stdio: "ignore", detached: true }).unref();
}

function appJwt(appId, pem) {
  const now = Math.floor(Date.now() / 1000);
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const data = `${b64({ alg: "RS256", typ: "JWT" })}.${b64({ iat: now - 60, exp: now + 540, iss: String(appId) })}`;
  const sig = crypto.sign("RSA-SHA256", Buffer.from(data), pem).toString("base64url");
  return `${data}.${sig}`;
}
async function api(method, url, token, body) {
  const r = await fetch(`https://api.github.com${url}`, {
    method,
    headers: {
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "sbx-create-apps",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  let json = null;
  try { json = await r.json(); } catch { /* empty */ }
  return { status: r.status, json };
}

// ---------- setup ----------
const me = ghJson(["api", "user"]);
const repo = ghJson(["api", `repos/${REPO}`]);
if (repo.visibility !== "public") throw new Error("sandbox repo is not public; STOP");
const suffix = rand(2); // 4 hex chars
const roles = ["writer", "reader"].map((role) => {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, "docs", "apps", `sbx-${role}.manifest.json`), "utf8"));
  manifest.name = `mx92-sbx-${role}-${suffix}`;
  manifest.public = false;
  manifest.hook_attributes = { url: "https://example.invalid/no-webhook", active: false };
  manifest.redirect_url = `http://${HOST}:${PORT}/callback/${role}`;
  manifest.request_oauth_on_install = false;
  manifest.default_events = [];
  return { role, manifest, state: rand(16), used: false, done: null };
});
const R = Object.fromEntries(roles.map((r) => [r.role, r]));

// ---------- per-App processing (secrets in memory only) ----------
async function handleConversion(role, code) {
  const conv = await fetch(`https://api.github.com/app-manifests/${encodeURIComponent(code)}/conversions`, {
    method: "POST",
    headers: { Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "sbx-create-apps" },
  });
  if (conv.status !== 201) throw new Error(`conversion HTTP ${conv.status}`);
  let c = await conv.json();
  const info = { id: c.id, slug: c.slug, owner: c.owner?.login, permissions: c.permissions, html_url: c.html_url };
  let pem = c.pem;
  c = null; // drop client_secret / webhook_secret / client_id references
  const up = role.toUpperCase();
  const s1 = await gh(["secret", "set", `${up}_APP_ID`, "-R", REPO, "--body", String(info.id)]);
  const s2 = await gh(["secret", "set", `${up}_PRIVATE_KEY`, "-R", REPO], pem);
  log(`[${role}] app created: slug=${info.slug} id=${info.id} owner=${info.owner}`);
  log(`[${role}] app permissions: ${JSON.stringify(info.permissions)}`);
  log(`[${role}] gh secret set ${up}_APP_ID -> exit ${s1.code}; ${up}_PRIVATE_KEY -> exit ${s2.code}`);
  if (s1.code !== 0 || s2.code !== 0) log(`[${role}] gh error (no secret content): ${s1.err || s2.err}`);
  R[role].info = info;
  // Keep pem only until the installation is verified, then drop it.
  verifyInstall(role, info, pem).finally(() => { pem = null; });
}

async function verifyInstall(role, info, pem) {
  const deadline = Date.now() + 20 * 60 * 1000;
  log(`[${role}] waiting for installation on ${REPO} ...`);
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 4000));
    const jwt = appJwt(info.id, pem);
    const inst = await api("GET", "/app/installations", jwt);
    if (inst.status !== 200 || !Array.isArray(inst.json) || inst.json.length === 0) continue;
    const i = inst.json[0];
    const tok = await api("POST", `/app/installations/${i.id}/access_tokens`, jwt);
    if (tok.status !== 201) { log(`[${role}] access token HTTP ${tok.status}`); continue; }
    let t = tok.json.token;
    const repos = await api("GET", "/installation/repositories", t);
    await api("DELETE", "/installation/token", t); // revoke immediately
    t = null;
    const names = (repos.json?.repositories || []).map((x) => x.full_name);
    log(`[${role}] installed: installation_id=${i.id} account=${i.account?.login} repository_selection=${i.repository_selection} repos=${JSON.stringify(names)}`);
    log(`[${role}] installation permissions: ${JSON.stringify(i.permissions)}`);
    const ok = i.repository_selection === "selected" && names.length === 1 && names[0] === REPO;
    log(`[${role}] install scope ${ok ? "OK (only sandbox)" : "NOT OK - expected only " + REPO}`);
    R[role].done = { ok, installation_id: i.id, repos: names };
    onRoleDone(role);
    return;
  }
  log(`[${role}] installation not detected within 20 min`);
  R[role].done = { ok: false };
  onRoleDone(role);
}

async function onRoleDone(role) {
  if (role === "writer") {
    log("next: opening browser for the reader App");
    openBrowser(`http://${HOST}:${PORT}/start/reader`);
    return;
  }
  await finish();
}

async function finish() {
  const canary = `sbx-canary-${rand(6)}`;
  const s = await gh(["secret", "set", "DUMMY_SECRET", "-R", REPO], canary);
  log(`DUMMY_SECRET (prefix sbx-canary-) -> exit ${s.code}`);
  const w = R.writer.info, r = R.reader.info;
  if (w && r) {
    for (const [k, v] of [["WRITER_SLUG", w.slug], ["READER_SLUG", r.slug], ["GATE_REVIEWERS", `${r.slug}[bot]`]]) {
      const x = await gh(["variable", "set", k, "-R", REPO, "--body", v]);
      log(`variable ${k}=${v} -> exit ${x.code}`);
    }
  }
  const list = await new Promise((res) => {
    const p = spawn(GH, ["secret", "list", "-R", REPO], { stdio: ["ignore", "pipe", "ignore"] });
    let o = ""; p.stdout.on("data", (d) => (o += d)); p.on("close", () => res(o));
  });
  log("gh secret list (names only):\n" + list.split("\n").map((l) => l.split("\t")[0]).filter(Boolean).join("\n"));
  log(`DONE writer=${JSON.stringify(R.writer.done)} reader=${JSON.stringify(R.reader.done)}`);
  server.close();
  process.exit(0);
}

// ---------- local server ----------
const server = http.createServer(async (req, res) => {
  const u = new URL(req.url, `http://${HOST}:${PORT}`);
  const m = u.pathname.match(/^\/(start|callback)\/(writer|reader)$/);
  if (!m) { res.writeHead(404).end("not found"); return; }
  const [, kind, role] = m;
  const r = R[role];
  if (kind === "start") {
    const action = `https://github.com/settings/apps/new?state=${r.state}`;
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
    res.end(`<!doctype html><meta charset="utf-8"><title>Create ${esc(r.manifest.name)}</title>
<body style="font-family:sans-serif;padding:24px">
<p>Redirecting to GitHub to create <b>${esc(r.manifest.name)}</b> ...</p>
<form id="f" method="post" action="${esc(action)}">
<input type="hidden" name="manifest" value="${esc(JSON.stringify(r.manifest))}">
<button type="submit">Continue to GitHub</button></form>
<script>document.getElementById('f').submit()</script></body>`);
    return;
  }
  // callback
  const code = u.searchParams.get("code");
  const state = u.searchParams.get("state");
  if (!code || state !== r.state || r.used) {
    log(`[${role}] callback rejected (state mismatch or reused)`);
    res.writeHead(400).end("invalid state");
    return;
  }
  r.used = true;
  try {
    await handleConversion(role, code);
    const install = `https://github.com/apps/${encodeURIComponent(r.info.slug)}/installations/new/permissions?suggested_target_id=${me.id}&repository_ids[]=${repo.id}`;
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
    res.end(`<!doctype html><meta charset="utf-8"><meta http-equiv="refresh" content="1;url=${esc(install)}">
<body style="font-family:sans-serif;padding:24px"><p>${esc(r.info.slug)} created, secrets stored. Opening the install page ...</p>
<p><a href="${esc(install)}">Install ${esc(r.info.slug)}</a></p></body>`);
  } catch (e) {
    log(`[${role}] error: ${e.message}`);
    res.writeHead(500).end("conversion failed, see terminal");
  }
});

server.listen(PORT, HOST, () => {
  log(`listening on http://${HOST}:${PORT} (repo ${REPO}, owner id ${me.id}, repo id ${repo.id})`);
  log(`apps: ${roles.map((r) => r.manifest.name).join(", ")}`);
  openBrowser(`http://${HOST}:${PORT}/start/writer`);
});
setTimeout(() => { log("timeout, exiting"); process.exit(1); }, TIMEOUT_MS).unref();
