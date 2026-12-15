(()=>{
"use strict";
const ws=document.querySelector("#workspace"),tools=document.querySelector("#nexus-tools"),content=document.querySelector("#page-content");if(!ws||!tools||!content)return;
const E=(tag,text)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;return n};
const identity=()=>!ws.classList.contains("hidden")&&ws.style.display!=="none"&&typeof activeUser!=="undefined"&&activeUser?.id&&typeof activeTeamKey!=="undefined"&&activeTeamKey?activeUser.id+":"+activeTeamKey:"";
const colorPalette = [
  ["Paper", ""], ["Sage", "#e1ead9"], ["Sky", "#deebf6"],
  ["Blush", "#f4e1e8"], ["Lavender", "#eae2f6"], ["Peach", "#f8e5d6"],
];
const defaults=()=>({note:"",tasks:[],skin:"violet",backgroundColor:"",boxColor:"",sidebarColor:"",motion:true,widgets:{},order:["kpis","activity","quote","welcome","launchpad"],best:0,focusCount:0,focusEnd:0,seen:[],badges:[],ball:"classic"});
let audio=null,noise=null,teamSummary=null,summaryAt=0;let owner="",s=defaults(),game=null,request=0,cache=[],loaded=false;
const launch = E("button", "My Space");
launch.type = "button";
launch.className = "nexus-tool bc4-launch";
launch.hidden = true;
launch.setAttribute("aria-expanded", "false");
launch.setAttribute("aria-controls", "bc-personal-space");
tools.append(launch);
const panel=E("section");panel.className="bc4-panel";panel.id="bc-personal-space";panel.hidden=true;panel.setAttribute("aria-label","Personal workspace tools");ws.append(panel);
panel.innerHTML='<header><div><h2>My Space</h2></div><button data-close aria-label="Close personal workspace">×</button></header><nav aria-label="Personal tools"></nav><main></main><footer>Personal settings and notes are saved in this browser.</footer>';
panel.insertAdjacentHTML("beforeend", '<img class="paper-drawer-cat" src="./copy-cat-nudge.webp" width="320" height="320" alt="" aria-hidden="true" decoding="async">');
const q=x=>panel.querySelector(x),main=q("main"),nav=q("nav");let tab="Briefing";
const tabs = ["Briefing", "PPH", "Shift timer", "Search", "Notes", "Focus", "Arcade", "Settings", "Badges", "Alerts"];
let shiftTools = null;
function button(label,fn,host=main){const b=E("button",label);b.type="button";b.onclick=()=>{if(owner&&identity()===owner)fn()};host.append(b);return b}
function save(){if(!owner||identity()!==owner)return;try{localStorage.setItem("bc4:"+owner,JSON.stringify(s))}catch{q("footer").textContent="Storage unavailable; changes are temporary."}}
function navs(){return [...document.querySelectorAll("#nav button[data-page]")].filter(b=>!b.hidden&&!b.disabled&&!b.classList.contains("hidden")&&getComputedStyle(b).display!=="none"&&getComputedStyle(b).visibility!=="hidden")}
function go(page){const b=navs().find(b=>b.dataset.page===page);if(b){close(true);b.click()}}
function title(t,desc){main.append(E("h3",t),E("p",desc))}
function normalizeColor(value) {
  return typeof value === "string" && /^#[\da-f]{6}$/i.test(value) ? value.toLowerCase() : "";
}
function paperTint(color) {
  if (!color) return "";
  const channels = [1, 3, 5].map(start => Number.parseInt(color.slice(start, start + 2), 16));
  const darkest = Math.min(...channels);
  // Blend darker colors with white to keep workspace text legible.
  const minimum = 212;
  if (darkest >= minimum) return color;
  const white = (minimum - darkest) / (255 - darkest);
  const tinted = channels.map(channel => Math.round(channel + (255 - channel) * white));
  return "rgb(" + tinted.join(", ") + ")";
}
function applyColors() {
  const background = paperTint(s.backgroundColor);
  const box = paperTint(s.boxColor);
  ws.style.setProperty("--bc4-workspace-background", background ? "var(--paper-grain), " + background : "");
  ws.style.setProperty("--bc4-desk-tint", background);
  ws.style.setProperty("--bc4-sidebar-color", paperTint(s.sidebarColor));
  const root = document.documentElement;
  root.style.setProperty("--bc4-box-color", box);
  root.toggleAttribute("data-bc4-box-color", Boolean(box));
}
function apply() {
  ws.dataset.bc4skin = s.skin;
  ws.dataset.bc4motion = s.motion ? "on" : "off";
  applyColors();
  const selectors = {
    kpis: ".bc-overview-kpis", activity: ".bc-overview-activity", quote: ".bc-overview-quote",
    welcome: ".bc-overview-welcome", launchpad: ".nexus-launchpad"
  };
  for (const [key, selector] of Object.entries(selectors)) {
    const widget = content.querySelector(selector);
    if (widget) {
      widget.classList.toggle("bc4-widget-hidden", s.widgets[key] === false);
      widget.style.order = String(s.order.indexOf(key));
    }
  }
  const lower = content.querySelector(".bc-overview-lower");
  if (lower) {
    lower.classList.toggle("bc4-widget-hidden", s.widgets.activity === false && s.widgets.quote === false);
    lower.style.order = String(Math.min(s.order.indexOf("activity"), s.order.indexOf("quote")));
  }
}
function badge(id){if(!s.badges.includes(id)){s.badges.push(id);save()}}
function stopSound(){if(noise){try{noise.stop()}catch{}noise=null}if(audio){audio.close().catch(()=>{});audio=null}}
function close(animate = false) {
  stopSound();
  game = null;
  launch.setAttribute("aria-expanded", "false");
  if (animate && !panel.hidden) paperMotion.exitPanel(panel, () => { panel.hidden = true; }, 285);
  else {
    paperMotion.resetPanel(panel);
    panel.hidden = true;
  }
}
function sync() {
  const key = identity();
  if (key === owner) return;
  close();
  request++;
  owner = key;
  s = defaults();
  cache = [];
  loaded = false;
  teamSummary = null;
  summaryAt = 0;
  main.replaceChildren();
  shiftTools = key ? createShiftTools(key, () => identity() === key) : null;
  launch.hidden = !key;
  if (key) {
    try {
      const saved = JSON.parse(localStorage.getItem("bc4:" + key) || "null");
      if (saved) s = { ...s, ...saved, sidebarColor: saved.sidebarColor ?? saved.boxColor ?? "" };
    } catch {}
    s.backgroundColor = normalizeColor(s.backgroundColor);
    s.boxColor = normalizeColor(s.boxColor);
    s.sidebarColor = normalizeColor(s.sidebarColor);
    apply();
  } else {
    delete ws.dataset.bc4skin;
    delete ws.dataset.bc4motion;
    applyColors();
    content.querySelectorAll(".bc4-widget-hidden").forEach((node) => node.classList.remove("bc4-widget-hidden"));
  }
}
function colorSetting(label, key, paperColor) {
  const fieldset = E("fieldset");
  fieldset.className = "bc4-background";
  const swatches = E("div");
  swatches.className = "bc4-background-swatches";
  const picker = E("input");
  picker.type = "color";
  picker.value = s[key] || paperColor;
  picker.setAttribute("aria-label", "Custom " + label.toLowerCase());
  const custom = E("label", "Custom tint");
  custom.className = "bc4-custom-background";
  custom.append(picker);

  function choose(color) {
    s[key] = color;
    picker.value = color || paperColor;
    for (const swatch of swatches.querySelectorAll("button")) {
      swatch.setAttribute("aria-pressed", String(swatch.value === color));
    }
    save();
    applyColors();
  }

  for (const [name, color] of colorPalette) {
    const swatch = button(name, () => choose(color), swatches);
    swatch.value = color;
    swatch.setAttribute("aria-pressed", String(s[key] === color));
    const chip = E("span");
    chip.setAttribute("aria-hidden", "true");
    chip.style.backgroundColor = color || paperColor;
    swatch.prepend(chip);
  }
  picker.onchange = () => {
    if (identity() !== owner || !picker.isConnected) return;
    const color = normalizeColor(picker.value);
    if (color) choose(color);
  };
  fieldset.append(E("legend", label), swatches, custom);
  return fieldset;
}
function render(t){stopSound();if(!owner||identity()!==owner)return;tab=t;game=null;main.replaceChildren();nav.querySelectorAll("button").forEach(b=>b.setAttribute("aria-pressed",String(b.textContent===t)));
if (t === "Briefing") {
  title("Your shift briefing", "Your schedule and team activity.");
  const shift = shiftTools.summary();
  main.append(
    E("p", "PPH: " + shift.pph),
    E("p", "Shift (ET): " + shift.schedule),
    E("p", "Open personal tasks: " + s.tasks.filter((task) => !task.done).length)
  );
  button("Open coaching", () => go("coaching"));
  const summary = E("div", "Loading team activity…");
  main.append(summary);
  loadSummary(summary, t);
}
if (t === "PPH" || t === "Shift timer") {
  if (t === "PPH") title("PPH calculator", "Log your batches and exclude IC time.");
  else title("Shift timer", "Set your Eastern Time schedule and track breaks.");
  shiftTools.render(main, t);
}
if(t==="Notes"){title("Personal scratchpad","Do not store confidential records or credentials. Notes are not encrypted.");const a=E("textarea");a.maxLength=5000;a.value=s.note;a.placeholder="Personal notes";a.setAttribute("aria-label","Personal notes");a.oninput=()=>{if(identity()===owner){s.note=a.value;save()}};main.append(a);const form=E("form"),input=E("input");input.placeholder="Add a personal task";input.maxLength=180;input.required=true;form.append(input,E("button","Add"));form.onsubmit=e=>{e.preventDefault();if(identity()!==owner||!input.value.trim()||s.tasks.length>=100)return;s.tasks.push({text:input.value.trim(),done:false});save();render(t)};main.append(form);s.tasks.forEach((task,i)=>{const row=E("div");row.className="bc4-row";const c=E("input");c.type="checkbox";c.checked=task.done;c.setAttribute("aria-label",task.text);c.onchange=()=>{if(identity()!==owner)return;task.done=c.checked;if(c.checked)badge("Task finisher");save()};row.append(c,E("span",task.text));button("Remove",()=>{s.tasks.splice(i,1);save();render(t)},row);main.append(row)})}
if(t==="Focus"){title("Deep focus room","A quiet, optional personal timer. Sound is generated locally.");const clock=E("strong");clock.id="bc4-clock";main.append(clock);const m=E("input");m.type="number";m.min=1;m.max=120;m.value=25;m.setAttribute("aria-label","Focus minutes");main.append(m);button("Start focus",()=>{const v=Number(m.value);if(v>=1&&v<=120){s.focusEnd=Date.now()+v*60000;save();tick()}});button("Cancel",()=>{s.focusEnd=0;stopSound();save();tick()});button("Play soft noise",async()=>{stopSound();const A=window.AudioContext||window.webkitAudioContext;if(!A)return;try{audio=new A();const buffer=audio.createBuffer(1,audio.sampleRate*2,audio.sampleRate),d=buffer.getChannelData(0);let last=0;for(let i=0;i<d.length;i++){last=(last+0.02*(Math.random()*2-1))/1.02;d[i]=last*3.5}noise=audio.createBufferSource();noise.buffer=buffer;noise.loop=true;const gain=audio.createGain();gain.gain.value=.12;noise.connect(gain).connect(audio.destination);noise.start();await audio.resume()}catch{stopSound()}});button("Stop sound",stopSound);tick()}
if (t === "Settings") {
  title("Workspace settings", "Choose your colors and arrange your dashboard.");
  const select = E("select");
  const accentLabel = E("label", "Accent color");
  accentLabel.htmlFor = "bc4-accent";
  select.id = "bc4-accent";
  for (const [value, label] of [["violet", "Violet"], ["cyan", "Blue"], ["rose", "Rose"], ["gold", "Gold"]]) {
    const option = E("option", label);
    option.value = value;
    select.append(option);
  }
  select.value = s.skin;
  select.onchange = () => {
    if (identity() !== owner) return;
    s.skin = select.value;
    save();
    apply();
  };
  main.append(
    accentLabel, select,
    colorSetting("Background color", "backgroundColor", "#f6efe3"),
    colorSetting("Box color", "boxColor", "#fffcf5"),
    colorSetting("Sidebar color", "sidebarColor", "#fbf5ea"),
  );

  button(s.motion ? "Pause arcade animation" : "Enable arcade animation", () => {
    s.motion = !s.motion;
    save();
    apply();
    render(t);
  });
  for (const key of s.order) {
    const row = E("div");
    row.className = "bc4-row";
    const checkbox = E("input");
    checkbox.type = "checkbox";
    checkbox.checked = s.widgets[key] !== false;
    checkbox.setAttribute("aria-label", "Show " + key);
    checkbox.onchange = () => {
      if (identity() !== owner) return;
      s.widgets[key] = checkbox.checked;
      save();
      apply();
    };
    row.append(checkbox, E("span", key));
    button("Move up", () => {
      const index = s.order.indexOf(key);
      if (index > 0) {
        [s.order[index - 1], s.order[index]] = [s.order[index], s.order[index - 1]];
        save();
        apply();
        render(t);
      }
    }, row);
    main.append(row);
  }
  button("Restore dashboard", () => {
    s.widgets = {};
    s.order = defaults().order;
    save();
    apply();
    render(t);
  });
}
if(t==="Badges"){title("Personal achievements","Local milestones, not official performance records.");if(shiftTools.summary().batchCount)badge("First batch");if(s.best>=5)badge("Arcade five");if(s.focusCount)badge("Focus finisher");main.append(E("p",s.badges.length?s.badges.join(" · "):"Complete a task, focus session or arcade challenge to earn a badge."))}
if(t==="Alerts"){title("Personal notifications","Your reminders and team activity.");const {breakEnd}=shiftTools.summary();if(breakEnd&&breakEnd<=Date.now())main.append(E("p","Your break timer has ended."));if(s.focusCount)main.append(E("p",s.focusCount+" focus sessions completed."));main.append(E("p",s.tasks.filter(x=>!x.done).length+" unfinished personal tasks."));const summary=E("div","Loading team activity…");main.append(summary);loadSummary(summary,t);button("Open coaching",()=>go("coaching"))}
if(t==="Search"){title("Universal search","Find available workspace tools, templates and links. Search stays in this browser.");const input=E("input");input.type="search";input.placeholder="Search workspace";input.setAttribute("aria-label","Search workspace");const results=E("div");main.append(input,results);const draw=()=>{results.replaceChildren();const term=input.value.trim().toLowerCase();for(const b of navs()){const label=b.textContent.trim();if(!term||label.toLowerCase().includes(term))button(label,()=>go(b.dataset.page),results)}if(term)for(const x of cache.filter(x=>x.title.toLowerCase().includes(term)).slice(0,30))button(x.title+" · "+x.label,()=>go(x.page),results);if(!results.children.length)results.append(E("p",loaded?"No matches.":"Searching available resources…"))};input.oninput=draw;draw();const token=++request,k=owner,team=activeTeamKey;Promise.all([["bc-ai-comment-template","team_bc_ai_comment_templates","Template"],["quick-links","team_quick_links","Link"]].filter(([page])=>navs().some(b=>b.dataset.page===page)).map(async([page,table,label])=>{const {data,error}=await supabaseClient.from(table).select("title").eq("team_key",team).limit(300);return error?[]:(data||[]).map(x=>({page,label,title:String(x.title||"")}))})).then(rows=>{if(token===request&&identity()===k&&owner===k&&tab===t&&!panel.hidden){cache=rows.flat();loaded=true;draw()}}).catch(()=>{if(token===request&&identity()===k&&tab===t){loaded=true;draw()}})}
if(t==="Arcade"){title("Basketball Arcade","A separate practice challenge. No photo uploads or team records.");main.append(E("p","Personal best: "+s.best));const ball=E("div",({classic:"🏀",moon:"🌕",star:"🌟"})[s.ball]||"🏀");ball.className="bc41-ball";main.append(ball);const skin=E("select");for(const v of ["classic","moon","star"]){const o=E("option",v);o.value=v;skin.append(o)}skin.value=s.ball;skin.setAttribute("aria-label","Arcade ball skin");skin.onchange=()=>{if(identity()===owner){s.ball=skin.value;save();ball.textContent=({classic:"🏀",moon:"🌕",star:"🌟"})[s.ball]}};main.append(skin);const status=E("p","Start a 10-shot timing challenge."),meter=E("progress");meter.max=100;meter.value=0;main.append(status,meter);button("Start challenge",()=>{game={shots:0,score:0,start:performance.now()};status.textContent="Release in the green zone (42–58%)."});button("Shoot",()=>{if(!game)return;const v=power();game.shots++;if(v>=42&&v<=58)game.score++;ball.classList.remove("bc41-shot");void ball.offsetWidth;ball.classList.add("bc41-shot");status.textContent=game.score+" / "+game.shots+" baskets";if(game.shots===10){s.best=Math.max(s.best,game.score);if(game.score>=5)badge("Arcade five");save();status.textContent+=" · Best: "+s.best;game=null}});gameMeter=meter}
}
async function loadSummary(host,t){const k=owner,team=activeTeamKey;const draw=()=>{if(identity()!==k||tab!==t||!host.isConnected)return;host.replaceChildren();if(!teamSummary){host.append(E("p","Team activity unavailable."));return;}for(const line of teamSummary)host.append(E("p",line));host.append(E("small","Team-wide counts, not personal assignments."))};if(teamSummary&&Date.now()-summaryAt<60000){draw();return}try{const now=new Date().toISOString(),end=new Date(Date.now()+86400000).toISOString();const queries=[];if(navs().some(b=>b.dataset.page==="coaching"))queries.push(["Coaching sessions in next 24h",supabaseClient.from("team_coaching").select("id",{count:"exact",head:true}).eq("team_key",team).gte("scheduled_at",now).lt("scheduled_at",end)]);const rows=await Promise.all(queries.map(async([label,q])=>{const x=await q;return label+": "+(x.error?"Unavailable":x.count??0)}));if(identity()!==k||owner!==k)return;teamSummary=rows;summaryAt=Date.now();draw()}catch{draw()}}
let gameMeter=null;function power(){return game?50+50*Math.sin((performance.now()-game.start)/380):0}
function tick(){sync();if(document.hidden)stopSound();if(!owner)return;shiftTools.tick();if(s.focusEnd&&Date.now()>=s.focusEnd){s.focusEnd=0;stopSound();s.focusCount++;badge("Focus finisher");save()}const c=q("#bc4-clock");if(c){const sec=Math.max(0,Math.ceil((s.focusEnd-Date.now())/1000));c.textContent=s.focusEnd?Math.floor(sec/60)+":"+String(sec%60).padStart(2,"0"):"Ready"}}
for (const name of tabs) button(name, () => render(name), nav);
function dismiss() {
  close(true);
  launch.focus();
}
q("[data-close]").onclick = dismiss;
launch.onclick = () => {
  sync();
  if (!owner) return;
  if (!panel.hidden && panel.dataset.paperMotion !== "closing") {
    dismiss();
    return;
  }
  panel.hidden = false;
  launch.setAttribute("aria-expanded", "true");
  paperMotion.enterPanel(panel);
  render("Briefing");
  q("[data-close]").focus();
};
panel.addEventListener("keydown", (event) => { if (event.key === "Escape") dismiss(); });
new MutationObserver(() => {
  sync();
  if (owner) apply();
}).observe(content, { childList: true, subtree: true });
setInterval(tick, 1000);
setInterval(() => {
  if (game && gameMeter && !panel.hidden && identity() === owner) gameMeter.value = power();
}, 40);
sync();
})();
