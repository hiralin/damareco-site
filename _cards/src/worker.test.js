import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import worker, { change } from "./worker.js";

const ORIGIN = "https://cards.damareco.com", SITE = "https://damareco.com/";
const image = (path) => SITE + path, sha = (c) => c.repeat(40);
let feed, version, head, calls, user;

// GitHub のまね。呼ばれた道と中身を calls に残す
beforeEach(() => {
  feed = { sponsors: [{ name: "S", image: image("app/sponsor/s.jpg"), link: "https://s.example/", from: "2027-01-01T00:00:00+09:00", until: "2027-01-31T23:59:59+09:00" }],
    cheers: [{ name: "A", image: image("app/cheer/a.jpg"), link: "https://a.example/" }], hidden: [] };
  version = sha("1"); head = sha("2"); calls = []; user = "hiralin";
  globalThis.fetch = async (url, { method = "GET", body, headers } = {}) => {
    const path = String(url).replace("https://api.github.com/repos/hiralin/damareco-site/", "");
    if (headers.Authorization === "Bearer expired") return new Response("{}", { status: 401 });
    const sent = body && JSON.parse(typeof body === "string" ? body : new TextDecoder().decode(body));
    calls.push([method, path, sent]);
    if (path.endsWith("/login/oauth/access_token")) return Response.json({ access_token: "token", expires_in: 28800 });
    if (path === "https://api.github.com/user") return Response.json({ login: user });
    if (path === "git/ref/heads/main") return Response.json({ object: { sha: head } });
    if (path === `git/commits/${head}`) return Response.json({ sha: head, tree: { sha: sha("3") } });
    if (path === `git/trees/${sha("3")}?recursive=1`) return Response.json({ sha: sha("3"), tree: [{ path: "app/sponsor.json", sha: version },
      { path: "app/sponsor/s.jpg", sha: sha("4") }, { path: "app/cheer/a.jpg", sha: sha("5") }] });
    if (path.startsWith("git/blobs/")) return Response.json({ content: Buffer.from(JSON.stringify(feed)).toString("base64") });
    return Response.json({ sha: sha("9") });
  };
});
const send = (path, { method = "GET", cookie = "__Host-session=token", origin = ORIGIN, body } = {}) => {
  const text = body && JSON.stringify(body);
  return worker.fetch(new Request(ORIGIN + path, { method, body: text,
    headers: { Cookie: cookie, Origin: origin, ...(text && { "Content-Length": String(text.length) }) } }), {
    GITHUB_CLIENT_SECRET: "secret", ASSETS: { fetch: async () => new Response("page") } });
};
const old = () => ({ ...feed, paths: new Set(["app/sponsor/s.jpg", "app/cheer/a.jpg"]) });

test("ログインは、始めた本人のブラウザで、hiralin のときだけ通る", async () => {
  const start = await send("/login", { cookie: "" });
  const flow = start.headers.get("Set-Cookie").split(";")[0], state = new URL(start.headers.get("Location")).searchParams.get("state");
  const back = (cookie, s = state) => send(`/callback?code=c&state=${s}`, { cookie });
  const ok = await back(flow);
  assert.equal(ok.headers.get("Location"), "/");
  assert.match(ok.headers.getSetCookie()[0], /^__Host-session=token; .*Secure; HttpOnly; SameSite=Strict; Max-Age=28800$/);
  for (const bad of [await back(""), await back(flow, "other")]) {
    assert.equal(bad.headers.get("Location"), "/#400");
    assert.equal(bad.headers.get("Set-Cookie"), null);
  }
  user = "someone";
  const other = await back(flow);
  assert.equal(other.headers.get("Location"), "/#403");
  assert.equal(other.headers.get("Set-Cookie"), null);
});

test("ログインしていない・切れた・ほかのサイトからの書き込みは断る", async () => {
  const body = { version, ...feed };
  assert.equal((await send("/api/cards", { cookie: "" })).status, 401);
  assert.equal((await send("/api/cards", { cookie: "__Host-session=expired" })).status, 401);
  assert.equal((await send("/api/cards", { method: "POST", origin: "https://evil.example", body })).status, 403);
  assert.ok(calls.every(([method]) => method === "GET"));
});

test("公開すると、main の先頭に1つだけ積む", async () => {
  const body = { version, sponsors: [], cheers: feed.cheers, hidden: [] };
  const response = await send("/api/cards", { method: "POST", body });
  assert.deepEqual(await response.json(), { version: sha("9"), sponsors: [], cheers: feed.cheers, hidden: [],
    preview: `https://raw.githubusercontent.com/hiralin/damareco-site/${sha("9")}/` });
  const [blob, tree, commit, ref, ...rest] = calls.filter(([method]) => method !== "GET");
  assert.deepEqual(JSON.parse(blob[2].content), { sponsors: [], cheers: feed.cheers, hidden: [] });
  assert.equal(tree[2].base_tree, sha("3"));
  assert.deepEqual(tree[2].tree.map((e) => [e.path, e.sha]), [["app/sponsor/s.jpg", null], ["app/sponsor.json", sha("9")]]);
  assert.deepEqual(commit[2].parents, [head]);
  assert.deepEqual(ref, ["PATCH", "git/refs/heads/main", { sha: sha("9") }]);
  assert.deepEqual(rest, []);
  assert.equal(calls.at(-1), ref); // 書けた後は、GitHub を読み直さない
});

test("開いた後にほかで変わっていたら、書き込まない", async () => {
  const response = await send("/api/cards", { method: "POST", body: { version: sha("0"), ...feed } });
  assert.equal(response.status, 409);
  assert.ok(calls.every(([method]) => method === "GET"));
});

test("新しい画像を足し、使わなくなった画像を消す", () => {
  const { feed: next, entries } = change(old(), { sponsors: [{ ...feed.sponsors[0], image: `blob:${sha("a")}` }], cheers: feed.cheers, hidden: [] });
  assert.equal(next.sponsors[0].image, image(`app/sponsor/${"a".repeat(16)}.jpg`));
  assert.equal(entries.find((e) => e.path === `app/sponsor/${"a".repeat(16)}.jpg`).sha, sha("a"));
  assert.equal(entries.find((e) => e.path === "app/sponsor/s.jpg").sha, null);
  assert.ok(!entries.some((e) => e.path === "app/cheer/a.jpg"));
});

test("非表示にした応援は、画像ごと残り、アプリが読む欄から外れる", () => {
  const { sponsors, cheers } = feed, hide = change(old(), { sponsors, cheers: [], hidden: cheers });
  assert.deepEqual(hide, { feed: { sponsors, cheers: [], hidden: cheers }, entries: [] });
  const back = { ...old(), ...hide.feed };
  assert.deepEqual(change(back, { sponsors, cheers, hidden: [] }), { feed: { sponsors, cheers, hidden: [] }, entries: [] });
  assert.deepEqual(change(back, { sponsors, cheers: [], hidden: [] }).entries.map((e) => [e.path, e.sha]), [["app/cheer/a.jpg", null]]);
});

test("アプリに出せないカードは受け付けない", () => {
  const [good] = feed.cheers;
  for (const bad of [{ name: " " }, { name: "あ".repeat(61) }, { link: "http://a.example" }, { link: "https://a" }, { link: "javascript:1" }, { link: "https://a{b.example" },
    { image: "https://evil.example/a.jpg" }, { image: image("app/cheer/none.jpg") }, { image: undefined }])
    assert.throws(() => change(old(), { sponsors: [], cheers: [{ ...good, ...bad }], hidden: [] }), { status: 400 }, JSON.stringify(bad));
  assert.throws(() => change(old(), { cheers: [], hidden: [] }), { status: 400 });
  assert.throws(() => change(old(), { sponsors: [], hidden: [] }), { status: 400 });
  assert.throws(() => change(old(), { sponsors: [], cheers: [] }), { status: 400 }); // 前の版の画面から送られても、非表示を消さない
});

test("協賛広告は、期間が要り、重ならなければ先のものも登録できる", () => {
  const [now] = feed.sponsors, save = (...sponsors) => change(old(), { sponsors, cheers: [], hidden: [] }).feed.sponsors;
  const next = { ...now, name: "N", from: "2027-01-31T23:59:59+09:00", until: "2027-02-28T12:00:00+09:00" };
  assert.deepEqual(save(next, now), [now, next]); // 終わりと始まりが同じ時刻なら、重ならない
  for (const day of [undefined, "", "2027-01-15", "2027-02-30T00:00:00+09:00", "2027-13-01T00:00:00+09:00", "2027-01-15T24:00:00+09:00", "2027-01-15T12:00+09:00", "2027-01-15T12:00:00Z"])
    for (const key of ["from", "until"]) assert.throws(() => save({ ...now, [key]: day }), { status: 400 }, `${key} ${day}`);
  assert.throws(() => save({ ...now, until: now.from }), { status: 400 });
  assert.throws(() => save(now, { ...next, from: "2027-01-31T23:59:58+09:00" }), { status: 400, message: "「S」と「N」の期間が重なっています。" });
});

test("動画は任意で、足す・保つ・外すができ、外したファイルは消える", () => {
  const [card] = feed.cheers, save = (from, video, image = card.image) => change(from, { sponsors: feed.sponsors, cheers: [{ ...card, image, video }], hidden: [] });
  const path = `app/cheer/${"b".repeat(16)}.mp4`, video = SITE + path;
  const added = save(old(), `blob:${sha("b")}`);
  assert.deepEqual(added.feed.cheers, [{ ...card, video }]);
  assert.deepEqual(added.entries, [{ path, mode: "100644", type: "blob", sha: sha("b") }]);
  for (const none of [undefined, ""]) assert.ok(!("video" in save(old(), none).feed.cheers[0]));

  const now = { ...added.feed, paths: new Set([...old().paths, path]) };
  assert.deepEqual(save(now, video), { feed: added.feed, entries: [] });
  const off = save(now, undefined);
  assert.deepEqual(off.feed.cheers, [card]);
  assert.deepEqual(off.entries.map((e) => [e.path, e.sha]), [[path, null]]); // 画像は残る
  assert.deepEqual(save(now, `blob:${sha("c")}`).entries.map((e) => [e.path, e.sha]), [[`app/cheer/${"c".repeat(16)}.mp4`, sha("c")], [path, null]]);

  for (const bad of ["https://evil.example/a.mp4", SITE + "app/cheer/none.mp4", card.image, "blob:1"])
    assert.throws(() => save(now, bad), { status: 400 }, bad);
  assert.throws(() => save(now, video, video), { status: 400 }); // 動画を画像としては使えない

  const hide = change(now, { sponsors: feed.sponsors, cheers: [], hidden: added.feed.cheers });
  assert.deepEqual(hide, { feed: { sponsors: feed.sponsors, cheers: [], hidden: [{ ...card, video }] }, entries: [] });
});

test("画像は大きすぎなければ、そのまま GitHub に置く", async () => {
  const post = (content) => send("/api/image", { method: "POST", body: { content, encoding: "base64" } });
  assert.deepEqual(await (await post("AAAA")).json(), { image: `blob:${sha("9")}` });
  assert.deepEqual(calls.at(-1), ["POST", "git/blobs", { content: "AAAA", encoding: "base64" }]);
  assert.equal((await post("A".repeat(2_800_000))).status, 413);
});

test("動画は4MBまで、そのまま GitHub に置く", async () => {
  const post = (bytes) => send("/api/video", { method: "POST", body: { content: "A".repeat(Math.ceil(bytes / 3) * 4), encoding: "base64" } });
  assert.deepEqual(await (await post(4_000_000)).json(), { video: `blob:${sha("9")}` });
  assert.deepEqual(calls.at(-1).slice(0, 2), ["POST", "git/blobs"]);
  const big = await post(4_001_000);
  assert.equal(big.status, 413);
  assert.deepEqual(await big.json(), { error: "動画が大きすぎます。4MBまでにしてください。" });
  assert.equal((await send("/api/video", { method: "POST", origin: "https://evil.example", body: {} })).status, 403);
});
