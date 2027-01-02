const $ = (id) => document.getElementById(id);
const KIND = { sponsor: "協賛広告", cheer: "応援", hidden: "非表示" }, LIST = { sponsor: "sponsors", cheer: "cheers", hidden: "hidden" }, SIZE = 1200, MAX = 2_000_000, MAX_VIDEO = 4_000_000;
let cards, editing; // cards: サーバーの今の一覧。editing: { kind, index, image, source, video }。video は登録済みの URL か、選んだファイル

const make = (tag, props, ...children) => { const e = Object.assign(document.createElement(tag), props); e.append(...children); return e; };
const show = (id) => { for (const e of document.querySelectorAll("main")) e.hidden = e.id !== id; };
const say = (text, login) => {
  $("message").replaceChildren(text, ...(login ? [" ", make("a", { href: "/login", target: "_blank", textContent: "ログインする" })] : []));
  $("message").hidden = !text; if (text) scrollTo(0, 0);
};
const list = (kind) => cards[LIST[kind]];
const over = (card) => Date.parse(card.until) <= Date.now(), early = (card) => Date.parse(card.from) > Date.now();
const TIMES = { from: "00:00:00", until: "23:59:59" }; // 初期の時刻。一覧では、これと違うときだけ見せる
const when = (card, key) => card[key].slice(0, 10).replaceAll("-", "/") + (card[key].slice(11, 19) === TIMES[key] ? "" : " " + card[key].slice(11, 19));
const picture = (url) => url.replace("https://damareco.com/", cards.preview); // 公開を待たずに、今の画像と動画を見せる

async function call(path, body) {
  const response = await fetch(path, body && { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
    .catch(() => { throw new Error("つながりません。電波の届く所で、もう一度お試しください。"); });
  const result = await response.json().catch(() => ({ error: "うまくいきませんでした。もう一度お試しください。" }));
  if (response.status === 401) {
    if (!cards) { show("login"); throw new Error(""); }
    throw Object.assign(new Error("ログインが切れました。別のタブでログインしてから、もう一度お試しください。"), { login: true }); // 入力は残す
  }
  if (!response.ok) throw new Error(result.error);
  return result;
}

function draw() {
  const count = cards.cheers.length, sponsor = cards.sponsors.find((card) => !early(card) && !over(card));
  $("now").textContent = "アプリに出るカード：" + (sponsor ? `協賛広告の「${sponsor.name}」` : count > 1 ? `応援の${count}件のうち、どれか1件`
    : count ? `応援の「${cards.cheers[0].name}」` : "なし");
  for (const kind in KIND) {
    const items = list(kind).map((card, index) => make("li", {},
      make("img", { src: picture(card.image), alt: "" }), make("b", { textContent: card.name }),
      make("span", { textContent: card.link.replace("https://", "") }), ...(card.video ? [make("span", { textContent: "動画" })] : []),
      ...(card.until ? [`${when(card, "from")} から`, `${when(card, "until")} まで`, early(card) ? "開始前" : over(card) ? "終了" : "掲載中"].map((textContent) => make("span", { textContent })) : []),
      make("div", { className: "buttons" },
        make("button", { textContent: "変更", ariaLabel: `${card.name}を変更`, onclick: () => open(kind, index) }),
        make("button", { textContent: "削除", ariaLabel: `${card.name}を削除`, className: "danger", onclick: () => remove(kind, index) }),
        ...(kind === "sponsor" ? [] : [make("button", { textContent: kind === "cheer" ? "非表示にする" : "表示する", ariaLabel: `${card.name}を${kind === "cheer" ? "非表示にする" : "表示する"}`,
          className: "wide", onclick: () => busy(() => move(kind, index)) })]))));
    if (kind !== "hidden") items.push(make("li", {}, make("button", { className: "add", textContent: "＋ 追加", ariaLabel: `${KIND[kind]}を追加`, onclick: () => open(kind, -1) })));
    $(kind).replaceChildren(...items);
  }
  $("hidden").parentElement.hidden = !cards.hidden.length;
  show("list");
}

function open(kind, index) {
  const card = list(kind)[index];
  editing = { kind, index, image: card?.image };
  $("title").textContent = KIND[kind] + (card ? `の「${card.name}」を変更` : "を追加");
  $("kind").textContent = kind === "sponsor" ? KIND.sponsor : KIND.cheer;
  $("publish").textContent = kind === "hidden" ? "保存する" : "公開する";
  $("name").value = card?.name ?? ""; $("link").value = card?.link ?? "";
  for (const id in TIMES) { $(id).value = card?.[id]?.slice(0, 10) ?? ""; $(id + "Time").value = card?.[id]?.slice(11, 19) ?? TIMES[id]; }
  $("period").hidden = kind !== "sponsor";
  $("file").value = ""; $("fit").checked = false; $("fitting").hidden = $("small").hidden = true;
  if (card) $("picture").src = picture(card.image); else $("picture").removeAttribute("src");
  watch(card?.video);
  type(); say(""); show("edit"); scrollTo(0, 0);
  history.pushState(null, "", "#edit"); // スマホの「戻る」で一覧に戻れるように
}

function type() {
  $("shown").textContent = $("name").value.trim() || "名前";
  const link = $("link").value.trim(), ok = /^https:\/\/[^/]+\.[^/]/.test(link);
  $("try").hidden = !ok; if (ok) $("try").href = link;
}

// 1200×1200 の JPEG にする。透明な所は白にする
async function square() {
  const { source } = editing, canvas = make("canvas", { width: SIZE, height: SIZE }), context = canvas.getContext("2d");
  const { naturalWidth: w, naturalHeight: h } = source, scale = Math[$("fit").checked ? "min" : "max"](SIZE / w, SIZE / h);
  context.fillStyle = "#fff"; context.fillRect(0, 0, SIZE, SIZE);
  context.imageSmoothingQuality = "high";
  context.drawImage(source, (SIZE - w * scale) / 2, (SIZE - h * scale) / 2, w * scale, h * scale);
  const url = canvas.toDataURL("image/jpeg", 0.9);
  if (url.length * 0.75 > MAX) throw new Error("画像が大きすぎます。別の画像をお試しください。");
  editing.image = $("picture").src = url;
}

async function choose() {
  const file = $("file").files[0], target = editing;
  if (!file) return;
  const source = new Image(); source.src = URL.createObjectURL(file);
  try { await source.decode(); } catch { say("この画像は読めません。JPEG か PNG をお試しください。"); return; } finally { URL.revokeObjectURL(source.src); }
  if (editing !== target) return;
  editing.source = source; say("");
  $("fit").checked = false; $("fitting").hidden = source.naturalWidth === source.naturalHeight;
  $("small").hidden = Math.min(source.naturalWidth, source.naturalHeight) >= SIZE;
  await square();
}

// 動画を下見に出す。空なら外す
function watch(video) {
  const movie = $("movie");
  editing.video = video; $("videoFile").value = "";
  $("moving").hidden = $("unvideo").hidden = !video;
  URL.revokeObjectURL(movie.src);
  if (video) movie.src = video instanceof File ? URL.createObjectURL(video) : picture(video); else { movie.removeAttribute("src"); movie.load(); }
}

async function chooseVideo() {
  const file = $("videoFile").files[0], target = editing, before = editing.video;
  if (!file) return;
  $("videoFile").value = ""; // 直した同じ名前のファイルを、もう一度選べるように
  if (file.type !== "video/mp4") throw new Error("動画は MP4 にしてください。");
  if (file.size > MAX_VIDEO) throw new Error("動画は4MBまでにしてください。");
  const probe = make("video", { preload: "metadata", muted: true, src: URL.createObjectURL(file) });
  try { await new Promise((done, fail) => { probe.onloadedmetadata = done; probe.onerror = fail; }); } catch { /* 下の videoWidth が 0 のまま */ } finally { URL.revokeObjectURL(probe.src); }
  if (editing !== target || editing.video !== before) return;
  if (!probe.videoWidth) throw new Error("この動画は読めません。H.264 の MP4 をお試しください。");
  if (!(probe.duration <= 15.5)) throw new Error("動画は15秒までにしてください。"); // 15秒ちょうどの動画は、少し長く記録されることがある
  say(""); watch(file);
}

const base64 = (file) => new Promise((done, fail) => {
  const reader = new FileReader();
  reader.onload = () => done(reader.result.split(",")[1]);
  reader.onerror = () => fail(new Error("動画を読めませんでした。もう一度選んでください。"));
  reader.readAsDataURL(file);
});

async function publish(kind, changes, text = kind === "hidden" ? "保存しました。" : "公開しました。10分ほどでアプリに届きます。") {
  const { version, sponsors, cheers, hidden } = cards;
  cards = await call("/api/cards", { version, sponsors, cheers, hidden, ...changes });
  draw(); say(text);
}

// 応援と非表示の間で移す
async function move(kind, index) {
  const card = list(kind)[index], to = kind === "cheer" ? "hidden" : "cheer";
  await publish(to, { [LIST[kind]]: list(kind).toSpliced(index, 1), [LIST[to]]: [...list(to), card] },
    to === "hidden" ? `「${card.name}」を非表示にしました。10分ほどでアプリに出なくなります。` : undefined);
}

async function save(event) {
  event.preventDefault();
  const { kind, index } = editing, card = { name: $("name").value.trim(), link: $("link").value.trim(), image: editing.image, video: editing.video };
  if (!card.image) return say("画像を選んでください。");
  if (!card.name) return say("名前を入れてください。");
  if (!/^https:\/\/[^/]+\.[^/]/.test(card.link)) return say("押したときに開くページは、https:// で始まるものを入れてください。");
  if (kind === "sponsor") {
    if (!$("from").value || !$("until").value) return say("掲載の開始日と終了日を選んでください。");
    for (const id in TIMES) card[id] = `${$(id).value}T${$(id + "Time").value.trim()}+09:00`;
    if (over(card)) return say("掲載の終了が過ぎています。今より後にしてください。");
  }
  await busy(async () => {
    if (card.image.startsWith("data:")) card.image = (await call("/api/image", { content: card.image.split(",")[1], encoding: "base64" })).image;
    if (card.video instanceof File) card.video = (await call("/api/video", { content: await base64(card.video), encoding: "base64" })).video;
    const items = [...list(kind)]; items.splice(index < 0 ? items.length : index, 1, card);
    await publish(kind, { [LIST[kind]]: items });
    history.replaceState(null, "", "/");
  });
}

async function remove(kind, index) {
  $("question").textContent = `「${list(kind)[index].name}」を削除しますか？`;
  $("ask").returnValue = ""; $("ask").showModal();
  await new Promise((done) => $("ask").addEventListener("close", done, { once: true }));
  if ($("ask").returnValue === "yes") await busy(() => publish(kind, { [LIST[kind]]: list(kind).toSpliced(index, 1) }));
}

async function busy(work) {
  say("反映しています…");
  const buttons = [...document.querySelectorAll("button")]; for (const b of buttons) b.disabled = true;
  try { await work(); } catch (error) { say(error.message, error.login); } finally { for (const b of buttons) b.disabled = false; }
}

const attempt = (work) => () => work().catch((error) => say(error.message));
$("file").onchange = attempt(choose); $("fit").onchange = attempt(square);
$("videoFile").onchange = attempt(chooseVideo); $("unvideo").onclick = () => watch();
$("name").oninput = $("link").oninput = type;
$("edit").querySelector("form").onsubmit = save;
$("cancel").onclick = () => history.back();
addEventListener("popstate", () => { if (cards && !$("edit").hidden) { say(""); draw(); } });

const failed = { "#403": "このアカウントでは使えません。hiralin でログインしてください。", "#400": "ログインできませんでした。もう一度お試しください。" }[location.hash];
history.replaceState(null, "", "/");
try { cards = await call("/api/cards"); draw(); } catch (error) { say(error.message); }
if (failed) say(failed);
