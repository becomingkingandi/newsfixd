document.querySelectorAll("form[data-signup]").forEach((f) => f.addEventListener("submit", async (e) => {
  e.preventDefault();
  const note = f.querySelector("[role=status]"), btn = f.querySelector("button");
  btn.disabled = true; note.textContent = "Saving…";
  try {
    const r = await fetch("/api/subscribe", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: f.email.value.trim(), source: "newsfixd" }) });
    if (!r.ok) throw 0;
    note.textContent = "You are on the list."; f.reset();
  } catch { note.textContent = "That did not save. Please try again in a minute."; }
  btn.disabled = false;
}));
const box = document.querySelector("[data-search]");
if (box) {
  const all = [...document.querySelectorAll("[data-find]")], count = document.getElementById("count");
  const draw = () => { const q = box.value.trim().toLowerCase(); let n = 0; all.forEach((a) => { a.hidden = Boolean(q) && !q.split(/\s+/).every((w) => a.dataset.find.includes(w)); if (!a.hidden) n++; }); count.textContent = q ? (n ? `${n} ${n === 1 ? "story" : "stories"}` : "Nothing matches that. Try one shorter word.") : ""; };
  box.value = new URLSearchParams(location.search).get("q") || ""; box.addEventListener("input", draw); draw();
}
