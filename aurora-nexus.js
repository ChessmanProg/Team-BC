/* Workspace navigation uses the visible navigation controls and their existing handlers. */
(()=>{
"use strict";
const root=document.documentElement, ws=document.getElementById("workspace");
const nav=document.getElementById("nav"), content=document.getElementById("page-content");
const crumb=document.getElementById("crumb");
if(!ws||!nav||!content||!crumb)return;
const icons={
 overview:'<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
 agents:'<circle cx="9" cy="8" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2M16 5a3 3 0 0 1 0 6m2 4a5 5 0 0 1 3 5"/>',
 coaching:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18m-13 5 2 2 4-4"/>',
 "ic-logs":'<path d="M4 4h16v16H4zM8 8h8M8 12h8M8 16h4"/><path d="M2 7h4m-4 10h4"/>',
 "quick-links":'<path d="M10 13a4 4 0 0 0 6 .5l4-4a4 4 0 0 0-5.7-5.7l-2.1 2.1M14 11a4 4 0 0 0-6-.5l-4 4a4 4 0 0 0 5.7 5.7l2.1-2.1"/>',
 "bc-ai":'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3v18M5.6 5.6a9 9 0 0 1 0 12.8m12.8-12.8a9 9 0 0 0 0 12.8"/>',
 "bc-ai-comment-template":'<path d="M4 5h16v12H9l-5 4zM8 9h8m-8 4h5"/>',
 "irr-bc-markdowns":'<path d="M3 4h7l10 10-6 6L3 9zM7 7h.01"/>',
 "official-brand-website":'<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/>',
 "team-requests":'<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m3 7 9 6 9-6"/>',
 search:'<circle cx="10.5" cy="10.5" r="6"/><path d="m15 15 5 5"/>',
 focus:'<path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5"/><circle cx="12" cy="12" r="3"/>',
 arrow:'<path d="M4 12h15m-6-6 6 6-6 6"/>',
 copy:'<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V4H4v12h4"/>',
 switch:'<path d="M3 8h18m-5-5 5 5-5 5M21 16H3m5-5-5 5 5 5"/>',
 logout:'<path d="M10 4H4v16h6m5-12 4 4-4 4m-7-4h11"/>'
};
const descriptions={
 desk:["Desk","Open folders and favorites"],
 overview:["Overview","Your workspace at a glance"],
 agents:["Agents","Find team members and profiles"],
 coaching:["Coaching","Schedules and meeting links"],
 "ic-logs":["IC Logs","Review records and interactions"],
 "quick-links":["Quick Links","Your team’s useful resources"],
 "bc-ai":["Photo Court","Shoot, upload and browse photos"],
 "bc-ai-comment-template":["Comment Templates","Find and copy team templates"],
 "bc-ai-comments":["BC AI Comments","Find and copy team comments"],
 "irr-bc-markdowns":["IRR/BC Markdowns","Save and review markdowns"],
 "official-brand-website":["Official Brand Website","Find and save official brand links"],
 "team-requests":["Team requests","Review team membership requests"]
};
function element(tag,className,text){
 const node=document.createElement(tag);if(className)node.className=className;if(text!==undefined)node.textContent=text;return node;
}
function glyph(name,className="nexus-icon"){
 const span=element("span",className);span.setAttribute("aria-hidden","true");
 const svg=document.createElementNS("http://www.w3.org/2000/svg","svg");
 svg.setAttribute("viewBox","0 0 24 24");svg.setAttribute("fill","none");svg.setAttribute("stroke","currentColor");svg.setAttribute("stroke-width","1.75");svg.setAttribute("stroke-linecap","round");svg.setAttribute("stroke-linejoin","round");
 // This is a fixed, local icon dictionary; no team or user content enters markup.
 svg.innerHTML=icons[name==="desk"?"overview":name]||icons.arrow;span.append(svg);return span;
}
function button(className,label,icon){
 const b=element("button",className);b.type="button";if(icon)b.append(glyph(icon));b.append(element("span","",label));return b;
}
function workspaceOpen(){return !ws.classList.contains("hidden")&&ws.style.display!=="none"}
function navButtons(){return [...nav.querySelectorAll("button[data-page]")].filter(b=>!b.classList.contains("hidden")&&!b.disabled&&!b.hidden&&b.getAttribute("aria-hidden")!=="true"&&getComputedStyle(b).display!=="none")}
function allowed(page){return navButtons().find(b=>b.dataset.page===page)}
function go(page){
 if(!workspaceOpen())return false;
 const b=allowed(page);if(!b)return false;
 if(!b.classList.contains("active"))b.click();
 if(window.matchMedia("(max-width: 760px)").matches)window.scrollTo({top:0,behavior:"instant"});
 return true;
}
for(const b of [...nav.querySelectorAll("button[data-page]"),document.getElementById("back-teams"),document.getElementById("back-login")].filter(Boolean)){
 const label=b.querySelector("span");if(!label)continue;
 const key=b.dataset.page||(b.id==="back-teams"?"switch":"logout");
 for(const n of [...b.childNodes])if(n.nodeType===Node.TEXT_NODE)n.remove();
 b.prepend(glyph(key,"nexus-nav-icon"));
}
function syncNav(){
 for(const b of nav.querySelectorAll("button[data-page]")){
  if(b.classList.contains("active"))b.setAttribute("aria-current","page");else b.removeAttribute("aria-current");
 }
}
const tools=document.getElementById("nexus-tools");
const commandButton=button("nexus-tool","Find","search");
commandButton.id="nexus-command-open";commandButton.setAttribute("aria-haspopup","dialog");commandButton.title="Find a workspace section (Ctrl or Command + K)";
commandButton.append(element("kbd","","Ctrl K"));
const focusButton=button("nexus-tool","Focus","focus");focusButton.id="nexus-focus-toggle";focusButton.setAttribute("aria-pressed","false");focusButton.title="Reduce motion and hide the daily quote";
tools?.prepend(commandButton);
document.getElementById("workspace-view-options")?.prepend(focusButton);
let focusMode=false;
try{focusMode=localStorage.getItem("teamBcNexusFocus")==="on"}catch{}
function syncFocus(){
 const on=focusMode&&workspaceOpen();root.dataset.nexusFocus=on?"on":"off";
 focusButton.setAttribute("aria-pressed",String(focusMode));
 focusButton.title=focusMode?"Show the full dashboard":"Reduce motion and hide the daily quote";
}
focusButton.addEventListener("click",()=>{focusMode=!focusMode;try{localStorage.setItem("teamBcNexusFocus",focusMode?"on":"off")}catch{}syncFocus()});
const dialog=element("dialog");dialog.id="nexus-command-dialog";dialog.setAttribute("aria-labelledby","nexus-command-title");
const dh=element("div","nexus-command-header"),dt=element("h2","","Jump to a workspace");
dt.id="nexus-command-title";const close=button("","×");close.setAttribute("aria-label","Close command launcher");dh.append(dt,close);
const label=element("label","nexus-command-search","Search available sections");
const search=element("input");search.type="search";search.placeholder="Try coaching, photos, templates…";search.autocomplete="off";search.id="nexus-command-search";label.htmlFor=search.id;label.append(search);
const list=element("div","nexus-command-list");
const count=element("div","nexus-command-foot");count.setAttribute("role","status");
dialog.append(dh,label,list,count);document.body.append(dialog);
let lastFocus=null;
function drawCommands(){
 const focusedIndex=[...list.querySelectorAll("button")].indexOf(document.activeElement);
 const q=search.value.trim().toLocaleLowerCase();
 const results=navButtons().filter(b=>{
  const d=descriptions[b.dataset.page]||[b.textContent,""];
  return (d.join(" ")+" "+b.textContent).toLocaleLowerCase().includes(q);
 });
 list.replaceChildren();
 for(const b of results){
  const page=b.dataset.page,[name,detail]=descriptions[page]||[b.textContent,""];
  const row=element("button","nexus-command-item");row.type="button";
  const text=element("span","",name);text.append(element("small","",detail));row.append(glyph(page),text,element("span","",b.classList.contains("active")?"Current":""));
  row.addEventListener("click",()=>{if(!allowed(page)){drawCommands();return}closeCommand(page)});
  list.append(row);
 }
 if(!results.length)list.append(element("p","nexus-command-empty","No matching sections. Try a different search."));
 if(focusedIndex>=0)list.querySelectorAll("button")[Math.min(focusedIndex,results.length-1)]?.focus();
 count.textContent=results.length+" available "+(results.length===1?"section":"sections")+" · ↑ ↓ to move · Enter to open · Esc to close";
}
function openCommand(){
 if(!workspaceOpen()||dialog.open)return;
 lastFocus=document.activeElement;search.value="";drawCommands();
 if(typeof dialog.showModal!=="function")return;
 dialog.showModal();
 paperMotion.enterPanel(dialog);
 search.focus();
}
function closeCommand(page){
 if(!dialog.open)return;
 paperMotion.exitPanel(dialog,()=>{
  dialog.close();
  if(page)go(page);
 },215);
}
commandButton.addEventListener("click",openCommand);
close.addEventListener("click",()=>closeCommand());
dialog.addEventListener("cancel",e=>{e.preventDefault();closeCommand()});
dialog.addEventListener("click",e=>{if(e.target===dialog){const rect=dialog.getBoundingClientRect();if(e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom)closeCommand()}});
dialog.addEventListener("close",()=>{paperMotion.resetPanel(dialog);if(lastFocus?.isConnected&&workspaceOpen())lastFocus.focus();lastFocus=null});
search.addEventListener("input",drawCommands);
dialog.addEventListener("keydown",e=>{
 if(dialog.dataset.paperMotion==="closing")return;
 const rows=[...list.querySelectorAll("button")];const index=rows.indexOf(document.activeElement);
 if(e.key==="ArrowDown"||e.key==="ArrowUp"){if(!rows.length)return;e.preventDefault();const next=e.key==="ArrowDown"?(index+1)%rows.length:index<0?rows.length-1:(index-1+rows.length)%rows.length;rows[next].focus()}
 if(e.key==="Enter"&&document.activeElement===search&&rows.length){e.preventDefault();rows[0].click()}
});
document.addEventListener("keydown",e=>{
 if((e.ctrlKey||e.metaKey)&&!e.altKey&&e.key.toLowerCase()==="k"&&workspaceOpen()){e.preventDefault();if(dialog.open)closeCommand();else openCommand()}
});
let noticeTimer;
function notify(text){
 let notice=ws.querySelector(".nexus-notice");if(!notice){notice=element("div","nexus-notice");notice.setAttribute("role","status");ws.append(notice)}
 notice.textContent=text;notice.hidden=false;clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>{notice.hidden=true},2500);
}
function addOverview(){
 const overview=content.querySelector(".bc-overview");if(!overview||overview.dataset.nexusReady)return;
 overview.dataset.nexusReady="true";
 const hero=overview.querySelector(".bc-overview-heading"),copy=hero?.firstElementChild;
 if(hero&&copy){
  copy.classList.add("nexus-hero-copy");
  const actions=element("div","nexus-hero-actions");
  const launch=button("","Explore workspace","search");launch.addEventListener("click",openCommand);
  const court=button("","Photo court","bc-ai");court.addEventListener("click",()=>go("bc-ai"));
  if(allowed("bc-ai"))actions.append(launch,court);else actions.append(launch);
  copy.append(actions);
 }
 const pages=["agents","coaching","ic-logs","quick-links"];
 for(const [index,card] of [...overview.querySelectorAll(".bc-overview-kpi")].entries()){
  const page=pages[index];if(!page||!allowed(page))continue;
  const label="Open "+descriptions[page][0];
  const link=button("nexus-kpi-link",label,"arrow");
  link.setAttribute("aria-label",label);
  link.addEventListener("click",()=>go(page));
  card.append(link);
 }
 const kpis=overview.querySelector(".bc-overview-kpis");
 if(kpis){
  const launchpad=element("section","nexus-launchpad"),head=element("div","nexus-launch-head"),heading=element("div");
  heading.append(element("h3","","Shortcuts"));
  head.append(heading);const grid=element("div","nexus-launch-grid");
  for(const page of ["coaching","bc-ai","bc-ai-comment-template","official-brand-website"]){
   if(!allowed(page))continue;
   const [name,detail]=descriptions[page];const tile=element("button","nexus-tile");tile.type="button";
   tile.append(glyph(page),element("span","",name),element("small","",detail));tile.addEventListener("click",()=>go(page));grid.append(tile);
  }
  if(grid.childElementCount){launchpad.append(head,grid);kpis.after(launchpad)}
 }
 const quote=overview.querySelector(".bc-overview-quote blockquote");
 if(quote){
  const copyQuote=button("nexus-quote-action","Copy quote");
  copyQuote.addEventListener("click",async()=>{
   const text=quote.textContent.trim();try{await navigator.clipboard.writeText(text);notify("Quote copied.")}catch{notify("Could not copy. You can select the quote and copy it manually.")}
  });quote.parentElement.append(copyQuote);
 }
}
function refresh(){
 syncNav();
 if(workspaceOpen())addOverview();
 else if(dialog.open){paperMotion.resetPanel(dialog);dialog.close()}
}
new MutationObserver(refresh).observe(content,{childList:true});
new MutationObserver(refresh).observe(crumb,{attributes:true,attributeFilter:["data-page"]});
new MutationObserver(()=>{syncFocus();refresh()}).observe(ws,{attributes:true,attributeFilter:["class","style"]});
new MutationObserver(()=>{syncNav();if(dialog.open)drawCommands()}).observe(nav,{subtree:true,attributes:true,attributeFilter:["class","hidden","disabled","aria-hidden"]});
syncFocus();refresh();

/* Workspace map: move original controls, retaining their listeners and role visibility. */
const sidebar=ws.querySelector(".sidebar"), bottom=sidebar?.querySelector(".sidebar-bottom");
if(sidebar&&bottom&&typeof HTMLDialogElement!=="undefined"){
 const core=button("quantum-core","Workspace map","overview");
 core.setAttribute("aria-label","Open workspace map");core.setAttribute("aria-haspopup","dialog");
 const orbitDialog=element("dialog","quantum-dialog");orbitDialog.setAttribute("aria-label","Workspace map");
 const heading=element("div","quantum-heading");heading.append(element("h2","","Workspace map"));
 const exit=button("quantum-close","Close");exit.addEventListener("click",()=>orbitDialog.close());heading.append(exit);
 const ring=element("div","quantum-ring"), center=element("div","quantum-center","BC");center.setAttribute("aria-hidden","true");
 const account=element("div","quantum-account");orbitDialog.append(heading,ring,account);document.body.append(orbitDialog);
 const labels={overview:"Overview",agents:"Agents",coaching:"Coaching","ic-logs":"IC Logs","quick-links":"Links","bc-ai":"Photos","bc-ai-comment-template":"Templates","irr-bc-markdowns":"IRR/BC","official-brand-website":"Brand Sites","team-requests":"Team"};
 function drawOrbit(){
  ring.replaceChildren(center);account.replaceChildren();
  const available=navButtons();
  available.forEach((original,i)=>{
   const page=original.dataset.page,b=button("quantum-planet",labels[page]||page,page);
   const angle=2*Math.PI*i/available.length-Math.PI/2;
   b.style.setProperty("--qx",String(Math.cos(angle)));b.style.setProperty("--qy",String(Math.sin(angle)));
   if(original.classList.contains("active"))b.setAttribute("aria-current","page");
   b.addEventListener("click",()=>{orbitDialog.close();go(page)});ring.append(b);
  });
  for(const [id,label,icon] of [["back-teams","Change team","switch"],["back-login","Sign out","logout"]]){
   const original=document.getElementById(id);if(!original||original.disabled||original.hidden||original.classList.contains("hidden"))continue;
   const b=button("quantum-account-button",label,icon);b.addEventListener("click",()=>{orbitDialog.close();original.click()});account.append(b);
  }
 }
 core.addEventListener("click",()=>{if(!workspaceOpen())return;drawOrbit();orbitDialog.showModal()});
 orbitDialog.addEventListener("close",()=>{if(workspaceOpen())core.focus()});
 orbitDialog.addEventListener("click",e=>{if(e.target===orbitDialog){const b=orbitDialog.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)orbitDialog.close()}});
 new MutationObserver(()=>{if(!workspaceOpen()&&orbitDialog.open)orbitDialog.close()}).observe(ws,{attributes:true,attributeFilter:["class","style"]});
 new MutationObserver(()=>{if(orbitDialog.open){orbitDialog.close()}}).observe(nav,{subtree:true,attributes:true,attributeFilter:["class","hidden","disabled","aria-hidden"]});
 // Keep nav inside its original sidebar so existing selectors and delegated events remain valid.
 bottom.before(core);
}


/* Category shortcuts use the same filter as the compact layout. */
function infinityStudio(){
 const panel=content.querySelector(".bc-template-panel");if(!panel||panel.dataset.infinityReady)return;
 const filter=panel.querySelector("#template-category-filter"),toolbar=panel.querySelector(".bc-template-toolbar");
 if(!filter||!toolbar)return;panel.dataset.infinityReady="true";
 const chips=element("div","infinity-categories");chips.setAttribute("role","group");chips.setAttribute("aria-label","Filter by category");
 toolbar.before(chips);
 function update(){
  const options=[...filter.options];if(chips.childElementCount!==options.length){
   chips.replaceChildren();options.forEach((o)=>{const b=button("infinity-chip",o.textContent);b.dataset.value=o.value;b.addEventListener("click",()=>{filter.value=o.value;filter.dispatchEvent(new Event("change",{bubbles:true}));});chips.append(b)});
  }
  for(const b of chips.children)b.setAttribute("aria-pressed",String(b.dataset.value===filter.value));
 }
 filter.addEventListener("change",update);update();
}
new MutationObserver(infinityStudio).observe(content,{childList:true});infinityStudio();


})();
