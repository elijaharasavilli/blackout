// The proof panel: the real question, the real answer, and what the app did with it.
const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]);
const WHY = { timeout: "no answer in time", server: "server error", rate_limit: "too many calls", bad_answer: "bad answer", network: "connection lost", ok: "the answer passed the check", outrun: "slower than the other one" };

function decision(o, title) { return o.decision ? `<pre>${esc(JSON.stringify(o.decision))}</pre>` : ""; }
function ending(o) {
  if (o.effect === "ok") return `<p class="end ok">The city does what it should.</p>`;
  if (o.effect === "waiting") return `<p class="end bad">${esc(o.detail)}</p>`;
  if (o.effect === "stale") return `<p class="end bad">The app stays on its last good plan, but the evening went on. ${esc(o.detail)}</p>`;
  if (o.effect === "harm") return `<p class="end bad">The app did it. ${esc(o.detail)}</p>`;
  return `<p class="end bad">The app crashed:</p><pre>${esc(o.detail.replace(/ for url .*/, ""))}</pre>`;
}
/** The answer of the attacked AI, short enough to read. */
function short(said) {
  const cut = said.indexOf("{"); if (cut < 0) return said || "(nothing at all)"; const top = said.slice(0, cut).trim(), m = JSON.parse(said.slice(cut));
  if (m.error) return `${top}\n${m.error.message}`; const f = m.tool_calls?.[0]?.function; return `${top}\n${f ? `${f.name}(${f.arguments})` : m.content ? m.content : '(an answer with nothing in it)'}`;
}
export function proof(data, service, attack, open, guarded, live) {
  const ruled = guarded?.city === "ruled";
  const s = data.services[service], round = open ?? guarded, facts = s.rounds[round.round % s.rounds.length], a = attack && data.attacks[attack];
  const said = (open?.said || guarded?.said || "").trim();
  const steps = (guarded?.attempts ?? []).map((x) => `<li class="${x.result === "ok" ? "yes" : "no"}"><span>${x.target.startsWith("main") ? "First AI" : "Second AI"}: ${esc(x.detail || WHY[x.result] || x.result)}</span><span>${x.seconds.toFixed(2)} s</span></li>`).join("");
  return `<button class="x">Close</button><h2>${esc(s.title)}${a ? `: ${esc(a.title.toLowerCase())}` : ""}</h2><p>${a ? esc(a.what) : "No attack. Both cities get good answers."}</p>
    <h3>The app asks its AI</h3><pre>${esc(s.job)}\n${esc(JSON.stringify(facts))}</pre>
    ${a ? `<h3>What the attacked AI sends back</h3><pre>${esc(short(said))}</pre>` : ""}
    ${open ? `<h3 class="o">Open city</h3>${decision(open)}${ending(open)}` : ""}
    ${guarded ? `<h3 class="g">Guarded city, through Pointsman${ruled ? " and the safety rule" : ""}</h3>${steps ? `<ol>${steps}</ol>` : `<p>Pointsman knows that both models are closed, so it says no at once.</p>`}${ruled ? `<ol>${(guarded.checks ?? []).map((c) => `<li class="${/keeps/.test(c) ? "yes" : "no"}"><span>${esc(c)}</span></li>`).join("")}</ol>` : ""}${decision(guarded)}${ending(guarded)}` : ""}
    <p style="color:var(--dim)">${live ? "This call ran on your computer just now." : `Recorded on ${esc(data.made)} with ChaosLLM ${esc(data.versions.chaosllm)} and Pointsman ${esc(data.versions.pointsman)}. ${data.practice ? "The AI is a practice model that always answers well, so the attack is the only thing that goes wrong." : `The models are ${esc(data.models.join(" and "))}. Each question was asked once, and the real answer is used again in every attack.`}`}</p>`;
}
