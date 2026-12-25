/* CLAUDE_CODEX_EFFORT_SELECTOR_ADAPTER_V1
 * Claude Desktop adapter for ABING1111/dsh-codex-model-effort-selector.
 * The visual ladder, palette, particles and gestures are derived from the
 * MIT-licensed upstream plugin. Claude's public plugin API does not expose the
 * composer, so this adapter drives Claude's own model/effort menu in the DOM.
 */
(function claudeEffortSlider() {
  "use strict";
  if (window.top !== window || window.location.protocol !== "app:") return;

  const ID = "claude-codex-effort-selector";
  const LEVEL_TEXT = { low: "Low", medium: "Medium", high: "High", xhigh: "Extra High", max: "Ultra" };
  const CN_LEVEL = { "低": "low", "中": "medium", "高": "high", "超高": "xhigh", "最高": "max" };
  const EN_LEVEL = { low: "low", medium: "medium", high: "high", xhigh: "xhigh", "extra high": "xhigh", max: "max" };
  const FILL = { low: "#3a83f7", medium: "#4a72f2", high: "#5f5ce8", xhigh: "#7b48e8", max: "#914ef6" };
  const INK = { low: "#2f6fd0", medium: "#3a55b8", high: "#4a3fc0", xhigh: "#6a35c8", max: "#8b46ee" };
  const FILL_DARK = { low: "#448dff", medium: "#6e90ff", high: "#928fff", xhigh: "#b18dff", max: "#bd91ff" };
  const INK_DARK = { low: "#76aafe", medium: "#8ba7ff", high: "#a4a2ff", xhigh: "#bc9cff", max: "#c39bff" };
  const LIGHT_RAIL = "#e8e7e8";
  const DARK_RAIL = "#232324";
  const PHI = 0.6180339887498949;
  const state = {
    open: false, pane: "effort", busy: false, dark: false,
    modelId: null, modelName: "Model", effortId: "high",
    models: [], efforts: ["low", "medium", "high", "xhigh", "max"].map((id) => ({ id })),
    warningTimer: 0, nativeInternal: false, toast: "",
  };
  let nativeButton = null;
  let root, trigger, popover, effortPane, modelsPane, rail, fill, sparks, dots, knob, bloom, heading, headingText, modelName, warning, resetBtn, triggerCaption, triggerEffort, modelList, modelTitle, backBtn, ariaLive;

  const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
  const hash01 = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

  function mixHex(a, b, t) {
    const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
    const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
    return "#" + pa.map((v, i) => Math.round(v + (pb[i] - v) * t).toString(16).padStart(2, "0")).join("");
  }

  function isDarkSurface() {
    try {
      const probe = document.querySelector('[data-testid="environment-row-model"]') || document.body;
      let el = probe;
      while (el) {
        const c = getComputedStyle(el).backgroundColor || "";
        const m = c.match(/rgba?\((\d+)[, ]+(\d+)[, ]+(\d+)(?:[, /]+([\d.]+))?/);
        if (m && (m[4] === undefined || Number(m[4]) > 0.15)) {
          const lum = (0.2126 * Number(m[1]) + 0.7152 * Number(m[2]) + 0.0722 * Number(m[3])) / 255;
          return lum < 0.42;
        }
        el = el.parentElement;
      }
      return matchMedia("(prefers-color-scheme: dark)").matches;
    } catch { return false; }
  }

  function findNativeButton() {
    // Claude uses a slightly different model-row DOM on an existing session
    // than on the empty/new-session screen. Match both stable signals.
    const list = Array.from(document.querySelectorAll([
      'button[data-cds="ModelSelector"][data-testid="environment-row-model"]',
      'button[data-cds="ModelSelector"][aria-haspopup="menu"]',
      'button[data-testid="environment-row-model"]',
      'button[aria-label^="模型："][aria-haspopup="menu"]',
      'button[aria-label^="Model: "][aria-haspopup="menu"]',
    ].join(",")));
    return list.find((b) => { const r = b.getBoundingClientRect(); return r.width > 0 && r.height > 0; }) || null;
  }

  function parseNativeLabel(button) {
    let raw = (button?.getAttribute("aria-label") || "").trim();
    raw = raw.replace(/^(?:模型：|Model:\s*)/i, "").trim();
    const out = { modelName: raw || "Model", effortId: "high" };
    const cn = raw.match(/^(.*)\s+(低|中|高|超高|最高)$/);
    if (cn) { out.modelName = cn[1]; out.effortId = CN_LEVEL[cn[2]]; return out; }
    for (const [suffix, id] of [
      ["extra high", "xhigh"], ["max", "max"], ["medium", "medium"], ["high", "high"], ["low", "low"], ["xhigh", "xhigh"],
    ]) {
      const re = new RegExp("^(.*)\\s+" + suffix.replace(" ", "\\s+") + "$", "i");
      const m = raw.match(re);
      if (m) { out.modelName = m[1]; out.effortId = EN_LEVEL[suffix] || id; return out; }
    }
    return out;
  }

  function syncFromNative() {
    const next = findNativeButton();
    if (!next) {
      if (root) root.hidden = true;
      return;
    }
    if (root && !root.isConnected) document.documentElement.append(root);
    nativeButton = next;
    nativeButton.style.setProperty("visibility", "hidden", "important");
    const parsed = parseNativeLabel(nativeButton);
    state.modelName = parsed.modelName;
    const known = state.models.find((m) => m.label === parsed.modelName);
    if (known) state.modelId = known.id;
    if (!state.busy) state.effortId = parsed.effortId;
    if (root) root.hidden = false;
    position();
    render();
  }

  function position() {
    if (!nativeButton || !root) return;
    const r = nativeButton.getBoundingClientRect();
    if (!r.width || !r.height) { root.hidden = true; return; }
    trigger.style.left = r.left + "px";
    trigger.style.top = r.top + "px";
    trigger.style.width = r.width + "px";
    trigger.style.height = r.height + "px";
    const width = Math.min(272, innerWidth - 24);
    popover.style.left = clamp(r.left + r.width / 2 - width / 2, 12, innerWidth - width - 12) + "px";
    popover.style.bottom = Math.max(12, innerHeight - r.top + 8) + "px";
    popover.style.height = (state.pane === "models" ? Math.min(344, Math.max(210, r.top - 20)) : (state.toast ? 128 : 104)) + "px";
  }

  function effortId() { return state.efforts.some((e) => e.id === state.effortId) ? state.effortId : (state.efforts[0]?.id || "high"); }
  function effortIndex() { return Math.max(0, state.efforts.findIndex((e) => e.id === effortId())); }
  function effortFill(id = effortId()) { return (state.dark ? FILL_DARK : FILL)[id] || (state.dark ? FILL_DARK.high : FILL.high); }
  function effortInk(id = effortId()) { return (state.dark ? INK_DARK : INK)[id] || (state.dark ? INK_DARK.high : INK.high); }

  function svg(path, cls, fill = "none") {
    const ns = "http://www.w3.org/2000/svg";
    const el = document.createElementNS(ns, "svg");
    el.setAttribute("viewBox", "0 0 24 24"); el.setAttribute("aria-hidden", "true"); el.setAttribute("class", cls || "cmes-icon");
    el.setAttribute("fill", fill); el.setAttribute("stroke", "currentColor"); el.setAttribute("stroke-width", "1.7"); el.setAttribute("stroke-linecap", "round"); el.setAttribute("stroke-linejoin", "round");
    const p = document.createElementNS(ns, "path"); p.setAttribute("d", path); el.append(p); return el;
  }
  const ICONS = {
    down: "m6 9 6 6 6-6", check: "m20 6-11 11-5-5", reset: "M3 11a9 9 0 1 1 2.6 7M3 4v7h7",
    back: "m15 18-6-6 6-6", bolt: "M14.4 2Q16 .2 15.8 2.5L15.1 8.5H20.5Q22 8.5 21 9.8L10.7 21.7Q9 23.4 9.2 21.2L10 14.2H4.2Q2.6 14.2 3.6 12.9L14.4 2Z",
  };

  const CSS = `
.cmes-root{position:fixed;inset:0;pointer-events:none;z-index:2147483000;font-family:Inter,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;color:var(--cme-text);--cme-card:rgba(249,249,247,.96);--cme-text:#1f2023;--cme-muted:#6e7078;--cme-soft:#9698a1;--cme-border:rgba(20,20,24,.09);--cme-hover:rgba(20,20,24,.055);--cme-shadow:0 18px 44px rgba(0,0,0,.16),0 3px 10px rgba(0,0,0,.08);--cme-rail:#e8e7e8;--cme-knob:#fff;--cme-knob-shadow:0 2px 7px rgba(0,0,0,.14);--cme-dot:#b6b6b8;--cme-dot-on:#fff}
.cmes-root.cmes-dark{--cme-card:rgba(43,44,48,.97);--cme-text:#f2f3f5;--cme-muted:#a8abb5;--cme-soft:#7e818c;--cme-border:rgba(255,255,255,.11);--cme-hover:rgba(255,255,255,.075);--cme-shadow:0 20px 50px rgba(0,0,0,.48),0 3px 10px rgba(0,0,0,.3);--cme-rail:#232324;--cme-knob:#f9fafb;--cme-knob-shadow:0 2px 7px rgba(0,0,0,.5);--cme-dot:#666873;--cme-dot-on:#f9fafb}
.cmes-root *{box-sizing:border-box}
.cmes-root button{font:inherit;cursor:pointer;border:0;background:transparent;color:inherit}
.cmes-trigger{position:fixed;pointer-events:auto;display:inline-flex;align-items:center;gap:5px;min-width:0;padding:0 7px;border-radius:8px;color:var(--cme-muted);font-size:13px;letter-spacing:0;white-space:nowrap}
.cmes-trigger:hover{background:var(--cme-hover)}
.cmes-trigger:focus-visible{outline:2px solid var(--cme-ink);outline-offset:2px}
.cmes-trigger .cmes-caption{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cmes-trigger .cmes-triggerEffort{flex:none;color:var(--cme-ink);transition:color .2s ease}
.cmes-bolt{width:14px;height:16px;flex:none;color:var(--cme-text);fill:none;stroke:currentColor;stroke-width:1.45;stroke-linejoin:round}
.cmes-chev{width:12px;height:12px;flex:none;color:var(--cme-muted);transition:transform .12s ease}
.cmes-trigger[aria-expanded=true] .cmes-chev{transform:rotate(180deg)}
.cmes-popover{position:fixed;pointer-events:auto;width:272px;max-width:calc(100vw - 24px);padding:0;background:var(--cme-card);border:1px solid var(--cme-border);border-radius:14px;box-shadow:var(--cme-shadow);backdrop-filter:blur(28px) saturate(135%);-webkit-backdrop-filter:blur(28px) saturate(135%);overflow:hidden;transform-origin:bottom left;transition:opacity .18s ease,transform .18s ease,height .2s cubic-bezier(.2,.8,.2,1),visibility 0s}
.cmes-popover.closed{opacity:0;pointer-events:none;visibility:hidden;transform:translateY(5px) scale(.98);transition-delay:0s,0s,0s,.18s}
.cmes-pane{position:absolute;left:0;right:0;bottom:0;opacity:1;transform:translateY(0);transition:opacity .14s ease,transform .2s ease,visibility 0s}
.cmes-pane.hidden{opacity:0;pointer-events:none;visibility:hidden;transform:translateY(5px);transition-delay:0s,0s,.14s}
.cmes-main{top:0}
.cmes-tool{position:absolute;top:7px;right:7px;width:28px;height:28px;display:grid;place-items:center;border-radius:8px;color:var(--cme-muted)}
.cmes-tool:hover{background:var(--cme-hover)}
.cmes-tool svg{width:16px;height:16px}
.cmes-modelLink{position:absolute;left:36px;right:36px;top:6px;min-height:42px;display:flex;flex-direction:column;align-items:center;justify-content:flex-start;padding:2px 4px;border-radius:7px;transition:opacity .2s ease}
.cmes-modelLink:hover{background:var(--cme-hover)}
.cmes-heading{display:flex;gap:3px;justify-content:center;align-items:center;max-width:100%;height:20px;color:var(--cme-ink);font-size:14px;font-weight:520;line-height:20px;white-space:nowrap;transition:color .2s ease}
.cmes-heading svg{width:10px;height:10px;color:var(--cme-muted)}
.cmes-modelName{display:block;max-width:100%;color:var(--cme-muted);font-size:12px;line-height:16px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-align:center}
.cmes-warning{position:absolute;left:29px;right:29px;top:20px;text-align:center;line-height:18px;font-size:13px;opacity:0;pointer-events:none;transition:opacity .2s ease}
.cmes-warning span{display:inline-block;background:linear-gradient(90deg,var(--cme-warnHi,#a965dd) 0%,var(--cme-warnHi,#a965dd) 42%,var(--cme-warnLo,#653780) 50%,var(--cme-warnHi,#a965dd) 58%,var(--cme-warnHi,#a965dd) 100%);background-size:300% 100%;background-clip:text;-webkit-background-clip:text;color:transparent;-webkit-text-fill-color:transparent}
.cmes-popover.message .cmes-modelLink,.cmes-popover.message .cmes-tool{opacity:0;pointer-events:none}
.cmes-popover.message .cmes-warning{opacity:1}
.cmes-popover.message .cmes-warning span{animation:cmes-sweep 1.1s linear .2s 1 both}
@keyframes cmes-sweep{from{background-position:100% 0}to{background-position:0 0}}
.cmes-rail{position:absolute;left:12px;right:12px;top:65px;height:26px;border-radius:16px;background:var(--cme-track);touch-action:none;cursor:pointer;transition:background .25s ease}
.cmes-rail::before{content:"";position:absolute;inset:-6px -3px;border-radius:20px}
.cmes-rail:focus-visible{outline:2px solid var(--cme-fill);outline-offset:2px}
.cmes-fill,.cmes-sparks{position:absolute;inset:0 auto 0 0;width:calc((100% - 30px)*var(--cme-pos,0) + 15px);border-radius:13px 0 0 13px;overflow:hidden;pointer-events:none;transition:width .18s cubic-bezier(.2,.8,.2,1)}
.cmes-fill{background:var(--cme-fill);transition:width .18s cubic-bezier(.2,.8,.2,1),background .25s ease}
.cmes-popover.peak .cmes-fill{background:linear-gradient(90deg,#3b83f6 0%,#3d7bf3 20%,#6473fa 40%,#8d80fc 50%,#a779fe 65%,#9166fe 80%,#7448ee 100%);background-size:155% 100%;animation:cmes-colorflow 3.8s ease-in-out infinite alternate}
.cmes-popover.peak .cmes-fill::before{content:"";position:absolute;inset:-10px -40px;background:linear-gradient(100deg,transparent 18%,#ffffff08 35%,#ffffff30 48%,#ffffff06 66%,transparent 84%);animation:cmes-shimmer 4.5s ease-in-out infinite alternate}
@keyframes cmes-colorflow{from{background-position:0 0}to{background-position:100% 0}}
@keyframes cmes-shimmer{from{transform:translateX(-45%)}to{transform:translateX(45%)}}
.cmes-dot{position:absolute;top:11px;left:calc((100% - 30px)*var(--tick,0) + 15px);width:4px;height:4px;margin-left:-2px;border-radius:50%;background:var(--cme-dot);pointer-events:none;transition:background .18s ease,opacity .18s ease,transform .14s ease}
.cmes-dot.passed{background:var(--cme-dot-on)}
.cmes-popover.peak .cmes-dot{opacity:0}
.cmes-sparks{opacity:0;transition:width .18s cubic-bezier(.2,.8,.2,1),opacity .25s ease}
.cmes-popover.peak .cmes-sparks{opacity:1}
.cmes-sp{position:absolute;width:3px;height:3px;border-radius:50%;background:#fff;opacity:var(--b,1);transform:scale(var(--b,1));animation:cmes-drift var(--dur,3s) linear infinite;animation-delay:var(--delay,0s)}
@keyframes cmes-drift{0%{left:-4%;opacity:0}6%{opacity:var(--b,1)}94%{opacity:var(--b,1)}100%{left:104%;opacity:0}}
.cmes-bloom{position:absolute;left:calc(100% - 15px);top:13px;width:0;height:0;pointer-events:none;z-index:3}
.cmes-bp{position:absolute;left:0;top:0;width:var(--sz,4px);height:var(--sz,4px);margin-top:calc(var(--sz,4px) * -.5);margin-left:calc(var(--sz,4px) * -.5);border-radius:50%;background:#c9a9fb;box-shadow:0 0 6px #c9a9fb;opacity:0;animation:cmes-burst var(--bd,.62s) cubic-bezier(.15,.72,.25,1) var(--bdel,0s) 1 both}
@keyframes cmes-burst{0%{opacity:0;transform:translate(var(--x0,0px),var(--y0,0px)) scale(.4)}18%{opacity:var(--bmax,.95)}100%{opacity:0;transform:translate(var(--x1,0px),var(--y1,0px)) scale(.5)}}
.cmes-halo{position:absolute;left:0;top:0;width:52px;height:52px;margin:-26px 0 0 -26px;border-radius:50%;background:radial-gradient(circle,#c9a9fb 0%,transparent 66%);opacity:0;animation:cmes-haloRing .5s ease-out 1 both}
@keyframes cmes-haloRing{0%{opacity:.55;transform:scale(.24)}100%{opacity:0;transform:scale(1.55)}}
.cmes-knob{position:absolute;left:calc((100% - 30px)*var(--cme-pos,0));top:-2px;width:30px;height:30px;border-radius:50%;background:var(--cme-knob);box-shadow:var(--cme-knob-shadow);border:.5px solid var(--cme-border);pointer-events:none;z-index:2;transform:scale(1);transform-origin:50% 50%;transition:left .18s cubic-bezier(.2,.8,.2,1),transform .34s cubic-bezier(.34,1.56,.64,1)}
.cmes-rail.dragging .cmes-knob{transform:scale(1.16);transition:transform .14s cubic-bezier(.2,.9,.3,1.2)}
.cmes-rail.dragging .cmes-fill,.cmes-rail.dragging .cmes-sparks{transition:none}
.cmes-rail.dragging{cursor:grabbing}
.cmes-models{top:0;height:100%;padding:10px;overflow:hidden;display:flex;flex-direction:column}
.cmes-head{flex:none;display:flex;align-items:center;gap:6px;padding:2px 4px 8px}
.cmes-back{width:26px;height:26px;flex:none;display:grid;place-items:center;border-radius:8px;color:var(--cme-soft)}
.cmes-back:hover{background:var(--cme-hover);color:var(--cme-text)}
.cmes-back svg{width:13px;height:13px}
.cmes-title{font-size:14px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cmes-list{flex:1 1 auto;min-height:0;overflow-y:auto;overscroll-behavior:contain;padding:0 2px 4px}
.cmes-model{width:100%;display:flex;align-items:center;justify-content:space-between;gap:8px;color:var(--cme-text);font-size:14px;line-height:1.5;padding:9px 10px;border-radius:9px;text-align:left;user-select:none}
.cmes-model:hover,.cmes-model:focus-visible{background:var(--cme-hover);outline:none}
.cmes-modelNameRow{display:flex;align-items:center;gap:6px;min-width:0}
.cmes-modelNameRow>span:first-child{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cmes-cnt{flex:none;font-size:10.5px;color:var(--cme-muted);background:var(--cme-hover);border-radius:6px;padding:1px 6px}
.cmes-ck{width:15px;height:15px;flex:none;color:var(--cme-text);opacity:0}
.cmes-model.sel .cmes-ck{opacity:1}
.cmes-empty{color:var(--cme-soft);font-size:13px;padding:14px 10px;text-align:center}
.cmes-sr{position:absolute;width:1px;height:1px;padding:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.cmes-root.cmes-dark .cmes-warning{--cme-warnHi:#c39bff;--cme-warnLo:#f3e6ff}
html[data-cmes-native-busy="1"] [role="menu"]{opacity:0!important;pointer-events:none!important}
@media(prefers-reduced-motion:reduce){.cmes-sp{animation-duration:calc(var(--dur,3s)*2.6)}.cmes-bp{animation-duration:.01s;animation-delay:0s}.cmes-halo{animation-duration:.01s}.cmes-rail.dragging .cmes-knob{transform:scale(1.06);transition:none}}
`;

  function el(tag, cls, text) {
    const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n;
  }

  function buildUI() {
    if (document.getElementById("cmes-style")) return;
    const style = el("style", ""); style.id = "cmes-style"; style.textContent = CSS; document.head.append(style);
    root = el("div", "cmes-root"); root.id = ID; root.hidden = true;
    trigger = el("button", "cmes-trigger"); trigger.type = "button"; trigger.setAttribute("aria-haspopup", "dialog"); trigger.setAttribute("aria-expanded", "false");
    trigger.append(svg(ICONS.bolt, "cmes-bolt")); triggerCaption = el("span", "cmes-caption"); triggerEffort = el("span", "cmes-triggerEffort"); trigger.append(triggerCaption, triggerEffort, svg(ICONS.down, "cmes-chev"));
    popover = el("div", "cmes-popover closed"); popover.setAttribute("role", "dialog"); popover.setAttribute("aria-label", "Reasoning effort");
    effortPane = el("div", "cmes-pane cmes-main");
    resetBtn = el("button", "cmes-tool"); resetBtn.type = "button"; resetBtn.title = "Reset to the model default"; resetBtn.setAttribute("aria-label", "Reset reasoning effort"); resetBtn.append(svg(ICONS.reset)); resetBtn.addEventListener("click", resetEffort);
    const link = el("button", "cmes-modelLink"); link.type = "button"; link.setAttribute("aria-label", "Choose model"); const hd = el("span", "cmes-heading"); headingText = el("span", "", "High"); heading = hd; hd.append(headingText, svg(ICONS.down)); modelName = el("span", "cmes-modelName", "Model"); link.append(hd, modelName); link.addEventListener("click", () => { if (!state.busy) void openModelPane(); });
    warning = el("div", "cmes-warning"); warning.append(el("span", "", "Faster responses use more of your usage allowance"));
    rail = el("div", "cmes-rail"); rail.tabIndex = 0; rail.setAttribute("role", "slider"); rail.setAttribute("aria-label", "Reasoning effort");
    fill = el("div", "cmes-fill"); sparks = el("div", "cmes-sparks"); dots = el("div", ""); bloom = el("div", "cmes-bloom"); knob = el("div", "cmes-knob");
    for (let i = 0; i < 22; i++) { const s = el("span", "cmes-sp"); s.style.top = (8 + 84 * hash01(i * 13 + 5)).toFixed(1) + "%"; s.style.setProperty("--b", (0.5 + 0.5 * hash01(i * 7 + 3)).toFixed(2)); s.style.setProperty("--dur", (1.6 + 2.4 * hash01(i * 3 + 11)).toFixed(2) + "s"); s.style.setProperty("--delay", (-(i * PHI % 1) * 4).toFixed(2) + "s"); sparks.append(s); }
    rail.append(fill, sparks, dots, bloom, knob);
    rail.addEventListener("pointerdown", onRailDown); rail.addEventListener("keydown", onRailKey);
    effortPane.append(resetBtn, link, warning, rail);
    modelsPane = el("div", "cmes-pane cmes-models hidden"); const head = el("div", "cmes-head"); backBtn = el("button", "cmes-back"); backBtn.type = "button"; backBtn.setAttribute("aria-label", "Back"); backBtn.append(svg(ICONS.back)); backBtn.addEventListener("click", () => { state.pane = "effort"; render(); }); modelTitle = el("span", "cmes-title", "Models"); head.append(backBtn, modelTitle); modelList = el("div", "cmes-list"); modelsPane.append(head, modelList);
    popover.append(effortPane, modelsPane); root.append(trigger, popover); ariaLive = el("span", "cmes-sr"); ariaLive.setAttribute("aria-live", "polite"); root.append(ariaLive); document.documentElement.append(root);
    trigger.addEventListener("pointerdown", (e) => e.stopPropagation()); trigger.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); if (state.open) close(); else open(); });
    document.addEventListener("pointerdown", (e) => {
      // Submitting a level opens Claude's own menu invisibly for a moment.
      // Its synthetic pointer events are not an outside click on our popover.
      if (state.busy || state.nativeInternal) return;
      if (state.open && root && !root.contains(e.target)) close();
    }, true);
    document.addEventListener("keydown", onDocumentKey, true);
    addEventListener("resize", position, { passive: true }); addEventListener("scroll", position, { passive: true, capture: true });
  }

  function close() {
    state.open = false; state.pane = "effort"; state.toast = ""; clearTimeout(state.warningTimer); popover.classList.remove("message"); render();
  }

  async function open() {
    if (state.busy) return;
    state.open = true; state.pane = "effort"; state.toast = ""; render();
  }

  async function openModelPane() {
    state.pane = "models"; state.busy = true; render();
    try {
      const result = await inspectNativeMenu();
      if (result.models.length) state.models = result.models;
      if (result.efforts.length) state.efforts = result.efforts;
      if (result.currentModelId) state.modelId = result.currentModelId;
      if (result.currentEffort) state.effortId = result.currentEffort;
    } catch (error) {
      console.error("[" + ID + "]", error);
      state.models = [];
    } finally { state.busy = false; state.nativeInternal = false; render(); }
  }

  function onDocumentKey(e) {
    if (state.nativeInternal || !state.open) return;
    if (e.key === "Escape") {
      e.preventDefault(); e.stopPropagation();
      if (state.pane === "models") { state.pane = "effort"; render(); } else close();
    }
  }

  function render() {
    if (!root) return;
    state.dark = isDarkSurface(); root.classList.toggle("cmes-dark", state.dark);
    const id = effortId(); const fillColor = effortFill(id); const track = mixHex(state.dark ? DARK_RAIL : LIGHT_RAIL, fillColor, 0.22);
    popover.style.setProperty("--cme-fill", fillColor); popover.style.setProperty("--cme-track", track); popover.style.setProperty("--cme-ink", effortInk(id));
    trigger.style.setProperty("--cme-ink", effortInk(id)); triggerCaption.textContent = state.modelName; triggerEffort.textContent = LEVEL_TEXT[id] || id; trigger.setAttribute("aria-expanded", String(state.open));
    popover.classList.toggle("closed", !state.open); popover.classList.toggle("peak", id === "max"); popover.classList.toggle("message", Boolean(state.toast));
    effortPane.classList.toggle("hidden", state.pane !== "effort"); modelsPane.classList.toggle("hidden", state.pane !== "models");
    headingText.textContent = state.toast || LEVEL_TEXT[id] || id; heading.style.color = state.toast ? "var(--cme-text)" : effortInk(id); modelName.textContent = state.modelName;
    const index = effortIndex(); const fraction = state.efforts.length > 1 ? index / (state.efforts.length - 1) : 0;
    popover.style.setProperty("--cme-pos", fraction); rail.setAttribute("aria-valuemin", "0"); rail.setAttribute("aria-valuemax", String(Math.max(0, state.efforts.length - 1))); rail.setAttribute("aria-valuenow", String(index)); rail.setAttribute("aria-valuetext", LEVEL_TEXT[id] || id); rail.setAttribute("aria-disabled", String(state.busy || state.efforts.length < 2));
    dots.replaceChildren(); state.efforts.forEach((effort, i) => { const d = el("i", "cmes-dot" + (i <= index ? " passed" : "")); d.style.setProperty("--tick", state.efforts.length > 1 ? i / (state.efforts.length - 1) : 0); dots.append(d); });
    renderModels(); position();
  }

  function renderModels() {
    modelList.replaceChildren();
    if (!state.models.length) { modelList.append(el("div", "cmes-empty", state.busy ? "Loading models…" : "No models found")); return; }
    state.models.forEach((m) => {
      const row = el("button", "cmes-model" + (m.id === state.modelId ? " sel" : "")); row.type = "button"; row.disabled = state.busy; row.dataset.modelId = m.id;
      const left = el("span", "cmes-modelNameRow"); left.append(el("span", "", m.label)); const right = el("span", "cmes-modelNameRow"); right.append(el("span", "cmes-cnt", (state.efforts.length || 5) + " 档"), svg(ICONS.check, "cmes-ck")); row.append(left, right);
      row.addEventListener("click", () => chooseModel(m)); modelList.append(row);
    });
  }

  function setVisualFraction(fraction, previewIdx) {
    popover.style.setProperty("--cme-pos", clamp(fraction, 0, 1));
    const id = state.efforts[previewIdx]?.id || effortId(); const fillColor = effortFill(id); popover.style.setProperty("--cme-fill", fillColor); popover.style.setProperty("--cme-track", mixHex(state.dark ? DARK_RAIL : LIGHT_RAIL, fillColor, 0.22)); popover.style.setProperty("--cme-ink", effortInk(id)); popover.classList.toggle("peak", id === "max"); headingText.textContent = LEVEL_TEXT[id] || id; heading.style.color = effortInk(id);
    Array.from(dots.children).forEach((d, i) => d.classList.toggle("passed", i <= previewIdx));
  }

  let dragging = null;
  function onRailDown(e) {
    if (state.busy || state.efforts.length < 2 || e.button > 0) return;
    e.preventDefault(); rail.focus();
    const box = rail.getBoundingClientRect(); const old = effortIndex(); dragging = { box, lastFraction: 0, lastIndex: old, moved: false };
    state.toast = ""; clearTimeout(state.warningTimer); popover.classList.remove("message"); rail.classList.add("dragging");
    moveDrag(e.clientX); document.addEventListener("pointermove", onDragMove, true); document.addEventListener("pointerup", onDragUp, true); document.addEventListener("pointercancel", onDragUp, true);
  }
  function fractionAt(clientX) { const b = dragging.box; return clamp((clientX - b.left - 15) / Math.max(1, b.width - 30), 0, 1); }
  function moveDrag(clientX) {
    if (!dragging) return; const f = fractionAt(clientX); const idx = Math.round(f * (state.efforts.length - 1)); dragging.lastFraction = f; dragging.lastIndex = idx; dragging.moved = true; setVisualFraction(f, idx);
    if (idx !== dragging.enteredIndex) { dragging.enteredIndex = idx; if (idx === state.efforts.length - 1 && state.efforts[idx]?.id === "max") { fireBloom(); showWarning(); } }
  }
  function onDragMove(e) { if (dragging) { e.preventDefault(); moveDrag(e.clientX); } }
  function onDragUp(e) {
    if (!dragging) return; const final = dragging; dragging = null; document.removeEventListener("pointermove", onDragMove, true); document.removeEventListener("pointerup", onDragUp, true); document.removeEventListener("pointercancel", onDragUp, true); rail.classList.remove("dragging");
    const snapped = final.lastIndex / Math.max(1, state.efforts.length - 1); setVisualFraction(snapped, final.lastIndex); const target = state.efforts[final.lastIndex]?.id; if (target && target !== state.effortId) selectEffort(target);
  }
  function onRailKey(e) {
    if (state.busy || state.efforts.length < 2) return; let next = effortIndex();
    if (e.key === "ArrowLeft" || e.key === "ArrowDown") next--; else if (e.key === "ArrowRight" || e.key === "ArrowUp") next++; else if (e.key === "Home") next = 0; else if (e.key === "End") next = state.efforts.length - 1; else return;
    e.preventDefault(); next = clamp(next, 0, state.efforts.length - 1); const target = state.efforts[next]?.id; if (!target) return; state.effortId = target; setVisualFraction(next / (state.efforts.length - 1), next); render(); if (target === "max") { fireBloom(); showWarning(); } selectEffort(target);
  }

  function fireBloom() {
    bloom.replaceChildren(); const halo = el("i", "cmes-halo"); bloom.append(halo);
    for (let i = 0; i < 18; i++) {
      const side = i % 2 === 0 ? 1 : -1; const t = hash01(i * 5 + 2); const deg = side > 0 ? 108 + 56 * t : 180 + (72 - 56 * t); const ang = deg * Math.PI / 180; const near = 9 + 5 * hash01(i * 11 + 7); const far = 0.72 + 0.55 * hash01(i * 17 + 3); const rx = 34 + 12 * hash01(i * 23 + 13); const ry = 20 + 9 * hash01(i * 29 + 19); const m = el("i", "cmes-bp");
      m.style.setProperty("--x0", (Math.cos(ang) * near).toFixed(1) + "px"); m.style.setProperty("--y0", (Math.sin(ang) * near).toFixed(1) + "px"); m.style.setProperty("--x1", (Math.cos(ang) * rx * far).toFixed(1) + "px"); m.style.setProperty("--y1", (Math.sin(ang) * ry * far).toFixed(1) + "px"); m.style.setProperty("--sz", (3.4 + 2.6 * hash01(i * 31 + 5)).toFixed(1) + "px"); m.style.setProperty("--bmax", (0.70 + 0.30 * hash01(i * 37 + 23)).toFixed(2)); m.style.setProperty("--bd", (0.6 + 0.3 * hash01(i * 41 + 11)).toFixed(2) + "s"); m.style.setProperty("--bdel", (0.05 * hash01(i * 43 + 17)).toFixed(3) + "s"); bloom.append(m);
    }
    setTimeout(() => bloom.replaceChildren(), 950);
  }
  function showWarning() { state.toast = "Faster responses use more of your usage allowance"; popover.classList.add("message"); clearTimeout(state.warningTimer); ariaLive.textContent = state.toast; state.warningTimer = setTimeout(() => { state.toast = ""; popover.classList.remove("message"); render(); }, 1800); }

  async function inspectNativeMenu() {
    const menu = await openNativeMain();
    const rows = Array.from(menu.querySelectorAll('[role="menuitemradio"][data-model-id]'));
    const models = rows.map((row) => {
      const id = row.getAttribute("data-model-id");
      // Read the first visible leaf text from Claude's semantic menu row.
      // Never hard-code provider/model names: they belong to the local user.
      const leaves = Array.from(row.querySelectorAll("*")).filter((node) => node.children.length === 0 && (node.textContent || "").trim()).map((node) => node.textContent.replace(/\s+/g, " ").trim()).filter((text) => !/^[1-9]$/.test(text));
      let label = leaves[0] || "Model";
      if (label.length > 64) label = label.slice(0, 64);
      return { id, label, checked: row.getAttribute("aria-checked") === "true" };
    });
    const currentModelId = models.find((m) => m.checked)?.id || models[0]?.id || null;
    const effortItem = Array.from(menu.querySelectorAll('[role="menuitem"][aria-haspopup="menu"]')).find((x) => /Effort|推理强度|思考强度/i.test(x.textContent || ""));
    let efforts = [];
    if (effortItem) {
      activate(effortItem);
      const found = await waitFor(() => { const list = Array.from(document.querySelectorAll('[role="menuitemradio"][data-effort-id]')); return list.length ? list : null; }, 1500);
      if (found) efforts = found.map((r) => ({ id: r.getAttribute("data-effort-id"), checked: r.getAttribute("aria-checked") === "true" }));
    }
    await closeNativeMenu();
    return { models, efforts: efforts.length ? efforts : state.efforts, currentModelId, currentEffort: efforts.find((e) => e.checked)?.id || null };
  }

  async function waitFor(fn, timeout = 1800) { const until = Date.now() + timeout; while (Date.now() < until) { try { const v = fn(); if (v) return v; } catch {} await delay(30); } return null; }
  function activate(el) {
    const r = el.getBoundingClientRect(); const init = { bubbles: true, cancelable: true, composed: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, button: 0, buttons: 1, pointerId: 1, pointerType: "mouse", isPrimary: true };
    try { el.dispatchEvent(new PointerEvent("pointerdown", init)); } catch {}
    try { el.dispatchEvent(new MouseEvent("mousedown", init)); } catch {}
    try { el.dispatchEvent(new PointerEvent("pointerup", { ...init, buttons: 0 })); } catch {}
    try { el.dispatchEvent(new MouseEvent("mouseup", { ...init, buttons: 0 })); } catch {}
    el.click();
  }
  function busyNative(on) {
    state.nativeInternal = on; state.busy = on;
    if (on) document.documentElement.setAttribute("data-cmes-native-busy", "1");
    else { document.documentElement.removeAttribute("data-cmes-native-busy"); syncFromNative(); }
  }
  async function openNativeMain() {
    const btn = findNativeButton(); if (!btn) throw new Error("Claude model button not found");
    busyNative(true); await delay(20);
    // Settle any submenu left over from a previous gesture before reopening.
    for (let i = 0; i < 2 && document.querySelector('[data-model-id], [data-effort-id]'); i++) {
      document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", code: "Escape", keyCode: 27, bubbles: true, cancelable: true }));
      await delay(70);
    }
    btn.click();
    const menu = await waitFor(() => Array.from(document.querySelectorAll('[role="menu"]')).find((m) => m.querySelector('[role="menuitemradio"][data-model-id]')), 1800);
    if (!menu) throw new Error("Claude model menu did not open"); return menu;
  }
  async function closeNativeMenu() {
    try {
      for (let i = 0; i < 3 && document.querySelector('[data-model-id], [data-effort-id], [role="menu"]'); i++) {
        document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", code: "Escape", keyCode: 27, bubbles: true, cancelable: true }));
        await delay(85);
      }
    } finally { busyNative(false); }
  }
  async function reopenEffortRow(id) {
    const menu = await openNativeMain(); const effortItem = Array.from(menu.querySelectorAll('[role="menuitem"][aria-haspopup="menu"]')).find((x) => /Effort|推理强度|思考强度/i.test(x.textContent || "")); if (!effortItem) throw new Error("Claude effort submenu not found"); activate(effortItem); const row = await waitFor(() => document.querySelector('[role="menuitemradio"][data-effort-id="' + id + '"]'), 1600); if (!row) throw new Error("Effort level is not available: " + id); return row;
  }

  async function selectEffort(id) {
    if (state.busy) return; const previous = state.effortId; state.effortId = id; state.busy = true; render();
    try { const row = await reopenEffortRow(id); activate(row); await delay(220); await closeNativeMenu(); state.effortId = id; }
    catch (error) { console.error("[" + ID + "]", error); state.effortId = previous; state.debug = String(error && error.message || error); ariaLive.textContent = "Effort error: " + state.debug; state.toast = "Strength change failed"; setTimeout(() => { state.toast = ""; render(); }, 1600); }
    finally { state.busy = false; state.nativeInternal = false; render(); }
  }

  async function resetEffort() { if (state.busy) return; const preferred = state.efforts.find((e) => e.id === "high")?.id || state.efforts[Math.floor(state.efforts.length / 2)]?.id; if (preferred) { state.effortId = preferred; render(); await selectEffort(preferred); } }

  async function chooseModel(model) {
    if (state.busy || model.id === state.modelId) { state.pane = "effort"; render(); return; }
    state.busy = true; renderModels();
    try {
      const menu = await openNativeMain(); const row = menu.querySelector('[role="menuitemradio"][data-model-id="' + model.id + '"]'); if (!row) throw new Error("Model row disappeared"); activate(row); await delay(220); await closeNativeMenu();
      state.modelId = model.id; state.modelName = model.label; state.pane = "effort"; const parsed = parseNativeLabel(findNativeButton()); state.effortId = parsed.effortId; ariaLive.textContent = "Model changed to " + model.label;
    } catch (error) { console.error("[" + ID + "]", error); state.toast = "Model change failed"; setTimeout(() => { state.toast = ""; render(); }, 1600); }
    finally { state.busy = false; state.nativeInternal = false; render(); }
  }

  function start() {
    buildUI(); syncFromNative(); [100, 350, 900, 1800].forEach((ms) => setTimeout(syncFromNative, ms)); setInterval(syncFromNative, 500);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, { once: true }); else start();
})();
