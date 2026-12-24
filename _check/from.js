// Run: node _check/from.js
// Every store badge carries its page's mark, and ?from= swaps the mark (assets/lp.js). Rules: hiralin/damareco-promotion docs/links.md.
const fs = require("fs"), path = require("path"), assert = require("assert"), vm = require("vm");
const root = path.join(__dirname, "..");
const script = fs.readFileSync(path.join(root, "assets/lp.js"), "utf8");

function links(page, search) {
  const html = fs.readFileSync(path.join(root, page), "utf8");
  const anchors = [...html.matchAll(/<a class="badge"[^>]*href="([^"]+)"/g)].map(function (m) {
    return { href: m[1].replace(/&amp;/g, "&"), getAttribute() { return this.href; }, setAttribute(name, value) { this.href = value; } };
  });
  vm.runInNewContext(script, {
    URLSearchParams, location: { search },
    document: { querySelector: () => null, getElementById: () => null, querySelectorAll: () => anchors },
  });
  return anchors.map((a) => a.href);
}

function expect(page, search, mark, source) {
  const hrefs = links(page, search);
  const apple = hrefs.filter((h) => h.includes("apps.apple.com")), play = hrefs.filter((h) => h.includes("play.google.com"));
  assert.strictEqual(apple.length, 3, page + " App Store badges");
  assert.strictEqual(play.length, 3, page + " Google Play badges");
  apple.forEach((h) => assert.ok(h.endsWith("/app/apple-store/id6816564132?pt=408815&ct=" + mark + "&mt=8"), search + " " + h));
  play.forEach((h) => assert.ok(h.endsWith("?id=com.damareco.android&referrer=utm_source%3D" + source + "%26utm_campaign%3D" + mark), search + " " + h));
}

for (const [page, own] of [["index.html", "site-ja"], ["en/index.html", "site-en"]]) {
  expect(page, "", own, "site");
  expect(page, "?from=ig-bio", "ig-bio", "ig");
  expect(page, "?x=1&from=event-2027", "event-2027", "event");
  // Anything that is not a mark leaves the links alone.
  for (const bad of ["?from=", "?from=IG-bio", "?from=a%26ct%3Dx", "?from=a--b", "?from=-a", "?from=" + "a".repeat(31), "?from=%3Cscript%3E"]) expect(page, bad, own, "site");
}
console.log("ok");
