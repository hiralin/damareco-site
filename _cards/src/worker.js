// 保存画面のカード（app/sponsor.json と画像・動画）を、GitHub にログインした hiralin だけが書き換えるページ。
// 書き込みはログインした人の権限で行う。ほかの人の鍵では、GitHub が書き込みを断る。
const OWNER = "hiralin", REPO = "hiralin/damareco-site", SITE = "https://damareco.com/", FEED = "app/sponsor.json";
const CLIENT_ID = "Iv23li1MkzOQ0Y0V5gc1";
const DIR = { sponsor: "app/sponsor/", cheer: "app/cheer/" };
const MAX_UPLOAD = 2_800_000; // base64 での長さ。アプリが受け付ける画像は2MBまで
const MAX_VIDEO_UPLOAD = 5_334_000; // 同じく base64 での長さ。アプリが受け付ける動画は4MB（4,000,000バイト）まで

class Fail extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

const json = (body, status = 200, headers = {}) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } });
const cookie = (name, value, age, site) =>
  `__Host-${name}=${value}; Path=/; Secure; HttpOnly; SameSite=${site}; Max-Age=${age}`;
const readCookie = (request, name) =>
  (request.headers.get("Cookie") ?? "").split(/;\s*/).find((c) => c.startsWith(`__Host-${name}=`))?.slice(name.length + 8);
const base64url = (bytes) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const random = () => base64url(crypto.getRandomValues(new Uint8Array(32)));

async function github(token, path, method = "GET", body) {
  const response = await fetch(`https://api.github.com/${path}`, {
    method, body: body && !(body instanceof ArrayBuffer) ? JSON.stringify(body) : body,
    headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "User-Agent": "damareco-cards" },
  });
  if (response.status === 401) throw new Fail(401, "ログインが切れました。もう一度ログインしてください。");
  if (response.status === 403 || response.status === 404) throw new Fail(403, "このサイトを書き換える権限がありません。");
  if (!response.ok) throw new Fail(response.status === 422 ? 409 : 502, response.status === 422
    ? "ほかの場所で変更されました。読み直してから、もう一度お試しください。" : "GitHub が応答しません。少し待ってから、もう一度お試しください。");
  return response.json();
}
const repo = (token, path, method, body) => github(token, `repos/${REPO}/${path}`, method, body);

// --- ログイン

async function login(url) {
  const state = random(), verifier = random();
  const challenge = base64url(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
  const query = new URLSearchParams({ client_id: CLIENT_ID, redirect_uri: `${url.origin}/callback`, state, login: OWNER,
    allow_signup: "false", code_challenge: challenge, code_challenge_method: "S256" });
  return new Response(null, { status: 302, headers: { Location: `https://github.com/login/oauth/authorize?${query}`,
    "Set-Cookie": cookie("flow", `${state}.${verifier}`, 600, "Lax"), "Cache-Control": "no-store" } });
}

async function callback(request, url, env) {
  const [state, verifier] = (readCookie(request, "flow") ?? "").split(".");
  if (!verifier || url.searchParams.get("state") !== state) throw new Fail(400, "ログインの途中で切れました。もう一度ログインしてください。");
  const response = await fetch("https://github.com/login/oauth/access_token", {
    method: "POST", headers: { Accept: "application/json", "Content-Type": "application/json", "User-Agent": "damareco-cards" },
    body: JSON.stringify({ client_id: CLIENT_ID, client_secret: env.GITHUB_CLIENT_SECRET, code: url.searchParams.get("code"),
      redirect_uri: `${url.origin}/callback`, code_verifier: verifier }),
  });
  const { access_token: token, expires_in: age = 28800 } = response.ok ? await response.json() : {};
  if (!token) throw new Fail(400, "ログインできませんでした。もう一度お試しください。");
  if ((await github(token, "user")).login !== OWNER) throw new Fail(403, "このアカウントでは使えません。");
  const headers = new Headers({ Location: "/", "Cache-Control": "no-store" });
  headers.append("Set-Cookie", cookie("session", token, age, "Strict"));
  headers.append("Set-Cookie", cookie("flow", "", 0, "Lax"));
  return new Response(null, { status: 302, headers });
}

// --- カード

async function current(token) {
  const head = (await repo(token, "git/ref/heads/main")).object.sha;
  const tree = (await repo(token, `git/commits/${head}`)).tree.sha;
  const { tree: files } = await repo(token, `git/trees/${tree}?recursive=1`);
  const version = files.find((f) => f.path === FEED)?.sha ?? "";
  let feed = {};
  if (version) {
    const { content } = await repo(token, `git/blobs/${version}`);
    try { feed = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(content.replace(/\s/g, "")), (c) => c.charCodeAt(0)))); }
    catch { throw new Fail(500, `${FEED} の形が崩れていて読めません。`); }
  }
  return { head, tree, version, paths: new Set(files.map((f) => f.path)), sponsors: feed.sponsors ?? [], cheers: feed.cheers ?? [], hidden: feed.hidden ?? [] };
}

// 掲載の期間（日本時間、秒まで）。アプリは、期間のない協賛広告を出さず、形が崩れると一覧全体を読めない
function period(input) {
  const [from, until] = [input.from, input.until].map((time) => String(time ?? ""));
  for (const time of [from, until])
    if (!/^20\d\d-\d\d-\d\dT([01]\d|2[0-3]):[0-5]\d:[0-5]\d\+09:00$/.test(time) || !Date.parse(time.slice(0, 10)) || !new Date(time.slice(0, 10)).toISOString().startsWith(time.slice(0, 10)))
      throw new Fail(400, "掲載の開始と終了を、日付と時刻（例 23:59:59）で入れてください。");
  if (until <= from) throw new Fail(400, "掲載の終了は、開始より後にしてください。");
  return { from, until };
}

// 新しい一覧と、足す・消す画像と動画を決める。新しいものは「blob:<GitHub に置いたファイルの番号>」で受け取る。動画は任意。
// hidden は非表示の応援。アプリは sponsors と cheers だけを読むので、ここに移すと出なくなる
export function change(old, next) {
  const files = (feed, keys = ["image", "video"]) => [...feed.sponsors, ...feed.cheers, ...feed.hidden].flatMap((c) => keys.map((key) => c[key])).filter(Boolean);
  const entries = [];
  const file = (kind, key, type, value, message) => {
    const blob = /^blob:([0-9a-f]{40})$/.exec(value)?.[1];
    if (!blob && !files(old, [key]).includes(value)) throw new Fail(400, message);
    if (!blob) return value;
    const path = `${DIR[kind]}${blob.slice(0, 16)}.${type}`;
    entries.push({ path, mode: "100644", type: "blob", sha: blob });
    return SITE + path;
  };
  const card = (kind) => (input) => {
    const name = String(input?.name ?? "").trim(), link = String(input?.link ?? "").trim();
    if (!name || name.length > 60) throw new Fail(400, "名前を60文字までで入れてください。");
    const url = URL.canParse(link) ? new URL(link) : {};
    if (url.protocol !== "https:" || !/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(url.hostname)) throw new Fail(400, "押したときに開くページは、https:// で始まるものを入れてください。");
    const days = kind === "sponsor" ? period(input) : {};
    const image = file(kind, "image", "jpg", input.image, "画像を選んでください。");
    const video = input.video ? { video: file(kind, "video", "mp4", input.video, "動画を選び直してください。") } : {};
    return { name, image, ...video, link: url.href, ...days };
  };
  if (![next?.sponsors, next?.cheers, next?.hidden].every(Array.isArray)) throw new Fail(400, "カードの一覧が読めません。");
  const feed = { sponsors: next.sponsors.map(card("sponsor")).sort((a, b) => a.from < b.from ? -1 : 1), cheers: next.cheers.map(card("cheer")), hidden: next.hidden.map(card("cheer")) };
  feed.sponsors.forEach((sponsor, i, all) => {
    if (i && sponsor.from < all[i - 1].until) throw new Fail(400, `「${all[i - 1].name}」と「${sponsor.name}」の期間が重なっています。`);
  });
  const kept = new Set(files(feed));
  for (const url of new Set(files(old))) {
    const path = url.startsWith(SITE) ? url.slice(SITE.length) : "";
    if (!kept.has(url) && /^app\/(sponsor|cheer)\/[\w.-]+$/.test(path) && old.paths.has(path))
      entries.push({ path, mode: "100644", type: "blob", sha: null });
  }
  return { feed, entries };
}

async function save(token, request) {
  const old = await current(token), next = await request.json().catch(() => null);
  if (next?.version !== old.version) throw new Fail(409, "ほかの場所で変更されました。読み直してから、もう一度お試しください。");
  const { feed, entries } = change(old, next);
  const { sha: version } = await repo(token, "git/blobs", "POST", { content: JSON.stringify(feed, null, 2) + "\n", encoding: "utf-8" });
  entries.push({ path: FEED, mode: "100644", type: "blob", sha: version });
  const { sha: tree } = await repo(token, "git/trees", "POST", { base_tree: old.tree, tree: entries });
  const { sha } = await repo(token, "git/commits", "POST", { message: "保存画面のカードを変更（管理ページから）", tree, parents: [old.head] });
  await repo(token, "git/refs/heads/main", "PATCH", { sha });
  return { head: sha, version, ...feed }; // 読み直さない。書けた後に、失敗と見えないように
}

const shown = ({ head, version, sponsors, cheers, hidden }) =>
  ({ version, sponsors, cheers, hidden, preview: `https://raw.githubusercontent.com/${REPO}/${head}/` });

async function api(request, url) {
  const token = readCookie(request, "session");
  if (!token) throw new Fail(401, "");
  const route = `${request.method} ${url.pathname}`;
  if (route === "GET /api/cards") return json(shown(await current(token)));
  if (request.headers.get("Origin") !== url.origin) throw new Fail(403, "このページから操作してください。");
  // 画像と動画はほどかず、そのまま GitHub に渡す（無料枠の計算時間に収めるため）
  const upload = async (key, max, message) => {
    if (!(Number(request.headers.get("Content-Length")) <= max)) throw new Fail(413, message);
    return json({ [key]: `blob:${(await repo(token, "git/blobs", "POST", await request.arrayBuffer())).sha}` });
  };
  if (route === "POST /api/image") return upload("image", MAX_UPLOAD, "画像が大きすぎます。");
  if (route === "POST /api/video") return upload("video", MAX_VIDEO_UPLOAD, "動画が大きすぎます。4MBまでにしてください。");
  if (route === "POST /api/cards") return json(shown(await save(token, request)));
  throw new Fail(404, "見つかりません。");
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    try {
      if (url.pathname === "/login") return await login(url);
      if (url.pathname === "/callback") return await callback(request, url, env);
      if (url.pathname.startsWith("/api/")) return await api(request, url);
      return env.ASSETS.fetch(request);
    } catch (error) {
      if (!(error instanceof Fail)) { console.error(error); error = new Fail(500, "うまくいきませんでした。もう一度お試しください。"); }
      if (url.pathname === "/callback")
        return new Response(null, { status: 302, headers: { Location: `/#${error.status}`, "Cache-Control": "no-store" } });
      return json({ error: error.message }, error.status, error.status === 401 ? { "Set-Cookie": cookie("session", "", 0, "Strict") } : {});
    }
  },
};
