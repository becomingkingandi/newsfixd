// Builds newsfixd.com. Vercel runs this on every push, so a new article file is all it takes to publish:
// it gets the site design, a place on the front page and its section page, and an entry in the feed and sitemap.
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const OUT = path.join(ROOT, "dist");
const SITE = "https://newsfixd.com";
const SECTIONS = { global: "Global affairs", politics: "Politics", science: "Science", tech: "Technology", business: "Business", markets: "Markets" };
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const esc = (s = "") => String(s).replace(/&(?!(?:[a-z]+|#\d+|#x[0-9a-f]+);)/gi, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const strip = (s = "") => s.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const first = (t, re) => (t.match(re) || [])[1];
const nice = (d) => { const [y, m, day] = d.split("-").map(Number); return day ? `${MONTHS[m - 1]} ${day}, ${y}` : `${MONTHS[m - 1]} ${y}`; };

const today = new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric", timeZone: "America/New_York" }).format(new Date());

async function readArticles() {
  const map = await fs.readFile(path.join(ROOT, "sitemap.xml"), "utf8").catch(() => "");
  const dates = {};
  for (const m of map.matchAll(/<loc>([^<]+)<\/loc>\s*<lastmod>([^<]+)<\/lastmod>/g)) dates[m[1].replace(SITE, "").replace(/\/$/, "")] = m[2].slice(0, 10);
  const last = await fs.readFile(path.join(ROOT, ".pipeline-last-run.json"), "utf8").then(JSON.parse).catch(() => ({}));
  if (last.slug && last.date) dates[`/${last.category}/${last.slug}`] ||= last.date;
  const list = [];
  for (const section of [...Object.keys(SECTIONS), "stories"]) {
    const dir = path.join(ROOT, section);
    for (const file of (await fs.readdir(dir).catch(() => [])).filter((f) => f.endsWith(".html") && f !== "index.html")) {
      const html = await fs.readFile(path.join(dir, file), "utf8");
      if (html.includes("This page should lead with the answer")) continue; // unfinished template
      const main = first(html, /<main[^>]*>([\s\S]*?)<\/main>/) || "";
      const url = `/${section}/${file.slice(0, -5)}`;
      const items = [...main.split("<aside")[0].matchAll(/<div class="item">\s*<h3>([\s\S]*?)<\/h3>([\s\S]*?)<\/div>/g)].map((m) => ({ h: strip(m[1]), p: [...m[2].matchAll(/<p[^>]*>([\s\S]*?)<\/p>/g)].map((x) => x[1].trim()) }));
      const title = strip(first(main, /<h1[^>]*>([\s\S]*?)<\/h1>/) || first(html, /<title>([\s\S]*?)<\/title>/) || "");
      if (!items.length || !title) { console.warn("Skipped, no readable article:", url); continue; }
      let date = dates[url];
      const eyebrow = strip(first(main, /class="eyebrow"[^>]*>([\s\S]*?)<\/p>/) || "").replace(/&middot;/g, "·");
      const my = eyebrow.match(/([A-Z][a-z]+) (\d{4})/);
      if (!date && my && MONTHS.includes(my[1])) date = `${my[2]}-${String(MONTHS.indexOf(my[1]) + 1).padStart(2, "0")}`;
      const words = strip(items.map((i) => i.p.join(" ")).join(" ")).split(" ").length;
      const archive = /persona|tax/.test(file); // older money pieces, not yet fact-checked
      list.push({ url, section, title, date: archive ? undefined : date, archive, items, lede: strip(first(main, /class="lede"[^>]*>([\s\S]*?)<\/p>/) || ""), desc: first(html, /<meta name="description" content="([^"]*)"/) || "", mins: Math.max(1, Math.round(words / 220)) });
    }
  }
  return list.sort((a, b) => (b.date || "").localeCompare(a.date || "") || a.title.localeCompare(b.title));
}

let nav = []; // filled below with the sections that have stories
const signup = (id) => `<section class="signup" id="newsletter"><div class="wrap"><h2>The next story, by email.</h2><p>One email when there is something worth reading. Leave whenever you like.</p><form data-signup action="/api/subscribe" method="post"><label for="${id}">Your email</label><div><input id="${id}" name="email" type="email" required autocomplete="email"><input type="hidden" name="source" value="newsfixd"><button type="submit">Subscribe</button></div><p role="status"></p></form></div></section>`;
function page({ title, desc, url, body, type = "website", front = false, noindex = false, ld }) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${SITE}${url}">
${noindex ? '<meta name="robots" content="noindex,follow">\n' : ""}<meta property="og:type" content="${type}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${SITE}${url}">
<meta property="og:image" content="${SITE}/assets/og.jpg">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#F2EFE9">
${front ? '<meta name="google-site-verification" content="XqNFbpKF0ro-5I5NJ045KmwPCF1f8qIVntUzHilLEX8">\n' : ""}<link rel="icon" type="image/svg+xml" href="/assets/icon.svg">
<link rel="alternate" type="application/rss+xml" title="NewsFixd" href="/feed.xml">
<link rel="preload" href="/assets/inter.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/assets/news.css">
${ld ? `<script type="application/ld+json">${JSON.stringify(ld)}</script>\n` : ""}</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<header class="top${front ? " front" : ""}"><div class="wrap util"><span class="day">${today}</span><a class="logo" href="/">${front ? "<h1>NewsFixd</h1>" : "NewsFixd"}</a><span class="acts"><a href="/search/">Search</a><a class="sub" href="#newsletter">Subscribe</a></span></div><nav class="wrap secs" aria-label="Sections">${nav.map(([n, h]) => `<a href="${h}"${h === url ? ' aria-current="page"' : ""}>${n}</a>`).join("")}</nav></header>
<main id="main">
${body}
</main>
<footer><div class="wrap"><span>© ${new Date().getUTCFullYear()} NewsFixd. A <a href="https://3787mccree.com">3787 McCree</a> company.</span><nav aria-label="Site"><a href="/about">About</a><a href="/contact">Contact</a><a href="/archive/">Archive</a><a href="/feed.xml">RSS</a><a href="/privacy">Privacy</a><a href="/terms">Terms</a></nav></div></footer>
<script src="/assets/news.js" defer></script>
</body>
</html>
`;
}
const ART = { global: "A container ship under way", politics: "A domed capitol building", science: "Plants growing as DNA strands", tech: "A computer chip and its circuits", business: "Printed reports", markets: "A bar chart with a trend line" };
const art = (a, cap) => ART[a.section] ? `<figure><img src="/assets/${a.section}.webp" width="1200" height="760" alt="Illustration: ${ART[a.section]}" ${cap ? "" : 'loading="lazy"'}>${cap ? "<figcaption>Illustration by NewsFixd</figcaption>" : ""}</figure>` : "";
const line = (a) => `<p class="line">${a.date ? `<time datetime="${a.date}">${nice(a.date)}</time> · ` : ""}${a.mins} min read</p>`;
const kick = (a) => `<p class="kick"><a href="${SECTIONS[a.section] ? `/${a.section}/` : "/archive/"}">${SECTIONS[a.section] || "Money"}</a></p>`;
const card = (a, size = "", pic = false) => `<article class="story ${size}">${pic ? `<a href="${a.url}" tabindex="-1" aria-hidden="true">${art(a)}</a>` : ""}${size === "tiny" ? "" : kick(a)}<h3><a href="${a.url}">${esc(a.title)}</a></h3>${size !== "tiny" && a.lede ? `<p class="deck">${esc(a.lede)}</p>` : ""}${line(a)}</article>`;

// Every ad on the site comes from site/ads.json. Replace the house ads there, or return a network tag here.
const ADS = JSON.parse(await fs.readFile(path.join(ROOT, "site/ads.json"), "utf8"));
const hashAd = (s) => [...s].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7);
// slot 0 is the slim one at the top of a page, 1 is in the middle, 2 is at the end. One page never shows the same ad twice.
const ad = (seed, slot = 1) => { const x = ADS[(hashAd(seed) + slot) % ADS.length]; return `<aside class="ad${slot ? "" : " slim"}" aria-label="Advertisement"><span>Advertisement</span><a href="${x.url}" rel="sponsored noopener"><strong>${esc(x.head)}</strong><em>${esc(x.copy)}</em><b>${esc(x.cta)}</b></a><small>${esc(x.name)} and NewsFixd are both 3787 McCree companies.</small></aside>`; };
const topAd = (seed) => `<div class="wrap">${ad(seed, 0)}</div>`;

const all = await readArticles();
const news = all.filter((a) => a.date), archive = all.filter((a) => a.archive);
nav = [...Object.keys(SECTIONS).filter((k) => news.some((a) => a.section === k)).map((k) => [SECTIONS[k], `/${k}/`]), ["Newsletter", "/newsletter/"], ["About", "/about"]];
await fs.rm(OUT, { recursive: true, force: true });
await fs.mkdir(path.join(OUT, "assets"), { recursive: true });
await fs.cp(path.join(ROOT, "site/assets"), path.join(OUT, "assets"), { recursive: true });
const write = async (rel, data) => { const f = path.join(OUT, rel); await fs.mkdir(path.dirname(f), { recursive: true }); await fs.writeFile(f, data); };

// articles
for (const a of all) {
  const more = news.filter((n) => n.url !== a.url).sort((x, y) => (y.section === a.section) - (x.section === a.section)).slice(0, 4);
  const note = a.archive ? `<aside class="note"><strong>Older article, not fact-checked.</strong> The incomes and tax savings below are examples, not results you should expect, and some rules may have changed. This is not tax advice. Check <a href="https://www.irs.gov/businesses/small-businesses-self-employed" rel="noopener">IRS.gov</a> or ask a licensed tax professional.</aside>` : "";
  await write(`${a.url.slice(1)}/index.html`, page({
    title: `${strip(a.title)} | NewsFixd`, desc: strip(a.desc || a.lede), url: a.url, type: "article", noindex: a.archive,
    ld: a.date ? { "@context": "https://schema.org", "@type": "NewsArticle", headline: a.title, ...(a.date.length === 10 ? { datePublished: a.date } : {}), description: a.lede, publisher: { "@type": "Organization", name: "NewsFixd", url: SITE }, mainEntityOfPage: SITE + a.url } : undefined,
    body: `${a.archive ? "" : topAd(a.url)}<article class="wrap read"><header>${kick(a)}<h1>${esc(a.title)}</h1><p class="lede">${esc(a.lede)}</p><p class="by">By <strong>NewsFixd staff</strong></p>${line(a)}</header>${a.archive ? "" : art(a, true)}<div class="text drop">${note}${a.items.map((i, n) => `<h2>${esc(i.h)}</h2>${i.p.map((p) => `<p>${p}</p>`).join("")}${!a.archive && n === Math.min(1, a.items.length - 1) ? ad(a.url) : ""}`).join("\n")}${a.archive ? "" : ad(a.url, 2)}</div></article><section class="wrap strip"><h2>More to read</h2><div class="row">${more.map((m) => card(m)).join("")}</div></section>${signup("m-a")}`,
  }));
}
// front page
const pick = [], seen = new Set();
for (const a of news) if (!seen.has(a.section)) { seen.add(a.section); pick.push(a); } // newest from each section first
const rest = news.filter((a) => !pick.includes(a)), [lead, ...next] = [...pick, ...rest];
await write("index.html", page({
  title: "NewsFixd: clear explainers on world affairs, politics and science", desc: "Plain-language explainers on global affairs, politics, science, technology and business.", url: "/", front: true,
  body: `${topAd("home")}<div class="wrap front3">
<div class="colA">${next.slice(0, 1).map((a) => card(a, "", true)).join("")}${next.slice(3, 5).map((a) => card(a)).join("")}</div>
<article class="story main">${kick(lead)}<h2><a href="${lead.url}">${esc(lead.title)}</a></h2><p class="deck">${esc(lead.lede)}</p>${line(lead)}<a href="${lead.url}" tabindex="-1" aria-hidden="true">${art(lead, true)}</a><div class="open">${lead.items.slice(0, 2).map((i) => `<p>${i.p.join(" ")}</p>`).join("")}<p><a class="go" href="${lead.url}">Continue reading</a></p></div></article>
<div class="colB">${next.slice(1, 2).map((a) => card(a, "", true)).join("")}<div class="box"><h2>Latest</h2><ol>${news.slice(0, 6).map((a) => `<li><a href="${a.url}">${esc(a.title)}</a>${line(a)}</li>`).join("")}</ol></div></div></div>
<div class="wrap">${ad("home")}</div>
${Object.keys(SECTIONS).filter((s) => news.some((a) => a.section === s)).map((s) => { const mine = news.filter((a) => a.section === s), l = mine.length > 1 ? [...mine.filter((a) => a !== lead), ...mine.filter((a) => a === lead)] : mine; return `<section class="wrap strip desk"><h2><a href="/${s}/">${SECTIONS[s]}</a></h2><div class="row">${card(l[0], "wide", true)}${l.slice(1, 4).map((a) => card(a)).join("")}</div></section>`; }).join("")}<div class="wrap">${ad("home", 2)}</div>${signup("m-h")}`,
}));
// sections
for (const [s, name] of Object.entries(SECTIONS)) {
  const l = news.filter((a) => a.section === s);
  await write(`${s}/index.html`, page({ title: `${name} | NewsFixd`, desc: `${name} explainers from NewsFixd.`, url: `/${s}/`, body: `${topAd(s)}<div class="wrap list"><h1>${name}</h1>${l.length ? `<div class="row grid">${l.map((a, i) => card(a, "", i < 1)).join("")}</div>` : `<p class="lede">No new ${name.toLowerCase()} stories yet. Here is the latest from the other desks.</p><div class="row grid">${news.slice(0, 6).map((a) => card(a)).join("")}</div>`}${archive.some((a) => a.section === s) ? `<p class="lede small">Looking for an older piece? It is in the <a href="/archive/">archive</a>.</p>` : ""}${ad(s)}</div>${signup("m-s")}` }));
}
await write("archive/index.html", page({ title: "Archive | NewsFixd", desc: "Older NewsFixd articles that have not been fact-checked.", url: "/archive/", noindex: true, body: `<div class="wrap list"><h1>Archive</h1><p class="lede">Older money articles. They have not been fact-checked, the incomes in them are examples, and none of them is tax advice.</p><ul class="plain">${archive.map((a) => `<li><a href="${a.url}">${esc(a.title)}</a></li>`).join("")}</ul></div>` }));
await write("search/index.html", page({ title: "Search | NewsFixd", desc: "Search NewsFixd stories.", url: "/search/", noindex: true, body: `<div class="wrap list"><h1>Search</h1><label for="q" class="big-label">What are you looking for?</label><input id="q" type="search" data-search autocomplete="off"><p id="count" role="status"></p><div class="row grid">${news.map((a) => card(a).replace('<article class="', `<article data-find="${esc((a.title + " " + a.lede + " " + SECTIONS[a.section]).toLowerCase())}" class="`)).join("")}</div></div>` }));
await write("newsletter/index.html", page({ title: "Newsletter | NewsFixd", desc: "Get the next NewsFixd story by email.", url: "/newsletter/", body: signup("m-n") + `<div class="wrap list"><h2>Recent stories</h2><div class="row grid">${news.slice(0, 6).map((a) => card(a)).join("")}</div></div>` }));
await write("about/index.html", page({ title: "About | NewsFixd", desc: "What NewsFixd is and how it is made.", url: "/about", body: `<article class="wrap read"><header><h1>About NewsFixd</h1><p class="lede">Plain-language explainers on world affairs, politics, science, technology and business.</p></header><div class="text"><h2>What we publish</h2><p>Each story covers one topic: what it is, why it matters and what to watch. We mark every story with the date it was published.</p><h2>How stories are made</h2><p>Stories are drafted with the help of AI tools. They are general information, not professional advice. Older money articles are kept in the <a href="/archive/">archive</a> with a notice, because they have not been fact-checked.</p><h2>Corrections</h2><p>Found a mistake? <a href="/contact">Tell us</a> and we will check it.</p><h2>Who owns it</h2><p>NewsFixd is a <a href="https://3787mccree.com">3787 McCree</a> company.</p></div></article>` }));
await write("contact/index.html", page({ title: "Contact | NewsFixd", desc: "Send NewsFixd a correction, tip or question.", url: "/contact", body: `<article class="wrap read"><header><h1>Contact</h1><p class="lede">Corrections, tips and questions are welcome.</p></header><div class="text"><p>For corrections, include the address of the story and what is wrong. A link to a source helps.</p><p><a class="button" href="mailto:legal@newsfixd.com?subject=NewsFixd%20correction%20or%20question">Email legal@newsfixd.com</a></p></div></article>` }));
await write("404.html", page({ title: "Page not found | NewsFixd", desc: "That page is not here.", url: "/404", noindex: true, body: `<div class="wrap list"><h1>That page is not here.</h1><p class="lede">It may have moved. Try <a href="/search/">search</a>, or read the latest.</p><div class="row grid">${news.slice(0, 3).map((a) => card(a)).join("")}</div></div>` }));
// legal pages keep their own words
for (const f of ["privacy", "terms"]) {
  const t = await fs.readFile(path.join(ROOT, `${f}.html`), "utf8"), b = first(t, /<main[^>]*>([\s\S]*?)<\/main>/) || first(t, /<body[^>]*>([\s\S]*?)<\/body>/) || "";
  await write(`${f}/index.html`, page({ title: `${f === "privacy" ? "Privacy" : "Terms"} | NewsFixd`, desc: `NewsFixd ${f} page.`, url: `/${f}`, body: `<article class="wrap read legal"><div class="text">${b.replace(/<(script|style|nav|header|footer)[\s\S]*?<\/\1>/g, "").replace(/ (class|style)="[^"]*"/g, "")}</div></article>` }));
}
const live = ["/", ...Object.keys(SECTIONS).map((s) => `/${s}/`), "/newsletter/", "/about", "/contact", "/privacy", "/terms"];
await write("sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${live.map((u) => `<url><loc>${SITE}${u}</loc></url>`).concat(news.map((a) => `<url><loc>${SITE}${a.url}</loc>${a.date.length === 10 ? `<lastmod>${a.date}</lastmod>` : ""}</url>`)).join("\n")}\n</urlset>\n`);
await write("feed.xml", `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel><title>NewsFixd</title><link>${SITE}/</link><description>Clear explainers on world affairs, politics and science.</description>\n${news.slice(0, 30).map((a) => `<item><title>${esc(a.title)}</title><link>${SITE}${a.url}</link><guid>${SITE}${a.url}</guid><description>${esc(a.lede)}</description>${a.date.length === 10 ? `<pubDate>${new Date(a.date + "T12:00:00Z").toUTCString()}</pubDate>` : ""}</item>`).join("\n")}\n</channel></rss>\n`);
await write("robots.txt", `User-agent: *\nAllow: /\nSitemap: ${SITE}/sitemap.xml\n`);
console.log(`Built ${news.length} stories and ${archive.length} archive pages. Lead: ${lead.title}`);
// Proves to IndexNow that this site is ours. See .github/workflows/indexnow.yml.
await write("f0cbba8a0baeb6bca87c480dc8666a56.txt", "f0cbba8a0baeb6bca87c480dc8666a56");
