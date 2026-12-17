const $ = (selector) => document.querySelector(selector);
const loginForm = $("#login-form");
const loginNotice = $("#login-notice");
const workspace = $("#workspace");
const loginPanel = $("#login-panel");
const main = document.querySelector("main");
const teamSelection = $("#team-selection");
const passwordResetPanel = $("#password-reset-panel");
const panels = [loginPanel, $("#signup-panel"), $("#recovery-panel"), passwordResetPanel];
const SUPABASE_URL = "https://asqyegtenygvgwwtazac.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_tTCz-II0_05GRTzjjH1HFQ_SSNt5RZr";
const supabaseClient = window.supabase?.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
const authRedirectUrl = new URL("./", window.location.href).href;

let passwordRecoveryUserId = null;
let activeUser = null;
let activeMemberships = [];
let activeTeams = [];
let activeTeamKey = null;
let currentPage = "desk";
let pageRequest = 0;
let editingRecordId = null;
let recordsCache = [];

const CHENN_AGENTS = [
  "Maria Kristelle Cambronero De Leon",
  "Chito Canuto Quintela Delvo",
  "Phoebe Albufuera Almacen",
  "Bryson Blando Lasam",
  "Harold Ferdie Pulgan Orbina",
  "Amalkene John Calalo Ligaya",
  "Jessa Marie Marantal Albos",
  "Neil Andre Tuballa",
  "Phoebe Regio Sarmiento",
  "Allia Cabuena Aguilar",
  "Romeo Jr. Villaviray Perez",
  "Florame Trumata Caspe"
];

function showPanel(panel) { panels.forEach((item) => item.classList.toggle("hidden", item !== panel)); }
function message(element, text) { if (element) element.textContent = text; }
function friendlyError(error) {
  const text = error?.message || "Something went wrong. Please try again.";
  if (/invalid login credentials/i.test(text)) return "Email or password is incorrect.";
  if (/email not confirmed/i.test(text)) return "Please confirm your email using the link we sent you.";
  if (/password should be at least/i.test(text)) return "Use a stronger password (at least 8 characters).";
  if (/row-level security|permission denied/i.test(text)) return "You don't have permission to do that in this team.";
  return text;
}
function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
}
async function copyWorkspaceText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const previousFocus = document.activeElement;
    const area = document.createElement("textarea");
    area.value = text;
    area.readOnly = true;
    area.style.position = "fixed";
    area.style.top = "0";
    area.style.left = "-9999px";
    document.body.append(area);
    try {
      area.select();
      return document.execCommand("copy");
    } catch {
      return false;
    } finally {
      area.remove();
      if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
    }
  }
}
function httpHref(value) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  try {
    const candidate = raw.startsWith("//") ? "https:" + raw
      : /^[a-z][a-z\d+.-]*:/i.test(raw) ? raw : "https://" + raw;
    const url = new URL(candidate);
    if (!["https:", "http:"].includes(url.protocol) || !url.hostname || url.username || url.password) return "";
    return url.href;
  } catch {
    return "";
  }
}
function activeTeam() { return activeTeams.find((team) => team.team_key === activeTeamKey); }
function canManageActiveTeam() {
  const role = activeMemberships.find((membership) => membership.team_key === activeTeamKey)?.role;
  return role === "owner" || role === "admin";
}
function teamDisplay(team) { return team?.display_name || ({chenn:"Team Chenn BC AI",gemma:"Team Gemma BC AI",lev:"Team Lev BC AI"}[team?.team_key]) || team?.team_key || "Team"; }

$("#toggle-password").addEventListener("click", () => {
  const field = $("#password");
  const reveal = field.type === "password";
  field.type = reveal ? "text" : "password";
  $("#toggle-password").setAttribute("aria-label", reveal ? "Hide password" : "Show password");
});
$("#forgot").addEventListener("click", () => {
  $("#recovery-email").value = $("#email").value.trim();
  message($("#recovery-notice"), "");
  showPanel($("#recovery-panel"));
});
function openSignup() {
  $("#signup-email").value = $("#email").value.trim();
  message($("#signup-notice"), "");
  showPanel($("#signup-panel"));
  $("#signup-email").focus();
}
$("#show-signup").addEventListener("click", openSignup);
$("#show-login").addEventListener("click", () => showPanel(loginPanel));
$("#recovery-back").addEventListener("click", () => showPanel(loginPanel));

async function getUserTeams(user) {
  const { data: memberships, error: membershipError } = await supabaseClient
    .from("team_memberships").select("team_key, role").eq("user_id", user.id);
  if (membershipError) throw membershipError;
  if (!memberships?.length) return { memberships: [], teams: [] };
  const { data: teams, error: teamsError } = await supabaseClient
    .from("teams").select("team_key, display_name").in("team_key", memberships.map((m) => m.team_key)).eq("is_enabled", true);
  if (teamsError) throw teamsError;
  if (!teams?.length) throw new Error("Your teams are currently disabled. Contact the site owner.");
  return { memberships, teams };
}
async function showTeamRequestChoice(user) {
  livingDesk.stop();
  paperCat.clearDesk();
  paperCat.clearEffects();
  activeUser = user; activeMemberships = []; activeTeams = []; activeTeamKey = null;
  sessionStorage.removeItem("teamBcSelectedTeam");
  workspace.classList.add("hidden"); workspace.style.display = "none";
  teamSelection.classList.remove("hidden");
  main.classList.add("hidden"); document.querySelector(".brand").classList.add("hidden");
  const { data: request, error } = await supabaseClient.from("team_join_requests").select("team_key,status,created_at").eq("user_id", user.id).maybeSingle();
  if (error) throw error;
  if (request) {
    const statusText = request.status === "pending" ? "Your request for " + teamDisplay({team_key:request.team_key}) + " is waiting for an admin's approval." :
      request.status === "approved" ? "Your team is approved. Please sign in again to continue." :
      "Your request was declined. Contact a team admin for help.";
    teamSelection.innerHTML = '<div class="team-selection-inner"><p class="eyebrow">TEAM BC ACCESS</p><h1>Team request</h1><p class="muted">' + escapeHtml(statusText) + '</p><button type="button" class="text-button" id="request-signout">Sign out</button></div>';
    $("#request-signout").addEventListener("click", () => signOut());
    return;
  }
  teamSelection.innerHTML = '<div class="team-selection-inner"><p class="eyebrow">WELCOME TO TEAM BC</p><h1>Choose your team</h1><p class="muted">Your choice will be sent to that team’s admin for approval. You cannot change it yourself after submitting.</p><div class="team-card-grid">' +
    [{team_key:"chenn",display_name:"Team Chenn BC AI"},{team_key:"gemma",display_name:"Team Gemma BC AI"},{team_key:"lev",display_name:"Team Lev BC AI"}].map((team) => '<button type="button" class="team-card" data-request-team="' + team.team_key + '"><span class="team-card-icon">' + ({chenn:"☀",gemma:"〰",lev:"🦁"}[team.team_key]) + '</span><strong>' + escapeHtml(team.display_name) + '</strong><small>Request access <span>→</span></small></button>').join("") +
    '</div><p class="notice" id="team-selection-notice" role="status"></p><button type="button" class="text-button" id="request-signout">Sign out</button></div>';
  teamSelection.querySelectorAll("[data-request-team]").forEach((button) => button.addEventListener("click", async () => {
    teamSelection.querySelectorAll("[data-request-team]").forEach((item) => item.disabled = true);
    const { error: insertError } = await supabaseClient.from("team_join_requests").insert({user_id:user.id,requester_email:user.email,team_key:button.dataset.requestTeam,status:"pending"});
    if (insertError) {
      const accountWasRemoved = insertError.code === "23503" &&
        insertError.message?.includes("team_join_requests_user_id_fkey");
      if (accountWasRemoved) {
        await signOut("local");
        showPanel(loginPanel);
        message(loginNotice, "Your saved sign-in has ended. Sign in again, or choose Create account if your account was deleted.");
        return;
      }
      message($("#team-selection-notice"), friendlyError(insertError));
      teamSelection.querySelectorAll("[data-request-team]").forEach((item) => item.disabled = false);
      return;
    }
    await showTeamRequestChoice(user);
  }));
  $("#request-signout").addEventListener("click", () => signOut());
}
function showTeamSelection() {
  livingDesk.stop();
  paperCat.clearDesk();
  paperCat.clearEffects();
  paperMotion.cancelFlight();
  sessionStorage.removeItem("teamBcSelectedTeam");
  sessionStorage.removeItem("teamBcCurrentPage");
  activeTeamKey = null;
  workspace.classList.add("hidden");
  workspace.style.display = "none";
  teamSelection.classList.remove("hidden");
  teamSelection.innerHTML = '<div class="team-selection-inner"><p class="eyebrow">WELCOME TO TEAM BC</p><h1>Choose your team</h1><p class="muted">Only teams assigned to your account are shown.</p><div class="team-card-grid">' +
    activeTeams.map((team) => '<button type="button" class="team-card" data-team-key="' + escapeHtml(team.team_key) + '"><span class="team-card-icon">' + ({chenn:'☀',gemma:'〰',lev:'🦁'}[team.team_key] || '✦') + '</span><strong>' + escapeHtml(teamDisplay(team)) + '</strong><small>Open team workspace <span>→</span></small></button>').join("") +
    '</div><p class="notice" id="team-selection-notice" role="status"></p><button type="button" class="text-button" id="selection-signout">Sign out</button></div>';
  teamSelection.querySelectorAll("[data-team-key]").forEach((button) => button.addEventListener("click", () => enterTeam(button.dataset.teamKey)));
  $("#selection-signout").addEventListener("click", () => signOut());
  main.classList.add("hidden");
  document.querySelector(".brand").classList.add("hidden");
}
function enterTeam(teamKey, requestedPage = "desk") {
  if (!activeTeams.some((team) => team.team_key === teamKey) || !activeMemberships.some((membership) => membership.team_key === teamKey)) {
    message($("#team-selection-notice"), "You don't have access to that team.");
    return;
  }
  paperMotion.cancelFlight();
  activeTeamKey = teamKey;
  sessionStorage.setItem("teamBcSelectedTeam", teamKey);
  const selector = $("#team-switch");
  selector.replaceChildren();
  activeTeams.forEach((team) => { const option = document.createElement("option"); option.value = team.team_key; option.textContent = teamDisplay(team); selector.appendChild(option); });
  selector.value = teamKey;
  $("#team-brand").textContent = "Team BC";
  const displayName = activeUser?.user_metadata?.full_name || activeUser?.user_metadata?.name || activeUser?.email?.split("@")[0] || "Team member";
  $("#workspace-user").textContent = "Hello, " + displayName;
  $("#workspace-role").textContent = teamDisplay(activeTeam());
  teamSelection.classList.add("hidden");
  main.classList.add("hidden");
  document.querySelector(".brand").classList.add("hidden");
  workspace.classList.remove("hidden");
  workspace.style.display = "grid";
  renderPage(requestedPage);
}
function showAuthScreen() {
  livingDesk.stop();
  paperCat.clearDesk();
  paperCat.clearEffects();
  paperMotion.cancelFlight();
  teamSelection.classList.add("hidden");
  workspace.classList.add("hidden"); workspace.style.display = "";
  main.classList.remove("hidden"); document.querySelector(".brand").classList.remove("hidden");
}
async function signOut(scope = "global") {
  sessionStorage.removeItem("teamBcSelectedTeam");
  sessionStorage.removeItem("teamBcCurrentPage");
  if (supabaseClient) await supabaseClient.auth.signOut({ scope });
  passwordRecoveryUserId = null;
  activeUser = null; activeMemberships = []; activeTeams = []; activeTeamKey = null;
  showAuthScreen();
}
async function openAuthenticatedWorkspace(user, memberships, teams) {
  if (passwordRecoveryUserId) return;
  activeUser = user; activeMemberships = memberships; activeTeams = teams;
  message(loginNotice, "");
  const savedTeamKey = sessionStorage.getItem("teamBcSelectedTeam");
  const savedPage = sessionStorage.getItem("teamBcCurrentPage") || "desk";
  const canRestoreTeam = teams.some((team) => team.team_key === savedTeamKey) && memberships.some((membership) => membership.team_key === savedTeamKey);
  if (canRestoreTeam) enterTeam(savedTeamKey, savedPage);
  else if (!memberships.length) await showTeamRequestChoice(user);
  else showTeamSelection();
}
$("#google-signin").addEventListener("click", async () => {
  if (!supabaseClient) return message(loginNotice, "Authentication library did not load. Check your internet connection and refresh.");
  const button = $("#google-signin");
  button.disabled = true;
  message(loginNotice, "Redirecting to Google…");
  try {
    const { error } = await supabaseClient.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: authRedirectUrl }
    });
    if (error) throw error;
  } catch (error) {
    message(loginNotice, friendlyError(error));
    button.disabled = false;
  }
});

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!supabaseClient) return message(loginNotice, "Authentication library did not load. Check your internet connection and refresh.");
  const submit = loginForm.querySelector('button[type="submit"]');
  submit.disabled = true; message(loginNotice, "Signing in securely…");
  try {
    const { data, error } = await supabaseClient.auth.signInWithPassword({ email: $("#email").value.trim(), password: $("#password").value });
    if (error) throw error;
    const { memberships, teams } = await getUserTeams(data.user);
    await openAuthenticatedWorkspace(data.user, memberships, teams);
  } catch (error) {
    if (/currently disabled/i.test(error.message || "")) await supabaseClient.auth.signOut();
    message(loginNotice, friendlyError(error));
  } finally { submit.disabled = false; }
});
$("#signup-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const notice = $("#signup-notice");
  if (!supabaseClient) return message(notice, "Authentication library did not load. Refresh and try again.");
  const submit = event.currentTarget.querySelector('button[type="submit"]');
  submit.disabled = true; message(notice, "Creating your account…");
  try {
    const { data, error } = await supabaseClient.auth.signUp({
      email: $("#signup-email").value.trim(), password: $("#signup-password").value,
      options: { emailRedirectTo: authRedirectUrl }
    });
    if (error) throw error;
    if (data.session) {
      const { memberships, teams } = await getUserTeams(data.user);
      await openAuthenticatedWorkspace(data.user, memberships, teams);
    } else {
      message(notice, "Check your email to confirm your account, then sign in to Team BC.");
    }
  } catch (error) { message(notice, friendlyError(error)); }
  finally { submit.disabled = false; }
});
$("#recovery-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const notice = $("#recovery-notice");
  if (!supabaseClient) return message(notice, "Authentication library did not load. Refresh and try again.");
  const submit = event.currentTarget.querySelector('button[type="submit"]');
  submit.disabled = true; message(notice, "Requesting reset link…");
  try {
    const { error } = await supabaseClient.auth.resetPasswordForEmail($("#recovery-email").value.trim(), { redirectTo: authRedirectUrl });
    if (error) throw error;
    message(notice, "If an account exists for that email, a password-reset link will be sent. Check your inbox.");
  } catch (error) { message(notice, friendlyError(error)); }
  finally { submit.disabled = false; }
});
$("#password-reset-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!passwordRecoveryUserId) return;
  const form = event.currentTarget;
  const submit = form.querySelector('button[type="submit"]');
  const notice = $("#password-reset-notice");
  submit.disabled = true;
  message(notice, "Saving your Team BC password…");
  try {
    const { data, error: userError } = await supabaseClient.auth.getUser();
    if (userError || data.user?.id !== passwordRecoveryUserId) {
      throw new Error("Your reset session has ended. Return to sign-in to request a new link.");
    }
    const { error } = await supabaseClient.auth.updateUser({ password: $("#password-reset-input").value });
    if (error) throw error;

    await signOut("local");
    form.reset();
    $("#email").value = data.user.email || "";
    showPanel(loginPanel);
    message(loginNotice, "Password saved. Sign in with your email and new Team BC password.");
  } catch (error) {
    message(notice, friendlyError(error));
  } finally {
    submit.disabled = false;
  }
});
$("#password-reset-back").addEventListener("click", async () => {
  await signOut("local");
  showPanel(loginPanel);
});
$("#back-login").addEventListener("click", () => signOut());
$("#change-password-toggle").addEventListener("click", () => {
  const host = $("#password-change-host");
  if (!host) return;
  if (host.innerHTML) { host.innerHTML = ""; return; }
  host.innerHTML = '<section class="content-panel password-change-panel"><h2>Change your password</h2><p class="muted">Enter your current password, then choose a new password of at least 8 characters.</p><form id="change-password-form" class="record-form"><div class="form-grid"><label>Current password<input type="password" name="current_password" autocomplete="current-password" required></label><label>New password<input type="password" name="new_password" autocomplete="new-password" minlength="8" required></label><label>Confirm new password<input type="password" name="confirm_password" autocomplete="new-password" minlength="8" required></label></div><div class="form-actions"><button class="primary action-button" type="submit">Update password</button><button class="small-button" type="button" id="cancel-password-change">Cancel</button></div><p class="notice" id="change-password-notice" role="status"></p></form></section>';
  $("#cancel-password-change").addEventListener("click", () => { host.innerHTML = ""; });
  $("#change-password-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const notice = $("#change-password-notice");
    const submit = form.querySelector('button[type="submit"]');
    const currentPassword = form.elements.current_password.value;
    const newPassword = form.elements.new_password.value;
    const confirmPassword = form.elements.confirm_password.value;
    if (newPassword.length < 8) return message(notice, "Your new password must be at least 8 characters.");
    if (newPassword !== confirmPassword) return message(notice, "The new passwords do not match.");
    if (newPassword === currentPassword) return message(notice, "Choose a new password different from your current password.");
    submit.disabled = true;
    message(notice, "Verifying your current password…");
    try {
      const { error: verifyError } = await supabaseClient.auth.signInWithPassword({ email: activeUser.email, password: currentPassword });
      if (verifyError) throw new Error("Your current password is incorrect.");
      message(notice, "Updating password…");
      const { error: updateError } = await supabaseClient.auth.updateUser({ password: newPassword });
      if (updateError) throw updateError;
      form.reset();
      message(notice, "Password changed successfully.");
    } catch (error) {
      message(notice, friendlyError(error));
    } finally {
      submit.disabled = false;
    }
  });
});


function closeChissmissReminder() {
  const modal = document.getElementById("chissmiss-reminder");
  if (modal) modal.remove();
}
function showChissmissReminder(meetingUrl) {
  closeChissmissReminder();
  const modal = document.createElement("div");
  modal.id = "chissmiss-reminder";
  modal.className = "chissmiss-backdrop";
  modal.innerHTML = '<section class="chissmiss-modal" role="dialog" aria-modal="true" aria-labelledby="chissmiss-title"><button type="button" class="chissmiss-close" aria-label="Close reminder">×</button><div class="chissmiss-sparkle" aria-hidden="true">✦</div><p class="chissmiss-eyebrow">A LITTLE REMINDER</p><h2 id="chissmiss-title">Chissmiss Time 😉</h2><p class="chissmiss-message">Don\'t forget your <strong>IC</strong> and <strong>Zoho Tagging</strong> 😉</p><div class="chissmiss-divider"></div><p class="chissmiss-subtext">Get everything ready, then join your meeting!</p><button type="button" class="chissmiss-continue">Chissmiss Time ✨</button></section>';
  document.body.appendChild(modal);
  modal.addEventListener("click", (event) => {
    if (event.target === modal || event.target.closest(".chissmiss-close")) closeChissmissReminder();
  });
  modal.querySelector(".chissmiss-continue").addEventListener("click", () => {
    if (meetingUrl) window.location.href = meetingUrl;
    else closeChissmissReminder();
  });
  modal.querySelector(".chissmiss-continue").focus();
}
document.addEventListener("click", (event) => {
  const link = event.target.closest("a[data-meeting-link]");
  if (!link) return;
  event.preventDefault();
  showChissmissReminder(link.href);
});

$("#back-teams").addEventListener("click", showTeamSelection);

const pageInfo = {
  desk: ["Team desk", ""],
  overview: ["Team dashboard", "A clear view of the work happening across your team."],
  agents: ["Agents", "Manage agent records for this team."],
  coaching: ["Coaching", "Create and manage coaching sessions and meeting links."],
  "ic-logs": ["IC Logs", "Record and review incidents and interactions."],
  "quick-links": ["Quick Links", "Save useful team links in one place."],
  "bc-ai": ["Photo Court", "Shoot your photo into the hoop to upload it."],
  "bc-ai-comment-template": ["Comment Templates", "Create, organize, and copy your team comment templates."],
  "bc-ai-comments": ["BC AI Comments", "Save, organize, and copy your team’s comments."],
  "irr-bc-markdowns": ["IRR/BC Markdowns", ""],\n  "irr-tips": ["IRR Tips & Tricks", "Share rule reminders and sample photos with your team."],
  "official-brand-website": ["Official Brand Website", "Find the official website for a brand your team has saved."],
  "team-requests": ["Team requests", "Review requests to join this team."]
};
const pageConfig = {
  agents: { table:"team_agents", singular:"agent", plural:"agents", fields:[
    {key:"agent_name",label:"Agent name",required:true},
    {key:"status",label:"Status",type:"select",options:["Active","Inactive","On Leave"],required:true},
    {key:"notes",label:"Notes",type:"textarea",required:false}
  ]},
  "ic-logs": { table:"team_ic_logs", singular:"IC log", plural:"IC logs", fields:[
    {key:"log_date",label:"Date",type:"date",required:true},
    {key:"agent_name",label:"Agent name",required:true},
    {key:"category",label:"Category",type:"select",options:["Reported","Not Reported"],required:true},
    {key:"extension_minutes",label:"IC Extension / Minutes",type:"number",required:false},
    {key:"details",label:"Details",type:"textarea",required:true}
  ]},
  coaching: { table:"team_coaching", singular:"coaching session", plural:"coaching sessions", fields:[
    {key:"agent_name",label:"Agent name",required:true},
    {key:"scheduled_at",label:"Date and time",type:"datetime-local",required:false},
    {key:"meet_link",label:"Meeting link",type:"url",required:false},
    {key:"status",label:"Status",type:"select",options:["Scheduled","Completed","Cancelled"],required:true},
    {key:"notes",label:"Coaching notes",type:"textarea",required:false}
  ]},
  "quick-links": { table:"team_quick_links", singular:"quick link", plural:"quick links", fields:[
    {key:"title",label:"Link title",required:true},
    {key:"url",label:"URL (include https://)",type:"url",required:true},
    {key:"description",label:"Description",type:"textarea",required:false}
  ]}
};
function formatDate(value, includeTime=false) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return escapeHtml(value);
  return date.toLocaleString([], includeTime ? {dateStyle:"medium",timeStyle:"short"} : {dateStyle:"medium"});
}
async function fetchRows(table) {
  const { data, error } = await supabaseClient.from(table).select("*").eq("team_key", activeTeamKey).order("created_at", {ascending:false});
  if (error) throw error;
  return data || [];
}
async function loadCounts() {
  const tables = ["team_agents","team_coaching","team_ic_logs","team_quick_links"];
  const counts = await Promise.all(tables.map(async (table) => {
    const { count, error } = await supabaseClient.from(table).select("id", {count:"exact",head:true}).eq("team_key", activeTeamKey);
    if (error) throw error;
    return count || 0;
  }));
  return counts;
}
function recordValue(row, key) {
  const value = row[key];
  if (key === "log_date") return formatDate(value);
  if (key === "scheduled_at") return formatDate(value, true);
  if (key === "extension_minutes") return value == null || value === "" ? "—" : escapeHtml(value + " min");
  if (key === "meet_link" && value) { const url = /^https?:\/\//i.test(value) ? value : "https://" + value; return '<a class="meeting-pill" href="' + escapeHtml(url) + '" target="_blank" rel="noopener noreferrer" data-meeting-link="true">Join Meeting <span aria-hidden="true">↗</span></a>'; }
  if (key === "url" && value) return '<a class="quick-link-title" href="' + escapeHtml(/^https?:\/\//i.test(value) ? value : "https://" + value) + '" target="_blank" rel="noopener noreferrer">' + escapeHtml(row.title || "Open link") + '</a>';
  return escapeHtml(value || "—");
}
const DAILY_MOTIVATIONAL_QUOTES = [
  { text: "Progress is built one small step at a time.", author: "Team BC" },
  { text: "Your effort today creates the opportunities of tomorrow.", author: "Team BC" },
  { text: "Consistency turns small actions into meaningful results.", author: "Team BC" },
  { text: "Challenges are chances to learn, adapt, and grow.", author: "Team BC" },
  { text: "Focus on what you can do today; let tomorrow build from it.", author: "Team BC" },
  { text: "A strong team grows when each person chooses to improve.", author: "Team BC" },
  { text: "You do not need to be perfect to make progress.", author: "Team BC" },
  { text: "Keep showing up. The little things add up.", author: "Team BC" },
  { text: "Turn setbacks into lessons and lessons into better actions.", author: "Team BC" },
  { text: "Good results begin with clear goals and steady effort.", author: "Team BC" },
  { text: "Believe in the work you are putting in, even before the results appear.", author: "Team BC" },
  { text: "Every day is another chance to take one step forward.", author: "Team BC" },
  { text: "The way forward is made by the actions you take now.", author: "Team BC" },
  { text: "Small improvements, repeated daily, create lasting change.", author: "Team BC" }
];
function getDailyQuote() {
  const now = new Date();
  const dayNumber = Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86400000);
  return DAILY_MOTIVATIONAL_QUOTES[((dayNumber % DAILY_MOTIVATIONAL_QUOTES.length) + DAILY_MOTIVATIONAL_QUOTES.length) % DAILY_MOTIVATIONAL_QUOTES.length];
}
async function renderOverview(content, isCurrent) {
  const counts = await loadCounts();
  if (!isCurrent()) return;
  const quote = getDailyQuote();
  const labels = ["Agents", "Coaching sessions", "IC logs", "Quick links"];
  const statCards = labels.map((label, index) => ({label, value: counts[index]}));
  content.innerHTML =
    '<section class="bc-overview">' +
      '<div class="bc-overview-heading"><div><h2>Welcome back</h2><p class="bc-overview-subtitle">Open the tools you use throughout your shift.</p></div></div>' +
      '<div class="bc-overview-kpis">' + statCards.map((item, index) =>
        '<article class="bc-overview-kpi"><div class="bc-kpi-top"><span>' + escapeHtml(item.label) + '</span><span class="bc-kpi-icon" aria-hidden="true">' + ["◈","▤","◎","↗"][index] + '</span></div><strong>' + escapeHtml(item.value) + '</strong></article>'
      ).join("") + '</div>' +
      '<div class="bc-overview-lower"><section class="bc-overview-panel bc-overview-activity"><div class="bc-overview-panel-head"><div><h3>Workspace activity</h3><p>Current team records and updates</p></div><span class="bc-panel-dot">● Live</span></div><div class="bc-overview-empty"><span class="bc-empty-mark">✦</span><strong>Your team workspace is ready</strong><p>As your team adds records, your activity and performance will appear here.</p></div><div class="bc-overview-metric-row"><span>Team data</span><strong>Up to date</strong></div></section>' +
      '<section class="bc-overview-panel bc-overview-quote"><div class="bc-overview-panel-head"><div><h3>Quote of the day</h3><p>A little motivation for your shift</p></div><span class="bc-quote-spark">✦</span></div><blockquote>“' + escapeHtml(quote.text) + '”</blockquote><p class="bc-quote-author">— ' + escapeHtml(quote.author) + '</p><div class="bc-quote-foot">Better today than yesterday. That’s progress.</div></section></div>' +
      '<section class="bc-overview-welcome"><div><span class="bc-overview-kicker">TEAM SPACE</span><h3>' + escapeHtml(teamDisplay(activeTeam())) + '</h3><p>' + (canManageActiveTeam() ? "Choose a workspace section to add or manage team records." : "Choose a workspace section to view records and open links.") + '</p></div><span class="bc-team-emblem">BC</span></section>' +
    '</section>';
}

async function renderAgentsPage(content, isCurrent) {
 const [agents,coaching,logs]=await Promise.all([fetchRows("team_agents"),fetchRows("team_coaching"),fetchRows("team_ic_logs")]);
 if (!isCurrent()) return;
 recordsCache=agents; const canManage=canManageActiveTeam(); let selectedId=agents[0]?.id??null;
 const active=agents.filter(a=>String(a.status||"").toLowerCase()==="active").length;
 content.innerHTML='<section class="bc-agents-page"><div class="bc-agents-toolbar"><label class="bc-agent-search">⌕ <input id="agent-search" type="search" placeholder="Search by agent name, role, or status..." aria-label="Search agents"></label><select id="agent-role-filter" aria-label="Filter role"><option value="all">All roles</option><option value="member">Team member</option></select><select id="agent-status-filter" aria-label="Filter status"><option value="all">All statuses</option><option>Active</option><option>Inactive</option><option>On Leave</option></select></div><div class="bc-agent-summary"><article><strong>'+agents.length+'</strong><span>Team members</span></article><article><strong>'+active+'</strong><span>Active members</span></article><article><strong>'+coaching.length+'</strong><span>Coaching sessions</span></article><article><strong>'+logs.length+'</strong><span>IC logs</span></article></div><div class="bc-agent-layout"><section class="bc-agent-directory"><div class="bc-agent-section-head"><h2>Agent directory</h2><span id="agent-result-count"></span></div><div class="bc-agent-grid" id="agent-grid"></div></section><aside class="bc-agent-profile" id="agent-profile"></aside></div><div id="record-form-host"></div><p class="notice" id="record-notice" role="status"></p></section>';
 const grid=$("#agent-grid"),profile=$("#agent-profile");
 function profileView(a){if(!a){profile.innerHTML='<div class="bc-agent-profile-empty">No agents match these filters.</div>';return;}
  const sessions=coaching.filter(r=>(r.agent_name||"").toLowerCase()===(a.agent_name||"").toLowerCase()).length, ic=logs.filter(r=>(r.agent_name||"").toLowerCase()===(a.agent_name||"").toLowerCase()).length;
  const initials=(a.agent_name||"?").trim().split(/\\s+/).slice(0,2).map(x=>x[0]||"").join("").toUpperCase();
  profile.innerHTML='<div class="bc-agent-profile-head"><h3>Agent profile</h3>'+(canManage?'<button id="agent-edit" type="button">Edit</button>':'')+'</div><div class="bc-agent-profile-identity"><span class="bc-agent-avatar bc-agent-avatar-large">'+escapeHtml(initials)+'</span><div><strong>'+escapeHtml(a.agent_name||"Unnamed member")+'</strong><span>Team member · '+escapeHtml(a.status||"Unspecified")+'</span></div></div><h4>Team activity</h4><div class="bc-agent-detail-row"><span>Coaching sessions</span><strong>'+sessions+'</strong></div><div class="bc-agent-detail-row"><span>IC logs</span><strong>'+ic+'</strong></div><div class="bc-agent-notes"><span>NOTES</span><p>'+escapeHtml(a.notes||"No notes have been added.")+'</p></div><div class="bc-agent-profile-footer">Member record <strong>Team-only</strong></div>';
  $("#agent-edit")?.addEventListener("click",()=>showRecordForm("agents",a));
 }
 function draw(){const q=$("#agent-search").value.trim().toLowerCase(),s=$("#agent-status-filter").value.toLowerCase(),r=$("#agent-role-filter").value;
  const filtered=agents.filter(a=>(!q||[a.agent_name,a.status,a.notes,"team member"].join(" ").toLowerCase().includes(q))&&(s==="all"||(a.status||"").toLowerCase()===s)&&(r==="all"||r==="member"));
  $("#agent-result-count").textContent=filtered.length+" members · Grid view";
  grid.innerHTML=filtered.length?filtered.map(a=>{const initials=(a.agent_name||"?").trim().split(/\\s+/).slice(0,2).map(x=>x[0]||"").join("").toUpperCase(),status=a.status||"Unspecified",n=coaching.filter(x=>(x.agent_name||"").toLowerCase()===(a.agent_name||"").toLowerCase()).length;return '<button type="button" class="bc-agent-card'+(String(a.id)===String(selectedId)?" is-selected":"")+'" data-agent-id="'+escapeHtml(a.id)+'"><span class="bc-agent-card-top"><span class="bc-agent-avatar">'+escapeHtml(initials)+'</span><span class="bc-agent-status '+(status.toLowerCase()==="active"?"is-active":"")+'"><i></i>'+escapeHtml(status)+'</span></span><strong class="bc-agent-name">'+escapeHtml(a.agent_name||"Unnamed member")+'</strong><span class="bc-agent-role">Team member</span><span class="bc-agent-card-stats"><span>Coaching sessions</span><strong>'+n+'</strong></span><span class="bc-agent-card-notes">'+escapeHtml(a.notes||"No additional notes")+'</span><span class="bc-agent-card-action">View profile →</span></button>'}).join(""):'<div class="bc-agent-no-results">No agents match your search or filters.</div>';
  if(!filtered.some(a=>String(a.id)===String(selectedId)))selectedId=filtered[0]?.id??null;profileView(filtered.find(a=>String(a.id)===String(selectedId))||null);
 }
 grid.addEventListener("click",e=>{const card=e.target.closest("[data-agent-id]");if(card){selectedId=card.dataset.agentId;draw()}});
 ["agent-search","agent-role-filter","agent-status-filter"].forEach(id=>$("#"+id).addEventListener(id==="agent-search"?"input":"change",draw));
 if(canManage){const b=document.createElement("button");b.type="button";b.className="bc-agent-invite";b.textContent="+ Invite agent";b.addEventListener("click",()=>showRecordForm("agents"));content.querySelector(".bc-agents-toolbar").after(b)}
 draw();
}

function fieldMarkup(field, row={}) {
  let value = row[field.key] ?? "";
  if (field.key === "agent_name" && activeTeamKey === "chenn") {
    const names = value && !CHENN_AGENTS.includes(value) ? [value, ...CHENN_AGENTS] : CHENN_AGENTS;
    return '<label>' + escapeHtml(field.label) + '<select name="agent_name" required><option value="">Choose an agent</option>' + names.map((name) => '<option value="' + escapeHtml(name) + '"' + (value === name ? " selected" : "") + '>' + escapeHtml(name) + '</option>').join("") + '</select></label>';
  }
  if (field.type === "datetime-local" && value) value = new Date(value).toISOString().slice(0,16);
  const required = field.required ? " required" : "";
  if (field.type === "number") return '<label>' + escapeHtml(field.label) + '<input type="number" min="0" step="1" name="' + field.key + '" value="' + escapeHtml(value) + '"' + required + '></label>';
  if (field.type === "textarea") return '<label>' + escapeHtml(field.label) + '<textarea name="' + field.key + '"' + required + '>' + escapeHtml(value) + '</textarea></label>';
  if (field.type === "select") return '<label>' + escapeHtml(field.label) + '<select name="' + field.key + '"' + required + '>' + field.options.map((option) => '<option' + (value === option ? " selected" : "") + '>' + escapeHtml(option) + '</option>').join("") + '</select></label>';
  const type = field.type || "text";
  if (field.key === "log_date" && !value) value = new Date().toISOString().slice(0,10);
  return '<label>' + escapeHtml(field.label) + '<input type="' + type + '" name="' + field.key + '" value="' + escapeHtml(value) + '"' + required + '></label>';
}
function renderRecordList(page, rows) {
  const config = pageConfig[page];
  const canManage = canManageActiveTeam();
  if (!rows.length) return '<div class="empty-state">' + (canManage ? 'No ' + config.plural + ' yet. Select “Add ' + config.singular + '” to create the first one.' : 'No ' + config.plural + ' to display.') + '</div>';
  const cols = config.fields.slice(0, page === "ic-logs" ? 5 : 5);
  return '<div class="records-wrap"><table class="records-table"><thead><tr>' + cols.map((field) => '<th>' + escapeHtml(field.label) + '</th>').join("") + (canManage ? '<th>Actions</th>' : '') + '</tr></thead><tbody>' +
    rows.map((row) => '<tr>' + cols.map((field) => '<td>' + recordValue(row, field.key) + '</td>').join("") +
    (canManage ? '<td class="record-actions"><button type="button" class="small-button" data-edit="' + row.id + '">Edit</button><button type="button" class="small-button danger" data-delete="' + row.id + '">Delete</button></td>' : '') + '</tr>').join("") +
    '</tbody></table></div>';
}

function localDateKey(date) {
  return [date.getFullYear(), String(date.getMonth()+1).padStart(2,"0"), String(date.getDate()).padStart(2,"0")].join("-");
}
function renderCoachingDate(date) {
  return date.toLocaleDateString([], {month:"short",day:"numeric"});
}
async function renderCoachingPage(content, isCurrent) {
  const [sessions, resources] = await Promise.all([fetchRows("team_coaching"), fetchRows("team_quick_links")]);
  if (!isCurrent()) return;
  recordsCache = sessions;
  const canManage = canManageActiveTeam();
  const today = new Date();
  let selectedDate = localDateKey(today);
  let weekOffset = 0;
  content.innerHTML =
    '<section class="bc-coaching-page" id="coaching-dashboard">' +
      '<div class="bc-coaching-summary"><div><strong>Keep your momentum going</strong><p id="coaching-summary-copy">Your team’s coaching activity, all in one place.</p></div><div class="bc-coaching-summary-count"><strong id="coaching-summary-count">0</strong><span>Sessions this week</span></div></div>' +
      '<div class="bc-coaching-columns"><section class="bc-coaching-schedule"><div class="bc-coaching-section-head"><h2>Upcoming Coaching Sessions</h2><div class="bc-coaching-month"><button type="button" id="coaching-prev-week" aria-label="Previous week">‹</button><span id="coaching-month-label"></span><button type="button" id="coaching-next-week" aria-label="Next week">›</button></div></div>' +
        '<div class="bc-coaching-week" id="coaching-week"></div><div class="bc-coaching-session-list" id="coaching-session-list"></div>' +
        '<div class="bc-coaching-form-host" id="record-form-host"></div><div class="bc-coaching-bulk-host" id="bulk-coaching-host"></div><p class="notice" id="record-notice" role="status"></p>' +
      '</section><aside class="bc-coaching-resources"><div class="bc-coaching-section-head"><h2>Training Resources</h2><span class="bc-coaching-resource-count">'+resources.length+' saved</span></div><div class="bc-coaching-resource-grid" id="coaching-resource-grid"></div>' +
        '<section class="bc-coaching-guidelines"><h3>Team guidelines</h3><p>Use your team’s saved resources to prepare for coaching sessions and keep shared practices consistent.</p><div class="bc-coaching-guideline-foot"><span>TEAM BC WORKSPACE</span><span>✦</span></div></section>' +
      '</aside></div></section>';
  const weekHost = $("#coaching-week");
  const sessionHost = $("#coaching-session-list");
  function weekStart() {
    const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() + weekOffset*7);
    date.setDate(date.getDate() - ((date.getDay()+6)%7));
    return date;
  }
  function drawWeek() {
    const start = weekStart();
    const end = new Date(start); end.setDate(start.getDate()+6);
    $("#coaching-month-label").textContent = start.getMonth()===end.getMonth()
      ? start.toLocaleDateString([], {month:"long",year:"numeric"})
      : start.toLocaleDateString([], {month:"short"})+" – "+end.toLocaleDateString([], {month:"short",year:"numeric"});
    weekHost.innerHTML = "";
    for (let i=0;i<7;i++) {
      const date = new Date(start); date.setDate(start.getDate()+i);
      const key = localDateKey(date);
      const day = document.createElement("button");
      day.type = "button";
      day.className = "bc-coaching-day"+(key===selectedDate?" is-selected":"")+(key===localDateKey(today)?" is-today":"");
      day.innerHTML = '<span>'+escapeHtml(date.toLocaleDateString([], {weekday:"short"}).slice(0,3).toUpperCase())+'</span><strong>'+date.getDate()+'</strong>';
      day.setAttribute("aria-pressed", String(key===selectedDate));
      day.addEventListener("click",()=>{selectedDate=key;drawWeek();drawSessions();});
      weekHost.appendChild(day);
    }
  }
  function drawSessions() {
    const daySessions = sessions.filter(row => {
      if (!row.scheduled_at) return false;
      const date = new Date(row.scheduled_at);
      return !Number.isNaN(date.getTime()) && localDateKey(date)===selectedDate;
    }).sort((a,b)=>new Date(a.scheduled_at)-new Date(b.scheduled_at));
    const weekStartDate = weekStart(), weekEndDate = new Date(weekStartDate); weekEndDate.setDate(weekEndDate.getDate()+7);
    const weekCount = sessions.filter(row => {
      if (!row.scheduled_at) return false;
      const date = new Date(row.scheduled_at);
      return !Number.isNaN(date.getTime()) && date>=weekStartDate && date<weekEndDate && String(row.status||"Scheduled").toLowerCase()==="scheduled";
    }).length;
    $("#coaching-summary-count").textContent = weekCount;
    $("#coaching-summary-copy").textContent = sessions.length+" coaching record"+(sessions.length===1?"":"s")+" saved for "+teamDisplay(activeTeam())+".";
    sessionHost.innerHTML = '<div class="bc-coaching-day-label">'+escapeHtml(new Date(selectedDate+"T12:00:00").toLocaleDateString([], {weekday:"long",month:"long",day:"numeric"}))+'</div>';
    if (!daySessions.length) {
      sessionHost.innerHTML += '<div class="bc-coaching-empty"><span>✦</span><strong>No sessions scheduled for this day</strong><p>Choose another date or schedule a coaching session.</p></div>';
      return;
    }
    daySessions.forEach(row => {
      const date = new Date(row.scheduled_at);
      const card = document.createElement("article");
      card.className = "bc-coaching-session-card";
      const time = date.toLocaleTimeString([], {hour:"numeric",minute:"2-digit"});
      const status = row.status || "Scheduled";
      card.innerHTML = '<div class="bc-coaching-session-time">'+escapeHtml(time)+' <span>· '+escapeHtml(status)+'</span></div><h3>'+escapeHtml(row.agent_name||"Team coaching")+'</h3><p class="bc-coaching-session-notes">'+escapeHtml(row.notes||"Coaching session")+'</p><div class="bc-coaching-session-footer"><span class="bc-coaching-attendees">Team BC · '+escapeHtml(teamDisplay(activeTeam()))+'</span><div class="bc-coaching-session-actions">'+(row.meet_link?'<a class="bc-coaching-join" href="'+escapeHtml(/^https?:\/\//i.test(row.meet_link)?row.meet_link:"https://"+row.meet_link)+'" target="_blank" rel="noopener noreferrer" data-meeting-link="true">Join session ↗</a>':'<span class="bc-coaching-no-link">No meeting link</span>')+(canManage?'<button type="button" class="bc-coaching-edit" data-edit="'+escapeHtml(row.id)+'">Edit</button><button type="button" class="bc-coaching-delete" data-delete="'+escapeHtml(row.id)+'">Delete</button>':'')+'</div></div>';
      sessionHost.appendChild(card);
    });
    sessionHost.querySelectorAll("[data-edit]").forEach(button=>button.addEventListener("click",()=>{const row=sessions.find(item=>String(item.id)===button.dataset.edit);if(row)showRecordForm("coaching",row);}));
    sessionHost.querySelectorAll("[data-delete]").forEach(button=>button.addEventListener("click",()=>deleteRecord("coaching",button.dataset.delete)));
  }
  const resourceGrid = $("#coaching-resource-grid");
  if (!resources.length) {
    resourceGrid.innerHTML = '<div class="bc-coaching-resource-empty"><strong>No training resources yet</strong><p>Add useful guides and links in the Quick Links section to show them here.</p></div>';
  } else {
    resources.slice(0,6).forEach((resource,index)=>{
      const card=document.createElement("a");
      const url=/^https?:\/\//i.test(resource.url||"")?resource.url:"https://"+(resource.url||"");
      card.className="bc-coaching-resource-card";
      card.href=url;card.target="_blank";card.rel="noopener noreferrer";
      card.innerHTML='<span class="bc-coaching-resource-icon">'+(index%2?"↗":"▷")+'</span><strong>'+escapeHtml(resource.title||"Team resource")+'</strong><small>'+escapeHtml(resource.description||"Saved team link")+'</small><span class="bc-coaching-resource-open">Open resource →</span>';
      resourceGrid.appendChild(card);
    });
  }
  if (canManage) {
    const toolbar=document.createElement("div");
    toolbar.className="bc-coaching-toolbar";
    toolbar.innerHTML='<button type="button" class="bc-coaching-schedule-button" id="coaching-add-session">+ Schedule session</button><button type="button" class="bc-coaching-bulk-button" id="coaching-bulk-import">Bulk import</button>';
    content.querySelector(".bc-coaching-section-head").appendChild(toolbar);
    $("#coaching-add-session").addEventListener("click",()=>showRecordForm("coaching"));
    $("#coaching-bulk-import").addEventListener("click",showBulkCoachingImport);
  }
  $("#coaching-prev-week").addEventListener("click",()=>{weekOffset--;const date=new Date(selectedDate+"T12:00:00");date.setDate(date.getDate()-7);selectedDate=localDateKey(date);drawWeek();drawSessions();});
  $("#coaching-next-week").addEventListener("click",()=>{weekOffset++;const date=new Date(selectedDate+"T12:00:00");date.setDate(date.getDate()+7);selectedDate=localDateKey(date);drawWeek();drawSessions();});
  drawWeek();drawSessions();
}


async function renderICLogsPage(content, isCurrent) {
  const rows = await fetchRows("team_ic_logs");
  if (!isCurrent()) return;
  recordsCache = rows;
  const canManage = canManageActiveTeam();
  let selectedId = rows[0]?.id ?? null;
  content.innerHTML =
    '<section class="bc-ic-page">' +
      '<div class="bc-ic-toolbar"><label class="bc-ic-search">⌕ <input id="ic-search" type="search" placeholder="Search by Log ID..." aria-label="Search IC logs"></label>' +
      '<div class="bc-ic-date-range"><span>▦</span><label><span class="sr-only">From date</span><input id="ic-date-from" type="date" aria-label="From date"></label><span>–</span><label><span class="sr-only">To date</span><input id="ic-date-to" type="date" aria-label="To date"></label></div>' +
      '<button type="button" class="bc-ic-export" id="ic-export-csv">↓ Export CSV</button></div>' +
      '<div class="bc-ic-stats" id="ic-stats"></div>' +
      '<div class="bc-ic-layout"><section class="bc-ic-table-panel"><div class="bc-ic-panel-head"><div><h2>Interaction records</h2><p>Team IC log entries</p></div><span id="ic-result-count"></span></div>' +
      '<div class="bc-ic-table-scroll"><table class="bc-ic-table"><thead><tr><th>LOG ID</th><th>AGENT NAME</th><th>CATEGORY</th><th>IC EXTENSION</th><th>DATE</th><th></th></tr></thead><tbody id="ic-table-body"></tbody></table></div>' +
      '<div id="ic-empty" class="bc-ic-empty" hidden>No IC logs match your search or date range.</div></section>' +
      '<aside class="bc-ic-detail" id="ic-detail"></aside></div>' +
      '<div class="bc-ic-form-host" id="record-form-host"></div><p class="notice" id="record-notice" role="status"></p>' +
    '</section>';
  const search = $("#ic-search"), from = $("#ic-date-from"), to = $("#ic-date-to");
  const body = $("#ic-table-body"), detail = $("#ic-detail");
  function logId(row) { return "IC-" + String(row.id || "").replace(/-/g,"").slice(0,4).toUpperCase(); }
  function filteredRows() {
    const q = search.value.trim().toLowerCase();
    return rows.filter(row => {
      const date = String(row.log_date || "").slice(0,10);
      return (!q || [logId(row),row.id,row.agent_name,row.category,row.details].join(" ").toLowerCase().includes(q)) &&
        (!from.value || date >= from.value) && (!to.value || date <= to.value);
    }).sort((a,b) => String(b.log_date||"").localeCompare(String(a.log_date||"")));
  }
  function drawDetail(row) {
    if (!row) {
      detail.innerHTML = '<div class="bc-ic-detail-empty"><span>◎</span><strong>Select an interaction</strong><p>Choose a record to review its details.</p></div>';
      return;
    }
    detail.innerHTML = '<div class="bc-ic-detail-head"><div><span>SELECTED RECORD</span><strong>'+escapeHtml(logId(row))+'</strong></div>' +
      (canManage ? '<div class="bc-ic-detail-actions"><button type="button" id="ic-edit-selected">Edit</button><button type="button" id="ic-delete-selected">Delete</button></div>' : '') +
      '</div><div class="bc-ic-detail-agent"><span class="bc-ic-agent-avatar">'+escapeHtml((row.agent_name||"?").trim().split(/\s+/).slice(0,2).map(x=>x[0]||"").join("").toUpperCase())+'</span><div><strong>'+escapeHtml(row.agent_name||"Unassigned")+'</strong><small>Agent</small></div></div>' +
      '<div class="bc-ic-detail-fields"><div><span>DATE</span><strong>'+escapeHtml(formatDate(row.log_date))+'</strong></div><div><span>CATEGORY</span><strong>'+escapeHtml(row.category||"—")+'</strong></div><div><span>IC EXTENSION / MINUTES</span><strong>'+escapeHtml(row.extension_minutes == null || row.extension_minutes === "" ? "—" : row.extension_minutes+" min")+'</strong></div></div>' +
      '<div class="bc-ic-detail-notes"><span>INTERACTION DETAILS</span><p>'+escapeHtml(row.details||"No details recorded.")+'</p></div><div class="bc-ic-detail-foot">TEAM BC · '+escapeHtml(teamDisplay(activeTeam()))+'</div>';
    $("#ic-edit-selected")?.addEventListener("click",()=>showRecordForm("ic-logs",row));
    $("#ic-delete-selected")?.addEventListener("click",()=>deleteRecord("ic-logs",row.id));
  }
  function draw() {
    const filtered = filteredRows();
    const reported = filtered.filter(r=>String(r.category||"").toLowerCase()==="reported").length;
    const notReported = filtered.filter(r=>String(r.category||"").toLowerCase()==="not reported").length;
    const durations = filtered.map(r=>Number(r.extension_minutes)).filter(n=>Number.isFinite(n)&&n>=0);
    const avg = durations.length ? Math.round(durations.reduce((sum,n)=>sum+n,0)/durations.length) : null;
    $("#ic-stats").innerHTML = [
      ["Interactions",filtered.length,"total"],
      ["Reported",reported,"reported"],
      ["Not reported",notReported,"pending"],
      ["Avg. extension",avg == null ? "—" : avg+" min","average"]
    ].map(([label,value,kind])=>'<article class="bc-ic-stat bc-ic-stat-'+kind+'"><strong>'+escapeHtml(value)+'</strong><span>'+escapeHtml(label)+'</span></article>').join("");
    $("#ic-result-count").textContent = filtered.length+" result"+(filtered.length===1?"":"s");
    body.innerHTML = filtered.map(row=>'<tr data-ic-id="'+escapeHtml(row.id)+'" class="'+(String(row.id)===String(selectedId)?"is-selected":"")+'"><td class="bc-ic-id">'+escapeHtml(logId(row))+'</td><td>'+escapeHtml(row.agent_name||"—")+'</td><td><span class="bc-ic-category">'+escapeHtml(row.category||"—")+'</span></td><td>'+escapeHtml(row.extension_minutes==null||row.extension_minutes===""?"—":row.extension_minutes+" min")+'</td><td>'+escapeHtml(formatDate(row.log_date))+'</td><td><button type="button" class="bc-ic-view" aria-label="View '+escapeHtml(logId(row))+'">›</button></td></tr>').join("");
    $("#ic-empty").hidden = filtered.length>0;
    if (!filtered.some(r=>String(r.id)===String(selectedId))) selectedId=filtered[0]?.id??null;
    drawDetail(filtered.find(r=>String(r.id)===String(selectedId))||null);
  }
  body.addEventListener("click",event=>{
    const row=event.target.closest("tr[data-ic-id]");
    if(row){selectedId=row.dataset.icId;draw();}
  });
  [search,from,to].forEach(el=>el.addEventListener(el===search?"input":"change",draw));
  function exportCsv() {
    const filtered=filteredRows();
    const columns=["Log ID","Agent name","Date","Category","IC extension / minutes","Details"];
    const values=filtered.map(row=>[logId(row),row.agent_name||"",row.log_date||"",row.category||"",row.extension_minutes??"",row.details||""]);
    const csv=[columns,...values].map(line=>line.map(value=>'"'+String(value).replace(/"/g,'""')+'"').join(",")).join("\r\n");
    const blob=new Blob(["\uFEFF"+csv],{type:"text/csv;charset=utf-8"});
    const url=URL.createObjectURL(blob),link=document.createElement("a");
    link.href=url;link.download="team-bc-ic-logs.csv";document.body.appendChild(link);link.click();link.remove();URL.revokeObjectURL(url);
  }
  $("#ic-export-csv").addEventListener("click",exportCsv);
  if (canManage) {
    const add=document.createElement("button");add.type="button";add.className="bc-ic-add";add.textContent="+ Add IC log";
    add.addEventListener("click",()=>showRecordForm("ic-logs"));
    content.querySelector(".bc-ic-panel-head").appendChild(add);
  }
  draw();
}

async function renderRecordsPage(page, content) {
  const config = pageConfig[page];
  const today = new Date();
  const localToday = [today.getFullYear(), String(today.getMonth() + 1).padStart(2, "0"), String(today.getDate()).padStart(2, "0")].join("-");
  const canManage = canManageActiveTeam();
  content.innerHTML = '<section class="content-panel"><div class="panel-heading"><div><h2>' + escapeHtml(config.plural[0].toUpperCase()+config.plural.slice(1)) + '</h2><p class="muted">Saved for ' + escapeHtml(teamDisplay(activeTeam())) + ' only.</p></div>' + (canManage ? '<div class="record-toolbar"><button type="button" class="primary action-button" id="add-record">+ Add ' + escapeHtml(config.singular) + '</button>' + (page === "coaching" ? '<button type="button" class="small-button action-button" id="bulk-coaching-toggle">Bulk import schedules</button>' : '') + '</div>' : '') + '</div>' + (page === "coaching" ? '<div class="daily-schedule-filter"><label for="coaching-schedule-date">Show agents scheduled on</label><input type="date" id="coaching-schedule-date" value="' + localToday + '"><p class="muted">Only coaching schedules for the selected day are shown.</p></div>' : '') + '<div id="bulk-coaching-host"></div><div id="record-form-host"></div><p class="notice" id="record-notice" role="status"></p><div id="records-list"><p class="muted">Loading records…</p></div></section>';
  if (canManage) $("#add-record").addEventListener("click", () => showRecordForm(page));
  if (page === "coaching") {
    if (canManage) $("#bulk-coaching-toggle").addEventListener("click", showBulkCoachingImport);
    $("#coaching-schedule-date").addEventListener("change", () => refreshRecordList("coaching"));
  }
  await refreshRecordList(page);
}
function showBulkCoachingImport() {
  if (!canManageActiveTeam()) return;
  const host = $("#bulk-coaching-host");
  if (host.innerHTML) { host.innerHTML = ""; return; }
  const today = new Date();
  const localToday = [today.getFullYear(), String(today.getMonth() + 1).padStart(2, "0"), String(today.getDate()).padStart(2, "0")].join("-");
  host.innerHTML = '<section class="record-form bulk-import"><h3>Paste coaching schedules</h3><p class="muted">You can paste a row directly from Google Sheets with 3 columns in this order: Time range, Agent name, Meeting link. Choose the date that applies to these rows. The start time will be saved as the schedule time, and the full time range will be kept in Coaching notes. You can also use the older 5-column format: Agent name, Date and time, Meeting link, Status, Coaching notes.</p><label>Schedule date for 3-column Google Sheets rows<input type="date" id="bulk-coaching-date" value="' + localToday + '" required></label><textarea id="bulk-coaching-text" rows="7" placeholder="12:30 – 13:00&#9;Neil Andre Tuballa&#9;meet.google.com/nji-pabi-cwm"></textarea><div class="form-actions"><button type="button" class="primary action-button" id="bulk-coaching-save">Import schedules</button><button type="button" class="small-button" id="bulk-coaching-cancel">Cancel</button></div><p class="notice" id="bulk-coaching-notice" role="status"></p></section>';
  $("#bulk-coaching-cancel").addEventListener("click", () => { host.innerHTML = ""; });
  $("#bulk-coaching-save").addEventListener("click", importBulkCoaching);
}
function parseSheetTimeRange(value) {
  const match = String(value || "").trim().match(/^(\d{1,2}):(\d{2})\s*(?:-|–|—|to)\s*(\d{1,2}):(\d{2})$/i);
  if (!match) return null;
  const startHour = Number(match[1]), startMinute = Number(match[2]);
  const endHour = Number(match[3]), endMinute = Number(match[4]);
  if (startHour > 23 || endHour > 23 || startMinute > 59 || endMinute > 59) return null;
  return {start: String(startHour).padStart(2, "0") + ":" + String(startMinute).padStart(2, "0"), range: match[1].padStart(2, "0") + ":" + match[2] + "–" + match[3].padStart(2, "0") + ":" + match[4]};
}
async function importBulkCoaching() {
  if (!canManageActiveTeam()) return;
  const input = $("#bulk-coaching-text");
  const notice = $("#bulk-coaching-notice");
  const button = $("#bulk-coaching-save");
  const selectedDate = $("#bulk-coaching-date")?.value || "";
  const lines = input.value.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  if (!lines.length) return message(notice, "Paste at least one schedule first.");
  const validStatuses = ["Scheduled","Completed","Cancelled"];
  const rows = [];
  const errors = [];
  lines.forEach((line, index) => {
    const columns = line.split("\t").map((part) => (part || "").trim());
    const pipeColumns = line.split("|").map((part) => (part || "").trim());
    const parts = columns.length > 1 ? columns : pipeColumns;
    if (index === 0 && /agent\s*name/i.test(parts[0] || "")) return;
    let agent, date, link, status, notes;
    if (parts.length === 3 && parseSheetTimeRange(parts[0])) {
      const time = parseSheetTimeRange(parts[0]);
      agent = parts[1];
      link = parts[2];
      if (!selectedDate) { errors.push("Line " + (index + 1) + ": choose the schedule date above."); return; }
      if (!agent) { errors.push("Line " + (index + 1) + ": agent name is required."); return; }
      date = new Date(selectedDate + "T" + time.start + ":00");
      status = "Scheduled";
      notes = "Time slot: " + time.range;
    } else {
      const [oldAgent, dateText, oldLink, statusText, oldNotes] = parts;
      agent = oldAgent;
      link = oldLink;
      const dateTextNormalized = dateText ? dateText.replace(" ", "T") : "";
      date = dateTextNormalized ? new Date(dateTextNormalized) : null;
      status = statusText ? validStatuses.find((item) => item.toLowerCase() === statusText.toLowerCase()) : "Scheduled";
      notes = oldNotes || null;
      if (!agent || !dateText || !date || Number.isNaN(date.getTime())) { errors.push("Line " + (index + 1) + ": agent name and a valid date/time are required. For a Google Sheets row, use Time range, Agent name, Meeting link."); return; }
      if (statusText && !status) { errors.push("Line " + (index + 1) + ": status must be Scheduled, Completed, or Cancelled."); return; }
    }
    if (Number.isNaN(date.getTime())) { errors.push("Line " + (index + 1) + ": date or time is invalid."); return; }
    if (activeTeamKey === "chenn" && !CHENN_AGENTS.includes(agent)) { errors.push("Line " + (index + 1) + ": agent name isn't in the Team Chenn list."); return; }
    if (link && !/^https?:\/\//i.test(link)) link = "https://" + link;
    rows.push({team_key:activeTeamKey,agent_name:agent,scheduled_at:date.toISOString(),meet_link:link||null,status,notes:notes||null,created_by:activeUser.id});
  });
  if (errors.length) return message(notice, errors.slice(0,5).join(" ") + (errors.length > 5 ? " And " + (errors.length - 5) + " more issue(s)." : ""));
  button.disabled = true;
  message(notice, "Importing " + rows.length + " schedule(s)…");
  try {
    const {error} = await supabaseClient.from("team_coaching").insert(rows);
    if (error) throw error;
    $("#bulk-coaching-host").innerHTML = "";
    message($("#record-notice"), rows.length + " coaching schedule(s) imported.");
    if ($("#coaching-dashboard")) await renderPage("coaching");
    else await refreshRecordList("coaching");
  } catch (error) {
    message(notice, friendlyError(error));
  } finally { button.disabled = false; }
}
async function refreshRecordList(page) {
  const host = $("#records-list");
  if (!host) return;
  host.innerHTML = paperCat.loading("Loading records…");
  try {
    recordsCache = await fetchRows(pageConfig[page].table);
    let visibleRows = recordsCache;
    if (page === "coaching") {
      const selectedDate = $("#coaching-schedule-date")?.value || "";
      visibleRows = recordsCache.filter((row) => {
        if (!row.scheduled_at || !selectedDate) return false;
        const scheduledDate = new Date(row.scheduled_at);
        if (Number.isNaN(scheduledDate.getTime())) return false;
        const localDate = [scheduledDate.getFullYear(), String(scheduledDate.getMonth() + 1).padStart(2, "0"), String(scheduledDate.getDate()).padStart(2, "0")].join("-");
        return localDate === selectedDate;
      });
    }
    host.innerHTML = visibleRows.length ? renderRecordList(page, visibleRows) : (page === "coaching" ? '<div class="empty-state">No coaching schedules for the selected date.</div>' : renderRecordList(page, visibleRows));
    host.querySelectorAll("[data-edit]").forEach((button) => button.addEventListener("click", () => {
      const row = recordsCache.find((item) => String(item.id) === button.dataset.edit);
      if (row) showRecordForm(page, row);
    }));
    host.querySelectorAll("[data-delete]").forEach((button) => button.addEventListener("click", () => deleteRecord(page, button.dataset.delete)));
  } catch (error) { host.innerHTML = '<p class="notice">' + escapeHtml(friendlyError(error)) + '</p>'; }
}
function showRecordForm(page, row=null) {
  if (!canManageActiveTeam()) return;
  editingRecordId = row?.id ?? null;
  const config = pageConfig[page];
  const host = $("#record-form-host");
  host.innerHTML = '<form id="record-form" class="record-form"><div class="form-grid">' + config.fields.map((field) => fieldMarkup(field,row||{})).join("") +
    '</div><div class="form-actions"><button class="primary action-button" type="submit">' + (row ? "Save changes" : "Save " + escapeHtml(config.singular)) + '</button><button type="button" class="small-button" id="cancel-record">Cancel</button></div><p class="notice" id="record-form-notice" role="status"></p></form>';
  $("#cancel-record").addEventListener("click", () => { host.innerHTML = ""; editingRecordId = null; });
  $("#record-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const submit = form.querySelector('button[type="submit"]');
    submit.disabled = true;
    const values = {};
    config.fields.forEach((field) => {
      let value = new FormData(form).get(field.key);
      if (typeof value === "string") value = value.trim();
      values[field.key] = value || null;
    });
    if (values.scheduled_at) values.scheduled_at = new Date(values.scheduled_at).toISOString();
    if (page === "quick-links" && values.url && !/^https?:\/\//i.test(values.url)) values.url = "https://" + values.url;
    try {
      let request = supabaseClient.from(config.table);
      if (editingRecordId) {
        const { error } = await request.update({...values, updated_at:new Date().toISOString()}).eq("id",editingRecordId).eq("team_key",activeTeamKey);
        if (error) throw error;
      } else {
        const { error } = await request.insert({...values, team_key:activeTeamKey, created_by:activeUser.id});
        if (error) throw error;
      }
      host.innerHTML = "";
      message($("#record-notice"), row ? "Changes saved." : "Record added.");
      editingRecordId = null;
      if (page === "coaching" && $("#coaching-dashboard")) await renderPage("coaching");
      else if (page === "ic-logs" || page === "quick-links") await renderPage(page);
      else await refreshRecordList(page);
    } catch (error) {
      message($("#record-form-notice"), friendlyError(error));
    } finally { submit.disabled = false; }
  });
}
async function deleteRecord(page, id) {
  if (!canManageActiveTeam()) return;
  const config = pageConfig[page];
  const row = recordsCache.find((item) => String(item.id) === String(id));
  const label = row?.[config.fields[0].key] || config.singular;
  if (!confirm('Delete this ' + config.singular + ' (' + label + ')? This cannot be undone.')) return;
  try {
    const { error } = await supabaseClient.from(config.table).delete().eq("id",id).eq("team_key",activeTeamKey);
    if (error) throw error;
    message($("#record-notice"), "Record deleted.");
    if (page === "coaching" && $("#coaching-dashboard")) await renderPage("coaching");
    else if (page === "ic-logs" || page === "quick-links") await renderPage(page);
    else await refreshRecordList(page);
  } catch (error) { message($("#record-notice"), friendlyError(error)); }
}
async function renderBCAIPage(content) {
  content.innerHTML = '<section class="content-panel bc-ai-panel"><div class="panel-heading"><div><h2>Upload a photo</h2><p class="muted">Choose a photo, pull the ball back, then release to shoot toward the hoop.</p></div></div>' +
    '<input id="bc-ai-photo-input" type="file" accept="image/jpeg,image/png,image/webp,image/gif" hidden><input id="bc-ai-replace-input" type="file" accept="image/jpeg,image/png,image/webp,image/gif" hidden>' +
    '<div class="bc-ai-court" id="bc-ai-court" tabindex="0" aria-label="Basketball court. Pull the ball back and release to shoot toward the hoop.">' +
      '<div class="bc-ai-court-lines" aria-hidden="true"></div><div class="bc-ai-backboard"></div><div class="bc-ai-hoop"><span class="bc-ai-net"></span></div>' +
      '<div class="bc-ai-instructions"><strong>Pull. Aim. Release!</strong><span>Drag the ball back, then let go</span><small>Choose a JPG, PNG, WEBP or GIF · Max 10 MB</small></div>' +
      '<div class="bc-ai-ball" id="bc-ai-ball" role="button" tabindex="0" aria-label="Pull basketball back and release to shoot">🏀</div>' +
      '<svg class="bc-ai-flight-path" id="bc-ai-flight-path" aria-hidden="true"><path id="bc-ai-flight-line" /></svg><div class="bc-ai-aim-guide" id="bc-ai-aim-guide" aria-hidden="true"></div><div class="bc-ai-power" id="bc-ai-power" aria-live="polite"></div>' +
      '<div class="bc-ai-selected" id="bc-ai-selected" hidden></div>' +
      '<div class="bc-ai-score-flash" id="bc-ai-score-flash" aria-live="polite"></div>' +
    '</div><div class="bc-ai-controls"><button type="button" class="small-button" id="bc-ai-browse">Choose photo</button></div>' +
    '<p class="notice" id="bc-ai-notice" role="status">Choose a photo, pull the basketball back, then release. Photos are private to ' + escapeHtml(teamDisplay(activeTeam())) + '.</p>' +
    '<div class="bc-ai-gallery-heading"><h3>Uploaded photos</h3><button type="button" class="small-button" id="bc-ai-refresh">Refresh</button></div><div class="bc-ai-gallery" id="bc-ai-gallery"><p class="muted">Loading photos…</p></div></section>';
  const input = $("#bc-ai-photo-input"), replaceInput = $("#bc-ai-replace-input"), court = $("#bc-ai-court"), ball = $("#bc-ai-ball");
  const hoop = court.querySelector(".bc-ai-hoop"), selected = $("#bc-ai-selected"), notice = $("#bc-ai-notice");
  const aimGuide = $("#bc-ai-aim-guide"), powerLabel = $("#bc-ai-power");
  let chosenFile = null, busy = false, pendingReplacePath = null, pointerOffset = {x:0,y:0}, draggingBall = false, dragStart = {x:0,y:0}, ballStart = {x:0,y:0};
  function chooseFile(file) {
    if (!file) return;
    if (!/^image\/(jpeg|png|webp|gif)$/i.test(file.type)) { message(notice, "Please choose a JPG, PNG, WEBP, or GIF photo."); return; }
    if (file.size > 10 * 1024 * 1024) { message(notice, "That photo is over 10 MB. Choose a smaller image."); return; }
    chosenFile = file;
    selected.hidden = false;
    selected.textContent = "📷 " + file.name + " · " + (file.size / 1024 / 1024).toFixed(2) + " MB";
    court.classList.add("has-photo");
    court.classList.remove("shot-made","shot-missed");
    message(notice, "Photo ready! Pull the ball back and release to shoot.");
  }
  input.addEventListener("change", () => chooseFile(input.files?.[0]));
  replaceInput.addEventListener("change", async () => {
    const file = replaceInput.files?.[0], oldPath = pendingReplacePath;
    replaceInput.value = ""; pendingReplacePath = null;
    if (!file || !oldPath) return;
    if (!/^image\/(jpeg|png|webp|gif)$/i.test(file.type)) { message(notice, "Please choose a JPG, PNG, WEBP, or GIF photo."); return; }
    if (file.size > 10 * 1024 * 1024) { message(notice, "That photo is over 10 MB. Choose a smaller image."); return; }
    if (!isEditablePhotoPath(oldPath)) { message(notice, "You can only replace photos you uploaded."); return; }
    const safeName = file.name.normalize("NFKD").replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/^-+|-+$/g, "").slice(-90) || "photo";
    const newPath = activeTeamKey + "/" + activeUser.id + "/" + Date.now() + "-" + safeName;
    replaceInput.disabled = true;
    message(notice, "Uploading replacement photo…");
    try {
      const { error: uploadError } = await supabaseClient.storage.from("bc-ai-photos").upload(newPath, file, {contentType:file.type, upsert:false});
      if (uploadError) throw uploadError;
      const { error: removeError } = await supabaseClient.storage.from("bc-ai-photos").remove([oldPath]);
      if (removeError) {
        message(notice, "Replacement uploaded, but the old photo could not be removed due to storage permissions. Both copies may appear.");
      } else {
        message(notice, "Photo replaced successfully.");
      }
      await loadBCAIGallery();
    } catch (error) {
      message(notice, "Could not replace photo: " + friendlyError(error));
    } finally { replaceInput.disabled = false; }
  });
  function isEditablePhotoPath(path) {
    const parts = String(path || "").split("/");
    return parts.length >= 3 && parts[0] === activeTeamKey && parts[1] === activeUser?.id;
  }
  $("#bc-ai-browse").addEventListener("click", () => { if (!busy) input.click(); });
  ["dragenter","dragover"].forEach((name) => court.addEventListener(name, (event) => { event.preventDefault(); if (!draggingBall) court.classList.add("is-dragging"); }));
  ["dragleave","drop"].forEach((name) => court.addEventListener(name, (event) => { event.preventDefault(); court.classList.remove("is-dragging"); }));
  court.addEventListener("drop", (event) => chooseFile(event.dataTransfer?.files?.[0]));
  const flightSvg = $("#bc-ai-flight-path"), flightLine = $("#bc-ai-flight-line");
  let activePointer = null, hideFlightTimer = null;
  function geometry() {
    const rect=court.getBoundingClientRect(), h=hoop.getBoundingClientRect();
    const sx=rect.width/court.offsetWidth||1, sy=rect.height/court.offsetHeight||1;
    const left=rect.left+court.clientLeft*sx, top=rect.top+court.clientTop*sy;
    return {width:court.clientWidth,height:court.clientHeight,sx,sy,left,top,
      target:{x:(h.left+h.width/2-left)/sx,y:(h.top+h.height/2-top)/sy}};
  }
  function point(event,g){return {x:(event.clientX-g.left)/g.sx,y:(event.clientY-g.top)/g.sy};}
  function center(g){const r=ball.getBoundingClientRect();return {x:(r.left+r.width/2-g.left)/g.sx,y:(r.top+r.height/2-g.top)/g.sy};}
  function trajectory(start,launch,g){
    const distance=Math.hypot(launch.x,launch.y), length=distance||1;
    const dx=g.target.x-start.x,dy=g.target.y-start.y;
    const alignment=(launch.x*dx+launch.y*dy)/(length*(Math.hypot(dx,dy)||1));
    const made=distance>=28&&alignment>=.82;
    const travel=Math.max(85,Math.min(g.width*.58,75+distance*1.15));
    const end=made?g.target:{x:Math.max(18,Math.min(g.width-18,start.x+launch.x/length*travel)),y:Math.max(18,Math.min(g.height-18,start.y+launch.y/length*travel))};
    const lift=Math.min(g.height*.78,Math.max(150,Math.hypot(end.x-start.x,end.y-start.y)*.62));
    return {start,end,control:{x:(start.x+end.x)/2,y:(start.y+end.y)/2-lift},made,distance};
  }
  function drawPath(p,g,preview){
    flightSvg.setAttribute("viewBox","0 0 "+g.width+" "+g.height);
    flightSvg.setAttribute("preserveAspectRatio","none");
    flightLine.setAttribute("d","M "+p.start.x+" "+p.start.y+" Q "+p.control.x+" "+p.control.y+" "+p.end.x+" "+p.end.y);
    flightSvg.classList.toggle("is-preview",preview);
    flightSvg.classList.toggle("is-off-target",!p.made);
    flightSvg.classList.add("is-visible");
  }
  function drawFlightPreview(){
    if(!court.isConnected||busy||draggingBall)return;
    flightSvg.classList.remove("is-visible","is-preview","is-off-target");
  }
  function resetDrag(){
    draggingBall=false;activePointer=null;ball.classList.remove("is-grabbed");court.classList.remove("is-dragging");
    aimGuide.hidden=true;powerLabel.hidden=true;
    ball.style.left="";ball.style.top="";ball.style.right="";ball.style.bottom="";
    drawFlightPreview();
  }
  function updateDrag(event){
    const g=geometry(), p=point(event,g);
    const x=Math.max(0,Math.min(g.width-ball.offsetWidth,p.x-pointerOffset.x));
    const y=Math.max(0,Math.min(g.height-ball.offsetHeight,p.y-pointerOffset.y));
    ball.style.left=x+"px";ball.style.top=y+"px";
    const c={x:x+ball.offsetWidth/2,y:y+ball.offsetHeight/2};
    const launch={x:dragStart.x-p.x,y:dragStart.y-p.y};
    const shot=trajectory(c,launch,g);
    if(shot.distance>=2)drawPath(shot,g,true);else flightSvg.classList.remove("is-visible");
    powerLabel.style.left=c.x+"px";powerLabel.style.top=(c.y+20)+"px";
    powerLabel.textContent="POWER "+Math.min(100,Math.round(shot.distance/1.25))+"%"+(shot.made?" · ON TARGET":"");
    return shot;
  }
  aimGuide.hidden=true;powerLabel.hidden=true;
  ball.addEventListener("pointerdown",event=>{
    if(busy||draggingBall||event.button!==0)return;
    event.preventDefault();clearTimeout(hideFlightTimer);
    const g=geometry(),p=point(event,g),c=center(g);
    ballStart={x:c.x-ball.offsetWidth/2,y:c.y-ball.offsetHeight/2};
    pointerOffset={x:p.x-ballStart.x,y:p.y-ballStart.y};dragStart=p;
    ball.style.left=ballStart.x+"px";ball.style.top=ballStart.y+"px";ball.style.right="auto";ball.style.bottom="auto";
    flightSvg.classList.remove("is-visible","is-preview","is-off-target");
    court.classList.remove("shot-made","shot-missed");
    ball.classList.add("is-grabbed");draggingBall=true;activePointer=event.pointerId;
    ball.setPointerCapture(event.pointerId);court.classList.add("is-dragging");powerLabel.hidden=false;
    updateDrag(event);
    message(notice,chosenFile?"Aim the dotted arc toward the hoop, then release.":"Choose a photo first. Then pull the ball back and release.");
  });
  ball.addEventListener("pointermove",event=>{if(draggingBall&&event.pointerId===activePointer)updateDrag(event);});
  ball.addEventListener("pointerup",async event=>{
    if(!draggingBall||event.pointerId!==activePointer)return;
    const shot=updateDrag(event);
    draggingBall=false;activePointer=null;ball.classList.remove("is-grabbed");court.classList.remove("is-dragging");powerLabel.hidden=true;
    if(!chosenFile||shot.distance<12){message(notice,!chosenFile?"Choose a photo first, then pull the ball back and release to shoot.":"Pull the ball back a little, then release!");resetDrag();return;}
    await shootBall(shot);
  });
  ball.addEventListener("pointercancel",event=>{if(event.pointerId===activePointer)resetDrag();});
  ball.addEventListener("lostpointercapture",event=>{if(event.pointerId===activePointer)resetDrag();});
  ball.addEventListener("keydown",event=>{
    if((event.key==="Enter"||event.key===" ")&&!busy){event.preventDefault();if(!chosenFile)input.click();else message(notice,"Use your mouse or finger to pull the basketball back, then release.");}
  });
  async function shootBall(shot) {
    if(!chosenFile||busy)return;
    const {start:startCenter,end:endCenter,control,made:isSuccessfulShot,distance:pullDistance}=shot;
    const endPosition={x:endCenter.x-ball.offsetWidth/2,y:endCenter.y-ball.offsetHeight/2};
    drawPath(shot,geometry(),false);
    busy = true; input.disabled = true; ball.classList.add("is-uploading");
    court.classList.remove("shot-made","shot-missed");
    message(notice, isSuccessfulShot ? "Watch the ball fly toward the hoop…" : "Watch the shot travel — that one is off target.");
    const duration = Math.max(520,Math.min(1050,1050-pullDistance*1.1));
    const keyframes = Array.from({length:61},(_,i)=>i/60).map((t) => {
      const inverse=1-t;
      const x=inverse*inverse*startCenter.x+2*inverse*t*control.x+t*t*endCenter.x;
      const y=inverse*inverse*startCenter.y+2*inverse*t*control.y+t*t*endCenter.y;
      return {left:(x-ball.offsetWidth/2)+"px",top:(y-ball.offsetHeight/2)+"px",transform:"rotate("+(t*560)+"deg) scale("+(1-t*.42)+")",opacity:1,offset:t};
    });
    try {
      if (ball.animate) { const animation=ball.animate(keyframes,{duration,easing:"linear",fill:"forwards"}); await animation.finished; }
      else { ball.style.left=endPosition.x+"px"; ball.style.top=endPosition.y+"px"; await new Promise(resolve=>setTimeout(resolve,duration)); }
      if (!isSuccessfulShot) {
        court.classList.add("shot-missed");
        $("#bc-ai-score-flash").textContent = "OFF TARGET — BALL LANDED HERE";
        const reason = pullDistance < 28 ? "Pull farther back for more power." : "The ball landed away from the hoop. Adjust your pull direction and try again.";
        message(notice, "Missed shot. " + reason + " Your photo is still selected and has NOT been uploaded.");
        hideFlightTimer = setTimeout(() => flightSvg.classList.remove("is-visible"),4500);
        return;
      }
      const safeName = chosenFile.name.normalize("NFKD").replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/^-+|-+$/g, "").slice(-90) || "photo";
      const path = activeTeamKey + "/" + activeUser.id + "/" + Date.now() + "-" + safeName;
      const { error } = await supabaseClient.storage.from("bc-ai-photos").upload(path, chosenFile, {contentType:chosenFile.type, upsert:false});
      if (error) throw error;
      court.classList.add("shot-made");
      $("#bc-ai-score-flash").textContent = "SWISH! PHOTO UPLOADED ✓";
      message(notice, "Great shot! Your photo was uploaded successfully.");
      chosenFile = null; input.value = ""; selected.hidden = true; selected.textContent = ""; court.classList.remove("has-photo");
      await loadBCAIGallery();
      hideFlightTimer = setTimeout(() => flightSvg.classList.remove("is-visible"),2200);
    } catch (error) {
      court.classList.remove("shot-made"); court.classList.add("shot-missed");
      $("#bc-ai-score-flash").textContent = "REBOUND — TRY AGAIN";
      message(notice, "Upload failed: " + friendlyError(error) + " Your photo is still selected, so try again.");
      hideFlightTimer = setTimeout(() => flightSvg.classList.remove("is-visible"),2200);
    } finally {
      busy = false; input.disabled = false; ball.classList.remove("is-uploading");
      ball.style.left=""; ball.style.top=""; ball.style.right=""; ball.style.bottom="";
      if (ball.getAnimations) ball.getAnimations().forEach(animation=>animation.cancel());
    }
  }
  async function loadBCAIGallery() {
    const gallery = $("#bc-ai-gallery");
    gallery.innerHTML = paperCat.loading("Loading photos…");
    try {
      const { data, error } = await supabaseClient.storage.from("bc-ai-photos").list(activeTeamKey, {limit:100, sortBy:{column:"created_at",order:"desc"}});
      if (error) throw error;
      const folders = (data || []).filter((item) => item.id === null);
      const files = (data || []).filter((item) => item.id !== null && item.name);
      const allFiles = [];
      for (const folder of folders) {
        const { data: nested, error: nestedError } = await supabaseClient.storage.from("bc-ai-photos").list(activeTeamKey + "/" + folder.name, {limit:100, sortBy:{column:"created_at",order:"desc"}});
        if (!nestedError) {
          for (const item of (nested || []).filter((entry) => entry.id !== null && entry.name)) {
            allFiles.push({name:item.name,path:activeTeamKey + "/" + folder.name + "/" + item.name,created_at:item.created_at});
          }
        }
      }
      for (const item of files) allFiles.push({name:item.name,path:activeTeamKey + "/" + item.name,created_at:item.created_at});
      allFiles.sort((a,b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));
      if (!allFiles.length) { gallery.innerHTML = '<div class="empty-state">No photos yet. Be the first to score!</div>'; return; }
      gallery.innerHTML = "";
      for (const item of allFiles) {
        const { data: signed, error: signError } = await supabaseClient.storage.from("bc-ai-photos").createSignedUrl(item.path, 3600);
        if (signError || !signed?.signedUrl) continue;
        const card = document.createElement("div");
        card.className = "bc-ai-photo-card";
        const preview = document.createElement("a");
        preview.className = "bc-ai-photo-preview"; preview.href = signed.signedUrl; preview.target = "_blank"; preview.rel = "noopener noreferrer"; preview.setAttribute("aria-label", "Open " + item.name);
        const img = document.createElement("img"); img.src = signed.signedUrl; img.alt = item.name; img.loading = "lazy";
        const caption = document.createElement("span"); caption.textContent = item.name;
        preview.append(img, caption); card.appendChild(preview);

        const commentsPanel = document.createElement("div");
        commentsPanel.className = "bc-ai-comments";
        const commentsHeading = document.createElement("div");
        commentsHeading.className = "bc-ai-comments-heading";
        commentsHeading.innerHTML = '<strong>💬 Photo reminders</strong><span>Team notes</span>';
        const commentsList = document.createElement("div");
        commentsList.className = "bc-ai-comments-list";
        commentsList.innerHTML = '<p class="muted">Loading comments…</p>';
        const commentForm = document.createElement("form");
        commentForm.className = "bc-ai-comment-form";
        const commentInput = document.createElement("textarea");
        commentInput.name = "comment";
        commentInput.maxLength = 1000;
        commentInput.rows = 2;
        commentInput.placeholder = "Add a reminder or note about this photo…";
        commentInput.setAttribute("aria-label", "Comment on this photo");
        commentInput.required = true;
        const commentSubmit = document.createElement("button");
        commentSubmit.type = "submit";
        commentSubmit.className = "small-button";
        commentSubmit.textContent = "Add comment";
        commentForm.append(commentInput, commentSubmit);
        commentsPanel.append(commentsHeading, commentsList, commentForm);
        card.appendChild(commentsPanel);
        async function refreshPhotoComments() {
          commentsList.innerHTML = '<p class="muted">Loading comments…</p>';
          try {
            const { data: comments, error: commentsError } = await supabaseClient.from("team_bc_ai_photo_comments")
              .select("id, user_id, comment_text, created_at").eq("team_key", activeTeamKey).eq("photo_path", item.path)
              .order("created_at", {ascending:true});
            if (commentsError) throw commentsError;
            commentsList.innerHTML = "";
            if (!comments?.length) {
              commentsList.innerHTML = '<p class="bc-ai-no-comments">No reminders yet. Leave the first note ✨</p>';
              return;
            }
            for (const comment of comments) {
              const entry = document.createElement("article");
              entry.className = "bc-ai-comment";
              const author = document.createElement("strong");
              author.textContent = comment.user_id === activeUser?.id ? "You" : "Team member";
              const date = document.createElement("time");
              date.dateTime = comment.created_at;
              date.textContent = formatDate(comment.created_at, true);
              const body = document.createElement("p");
              body.textContent = comment.comment_text;
              entry.append(author, date, body);
              commentsList.appendChild(entry);
            }
          } catch (error) {
            commentsList.innerHTML = '<p class="bc-ai-no-comments">Comments need to be enabled in Supabase before they can be loaded.</p>';
          }
        }
        commentForm.addEventListener("submit", async (event) => {
          event.preventDefault();
          const text = commentInput.value.trim();
          if (!text) return;
          commentSubmit.disabled = true;
          commentSubmit.textContent = "Saving…";
          try {
            const { error: insertCommentError } = await supabaseClient.from("team_bc_ai_photo_comments").insert({
              team_key: activeTeamKey, photo_path: item.path, user_id: activeUser.id, comment_text: text
            });
            if (insertCommentError) throw insertCommentError;
            commentInput.value = "";
            await refreshPhotoComments();
          } catch (error) {
            message(notice, "Couldn't save the photo comment. Make sure the BC AI comments SQL setup has been run. " + friendlyError(error));
          } finally {
            commentSubmit.disabled = false;
            commentSubmit.textContent = "Add comment";
          }
        });
        await refreshPhotoComments();

        if (isEditablePhotoPath(item.path)) {
          const actions = document.createElement("div"); actions.className = "bc-ai-photo-actions";
          const replaceButton = document.createElement("button"); replaceButton.type = "button"; replaceButton.className = "small-button"; replaceButton.textContent = "Replace"; replaceButton.addEventListener("click", () => { pendingReplacePath = item.path; replaceInput.click(); });
          const deleteButton = document.createElement("button"); deleteButton.type = "button"; deleteButton.className = "small-button bc-ai-delete-button"; deleteButton.textContent = "Delete";
          deleteButton.addEventListener("click", async () => {
            if (!isEditablePhotoPath(item.path) || !confirm("Delete this photo permanently? This cannot be undone.")) return;
            deleteButton.disabled = true;
            message(notice, "Deleting photo…");
            try {
              const { error } = await supabaseClient.storage.from("bc-ai-photos").remove([item.path]);
              if (error) throw error;
              message(notice, "Photo deleted.");
              await loadBCAIGallery();
            } catch (error) {
              message(notice, "Could not delete photo: " + friendlyError(error));
              deleteButton.disabled = false;
            }
          });
          actions.append(replaceButton, deleteButton); card.appendChild(actions);
        }
        gallery.appendChild(card);
      }
      if (!gallery.children.length) gallery.innerHTML = '<p class="muted">Photos are saved, but previews could not be loaded. Try refreshing.</p>';
    } catch (error) { gallery.innerHTML = '<p class="notice">' + escapeHtml(friendlyError(error)) + '</p>'; }
  }
  $("#bc-ai-refresh").addEventListener("click", loadBCAIGallery);
  await loadBCAIGallery();
}
const bcReviewCategories = ["General", "Allowed Variation", "Misspelling", "Different Brand", "Walmart Brand", "PCB Unrelated"];
const bcCommentCategoryFallback = new Map();
const bcCommentPages = {
  "bc-ai-comment-template": { table: "team_bc_ai_comment_templates", heading: "BC AI Comment Templates", label: "template" },
  "bc-ai-comments": { table: "team_bc_ai_comments", heading: "BC AI Comments", label: "comment", sampleLinks: true },
};

function paginateCommentText(text, fits) {
  if (fits(text)) return [text];
  const characters = typeof Intl.Segmenter === "function"
    ? Array.from(new Intl.Segmenter().segment(text), part => part.segment)
    : Array.from(text);
  const pages = [];
  for (let start = 0; start < characters.length;) {
    let end = start + 1;
    let low = end + 1;
    let high = characters.length;
    while (low <= high) {
      const middle = Math.floor((low + high) / 2);
      if (fits(characters.slice(start, middle).join(""))) {
        end = middle;
        low = middle + 1;
      } else {
        high = middle - 1;
      }
    }
    if (end < characters.length) {
      const earliestBreak = start + Math.floor((end - start) * 0.75);
      for (let index = end - 1; index >= earliestBreak; index--) {
        if (!/\s/u.test(characters[index])) continue;
        end = index + 1;
        break;
      }
    }
    pages.push(characters.slice(start, end).join(""));
    start = end;
  }
  return pages;
}

async function renderBCAIComments(content, { table, heading, label, sampleLinks = false }) {
  const teamKey = activeTeamKey;
  const userId = activeUser.id;
  const plural = label + "s";
  const entryLabel = label === "template" ? "comment template" : "comment";
  const titleLabel = label === "template" ? "Template title" : "Comment title";
  const categories = bcReviewCategories;
  const columns = "id,title,category,comment_text,created_by" + (sampleLinks ? ",sample_url,additional_sample_urls" : "");
  const preferenceKey = "teamBcCommentCategory:" + userId + ":" + teamKey + ":" + table + ":";

  function readCategoryPreference(setting) {
    const key = preferenceKey + setting;
    try {
      const value = bcCommentCategoryFallback.has(key)
        ? bcCommentCategoryFallback.get(key)
        : localStorage.getItem(key);
      return categories.includes(value) ? value : "";
    } catch {
      return "";
    }
  }

  function saveCategoryPreference(setting, value) {
    const key = preferenceKey + setting;
    try {
      localStorage.setItem(key, value);
      bcCommentCategoryFallback.delete(key);
    } catch {
      bcCommentCategoryFallback.set(key, value);
    }
  }

  content.innerHTML = `
    <section class="content-panel bc-template-panel" aria-label="${heading}">
      <div class="bc-template-toolbar">
        <input id="template-search" type="search" aria-label="Search ${plural}" placeholder="Search ${plural}…">
        <select id="template-category-filter" aria-label="Filter by category"><option value="">All categories</option></select>
        <button type="button" class="primary action-button" id="add-comment-template">+ Add ${label}</button>
      </div>
      <p class="notice" id="comment-template-notice" role="status"></p>
      <p class="sr-only" id="comment-copy-status" role="status" aria-atomic="true"></p>
      <div class="bc-template-browser">
        <section class="bc-template-index" aria-labelledby="comment-index-title" hidden>
          <h2 id="comment-index-title">Choose a ${label}</h2>
          <ul class="bc-template-titles"></ul>
        </section>
        <div id="comment-template-list" class="bc-template-stage" role="region" aria-label="Selected ${label}"></div>
      </div>
      <dialog id="comment-template-form-host" class="bc-template-dialog" aria-labelledby="comment-template-form-title"></dialog>
    </section>`;

  const panel = content.firstElementChild;
  const indexPanel = panel.querySelector(".bc-template-index");
  const titleList = panel.querySelector(".bc-template-titles");
  const list = panel.querySelector("#comment-template-list");
  const formHost = panel.querySelector("#comment-template-form-host");
  const notice = panel.querySelector("#comment-template-notice");
  const copyStatus = panel.querySelector("#comment-copy-status");
  const search = panel.querySelector("#template-search");
  const categoryFilter = panel.querySelector("#template-category-filter");
  const copyCat = document.createElement("img");
  copyCat.className = "bc-template-copy-cat";
  copyCat.alt = "";
  copyCat.decoding = "async";
  copyCat.width = 240;
  copyCat.height = 240;
  copyCat.src = "./copy-cat.webp";
  let entries = null;
  let latestLoad = 0;
  let latestCopy = 0;
  let matching = [];
  let selected = null;
  let parts = [];
  let partIndex = 0;
  let pageSize = "";

  for (const category of categories) categoryFilter.add(new Option(category, category));
  categoryFilter.value = readCategoryPreference("filter");

  async function loadEntries() {
    const request = ++latestLoad;
    entries = null;
    indexPanel.hidden = true;
    list.innerHTML = paperCat.loading(`Loading ${plural}…`);
    try {
      const { data, error } = await supabaseClient.from(table)
        .select(columns).eq("team_key", teamKey)
        .order("created_at", { ascending: false });
      if (request !== latestLoad || !panel.isConnected) return;
      if (error) throw error;
      entries = data || [];
      renderList();
    } catch (error) {
      if (request !== latestLoad || !panel.isConnected) return;
      list.innerHTML = `<div class="empty-state">Could not load ${plural}. <button type="button" class="small-button">Try again</button></div>`;
      list.querySelector("button").addEventListener("click", loadEntries);
      message(notice, friendlyError(error));
    }
  }

  function renderList() {
    if (!entries) return;
    const query = search.value.trim().toLowerCase();
    const category = categoryFilter.value;
    matching = entries.filter((entry) => {
      const matchesCategory = !category || entry.category === category;
      const matchesText = !query || [entry.title, entry.category, entry.comment_text]
        .some((value) => String(value || "").toLowerCase().includes(query));
      return matchesCategory && matchesText;
    });
    if (!matching.length) {
      selected = null;
      indexPanel.hidden = true;
      titleList.replaceChildren();
      list.innerHTML = entries.length
        ? `<div class="empty-state">No matching ${plural}.</div>`
        : `<div class="empty-state">No ${plural} yet. Add the first ${entryLabel}.</div>`;
      return;
    }
    selected = matching.find(entry => entry.id === selected?.id) || matching[0];
    indexPanel.hidden = false;
    drawTitles();
    showCard();
  }

  function drawTitles() {
    const titles = matching.map(entry => {
      const row = document.createElement("li");
      const button = document.createElement("button");
      button.type = "button";
      button.title = entry.title;
      button.setAttribute("aria-controls", "comment-template-list");
      button.setAttribute("aria-pressed", String(entry === selected));
      const title = document.createElement("span");
      title.textContent = entry.title;
      button.append(title);
      button.addEventListener("click", () => {
        if (entry === selected) return;
        selected = entry;
        titleList.querySelector('[aria-pressed="true"]')?.setAttribute("aria-pressed", "false");
        button.setAttribute("aria-pressed", "true");
        showCard();
      });
      row.append(button);
      return row;
    });
    titleList.replaceChildren(...titles);
    const selection = titleList.querySelector('[aria-pressed="true"]');
    const visible = titleList.getBoundingClientRect();
    const row = selection.getBoundingClientRect();
    if (row.top < visible.top) {
      titleList.scrollTop += row.top - visible.top - 3;
    } else if (row.bottom > visible.bottom) {
      titleList.scrollTop += row.bottom - visible.bottom + 3;
    }
  }

  function drawPart() {
    list.querySelector(".bc-template-copy").textContent = parts[partIndex];
    list.querySelector("[data-comment-part]").value = String(partIndex);
  }

  function fitCard(offset = 0) {
    const copy = list.querySelector(".bc-template-copy");
    const height = copy?.clientHeight;
    if (!copy || !selected) return;
    pageSize = copy.clientWidth + ":" + height;
    parts = paginateCommentText(selected.comment_text, text => {
      copy.textContent = text;
      return !height || copy.scrollHeight <= height;
    });
    partIndex = 0;
    while (partIndex < parts.length - 1 && offset >= parts[partIndex].length) {
      offset -= parts[partIndex].length;
      partIndex++;
    }
    const partPicker = list.querySelector("[data-comment-part]");
    partPicker.replaceChildren(...parts.map((_, index) =>
      new Option((index + 1) + " of " + parts.length, String(index))
    ));
    partPicker.parentElement.hidden = parts.length < 2;
    drawPart();
  }

  function showCard() {
    list.replaceChildren(renderCard(selected));
    fitCard();
  }

  function refitCard() {
    const offset = parts.slice(0, partIndex).reduce((length, part) => length + part.length, 0);
    fitCard(offset);
  }

  function savedSampleLinks(item) {
    const urls = [item?.sample_url, ...(item?.additional_sample_urls || [])];
    return [...new Set(urls.map(httpHref).filter(Boolean))];
  }

  function sampleLinkMarkup(item) {
    if (!sampleLinks) return "";
    const links = savedSampleLinks(item);
    if (!links.length) return "";
    if (links.length === 1) {
      return '<a class="small-button bc-sample-link" href="' + escapeHtml(links[0]) + '" target="_blank" rel="noopener noreferrer">View sample <span aria-hidden="true">↗</span></a>';
    }
    return `
      <details class="bc-comment-links">
        <summary class="small-button">View links (${links.length})</summary>
        <ol class="bc-comment-link-list">
          ${links.map(url => '<li><a href="' + escapeHtml(url) + '" target="_blank" rel="noopener noreferrer">' + escapeHtml(url.replace(/^https?:\/\//, "")) + ' <span aria-hidden="true">↗</span></a></li>').join("")}
        </ol>
      </details>`;
  }

  function renderCard(item) {
    const card = document.createElement("article");
    card.className = "bc-template-card";
    card.innerHTML = `
      <div class="bc-template-card-top"><div>
        <h3>${escapeHtml(item.title)}</h3>
        <span class="bc-template-category">${escapeHtml(item.category || "General")}</span>
      </div><div class="bc-template-copy-feedback" aria-hidden="true"></div></div>
      <p class="bc-template-copy"></p>
      <div class="bc-template-actions">
        <button type="button" class="primary action-button" data-copy>Copy comment</button>
        ${sampleLinkMarkup(item)}
        <label class="bc-template-part-control" hidden>Part
          <select data-comment-part aria-label="${label === "comment" ? "Comment" : "Template"} part"></select>
        </label>
      </div>`;

    const partPicker = card.querySelector("[data-comment-part]");
    card.querySelector("[data-copy]").after(paperDesk.pinButton(label, item.id, item.title, notice));
    partPicker.addEventListener("change", () => {
      partIndex = Number(partPicker.value);
      drawPart();
    });
    card.querySelector("[data-copy]").addEventListener("click", async () => {
      const request = ++latestCopy;
      const copied = await copyWorkspaceText(item.comment_text);
      if (request !== latestCopy || !panel.isConnected) return;
      const feedback = card.querySelector(".bc-template-copy-feedback");
      feedback.replaceChildren();
      if (!copied) {
        message(copyStatus, "");
        message(notice, "Copy failed. Select and copy the comment manually.");
        return;
      }

      message(notice, "");
      message(copyStatus, "Copied “" + item.title + "”.");
      if (card.isConnected) {
        const stamp = document.createElement("span");
        stamp.className = "bc-template-copy-stamp";
        stamp.textContent = "Copied";
        feedback.append(stamp);
        if (copyCat.complete && copyCat.naturalWidth) {
          const path = document.createElement("span");
          path.className = "bc-template-copy-path";
          const walker = document.createElement("span");
          walker.className = "bc-template-copy-walk";
          walker.append(copyCat.cloneNode());
          path.append(walker);
          feedback.append(path);
        }
      }
    });

    if (item.created_by === userId) {
      const actions = card.querySelector(".bc-template-actions");
      const edit = document.createElement("button");
      edit.type = "button";
      edit.className = "small-button";
      edit.textContent = "Edit";
      edit.addEventListener("click", () => showForm(item));

      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "small-button danger";
      remove.textContent = "Delete";
      remove.addEventListener("click", async () => {
        if (!confirm("Delete this " + entryLabel + "?")) return;
        remove.disabled = true;
        try {
          const { data, error } = await supabaseClient.from(table).delete()
            .eq("id", item.id).eq("team_key", teamKey).eq("created_by", userId)
            .select("id").maybeSingle();
          if (error) throw error;
          if (!panel.isConnected || activeUser?.id !== userId || activeTeamKey !== teamKey) return;
          message(notice, data ? "Deleted." : "This " + entryLabel + " is no longer available.");
          if (data) paperCat.shred(panel);
          await loadEntries();
        } catch (error) {
          message(notice, friendlyError(error));
        } finally {
          remove.disabled = false;
        }
      });
      actions.append(edit, remove);
    }
    return card;
  }

  function showForm(item) {
    const availableCategories = [...new Set([...categories, item?.category || "General"])];
    formHost.innerHTML = `
      <form id="comment-template-form" class="bc-template-form">
        <h3 id="comment-template-form-title">${item ? "Edit " : "New "}${entryLabel}</h3>
        <div class="form-grid">
          <label>${titleLabel}<input name="title" maxlength="100" required></label>
          <label>Category<select name="category">${availableCategories.map((value) => "<option>" + escapeHtml(value) + "</option>").join("")}</select></label>
          <label class="bc-template-full">Comment text<textarea name="comment_text" rows="5" maxlength="3000" required placeholder="Write the comment you want to reuse…"></textarea></label>
          ${sampleLinks ? '<label class="bc-template-full">Links (optional)<textarea name="sample_links" rows="3" spellcheck="false" autocapitalize="off" placeholder="Paste one link per line"></textarea></label>' : ""}
        </div>
        <div class="form-actions">
          <button type="submit" class="primary action-button">Save ${label}</button>
          <button type="button" class="small-button" id="cancel-comment-template">Cancel</button>
        </div>
        <p class="notice" data-template-form-notice role="status"></p>
      </form>`;

    const form = formHost.firstElementChild;
    const formNotice = form.querySelector("[data-template-form-notice]");
    const categoryInput = form.elements.category;
    if (sampleLinks) form.elements.sample_links.value = savedSampleLinks(item).join("\n");
    if (item) {
      form.elements.title.value = item.title;
      categoryInput.value = item.category || "General";
      form.elements.comment_text.value = item.comment_text;
    } else {
      categoryInput.value = readCategoryPreference("new") || categoryFilter.value || "General";
      categoryInput.addEventListener("change", () => saveCategoryPreference("new", categoryInput.value));
    }
    formHost.showModal();
    form.elements.title.focus();
    form.querySelector("#cancel-comment-template").addEventListener("click", () => formHost.close());
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const submit = form.querySelector('[type="submit"]');
      const payload = {
        title: form.elements.title.value.trim(),
        category: form.elements.category.value,
        comment_text: form.elements.comment_text.value.trim(),
      };
      if (!payload.title || !payload.comment_text) {
        message(formNotice, "Enter a title and comment text.");
        return;
      }
      if (sampleLinks) {
        const input = form.elements.sample_links;
        const urls = input.value.split(/\r?\n/).map(line => line.trim()).filter(Boolean).map(httpHref);
        if (urls.some(url => !url)) {
          message(formNotice, "Enter valid website links, one per line.");
          input.focus();
          return;
        }
        const [first = null, ...additional] = new Set(urls);
        payload.sample_url = first;
        payload.additional_sample_urls = additional;
      }
      submit.disabled = true;
      try {
        const request = item
          ? supabaseClient.from(table).update(payload).eq("id", item.id).eq("team_key", teamKey).eq("created_by", userId)
          : supabaseClient.from(table).insert({ ...payload, team_key: teamKey, created_by: userId });
        const { data, error } = await request.select("id").maybeSingle();
        if (error) throw error;
        if (!data) {
          if (formHost.firstElementChild === form) formHost.close();
          message(notice, "This " + entryLabel + " is no longer available.");
          await loadEntries();
          return;
        }
        if (formHost.firstElementChild === form) formHost.close();
        message(notice, item ? "Changes saved." : "Saved.");
        await loadEntries();
      } catch (error) {
        message(formNotice, "Could not save the " + label + ". " + friendlyError(error));
      } finally {
        submit.disabled = false;
      }
    });
  }

  panel.querySelector("#add-comment-template").addEventListener("click", () => showForm());
  const resize = new ResizeObserver(() => {
    if (!panel.isConnected) {
      resize.disconnect();
      return;
    }
    const copy = list.querySelector(".bc-template-copy");
    if (copy?.clientHeight && copy.clientWidth + ":" + copy.clientHeight !== pageSize) refitCard();
  });
  resize.observe(list);
  search.addEventListener("input", renderList);
  categoryFilter.addEventListener("change", () => {
    saveCategoryPreference("filter", categoryFilter.value);
    renderList();
  });
  await loadEntries();
  document.fonts?.ready.then(() => { if (panel.isConnected) refitCard(); });
}
async function renderTeamRequests(content, isCurrent) {
  if (!canManageActiveTeam()) throw new Error("Only this team's admins can review requests.");
  const { data: requests, error } = await supabaseClient.from("team_join_requests")
    .select("user_id,requester_email,team_key,status,created_at").eq("team_key", activeTeamKey).eq("status", "pending").order("created_at", {ascending:true});
  if (!isCurrent()) return;
  if (error) throw error;
  content.innerHTML = '<section class="content-panel"><h2>Pending requests for ' + escapeHtml(teamDisplay(activeTeam())) + '</h2><p class="muted">Approving grants member access only. Existing owner/admin roles are not changed.</p><div id="team-request-list"></div><p class="notice" id="team-request-notice" role="status"></p></section>';
  const list = $("#team-request-list");
  if (!requests?.length) { list.innerHTML = '<p class="muted">No pending requests.</p>'; return; }
  for (const request of requests) {
    const item = document.createElement("div"); item.className = "request-row";
    item.innerHTML = '<div><strong>' + escapeHtml(request.requester_email || request.user_id) + '</strong><p class="muted">Requested ' + escapeHtml(new Date(request.created_at).toLocaleString()) + '</p></div><div class="form-actions"><button type="button" class="primary" data-decision="approved">Approve member</button><button type="button" class="small-button" data-decision="rejected">Reject</button></div>';
    item.querySelectorAll("[data-decision]").forEach((button) => button.addEventListener("click", async () => {
      button.disabled = true;
      const { error: updateError } = await supabaseClient.from("team_join_requests").update({status:button.dataset.decision,reviewed_at:new Date().toISOString(),reviewed_by:activeUser.id}).eq("user_id",request.user_id).eq("team_key",activeTeamKey).eq("status","pending");
      if (!isCurrent()) return;
      if (updateError) { message($("#team-request-notice"), friendlyError(updateError)); button.disabled = false; return; }
      await renderTeamRequests(content, isCurrent);
    }));
    list.appendChild(item);
  }
}

async function renderQuickLinksPage(content, isCurrent) {
  const links = await fetchRows("team_quick_links");
  if (!isCurrent()) return;
  recordsCache = links;
  const canManage = canManageActiveTeam();
  const categories = ["Internal Docs", "Tools", "Portals"];
  function categoryFor(row) {
    const text = ((row.title || "") + " " + (row.url || "") + " " + (row.description || "")).toLowerCase();
    if (/documentation|\bdocs?\b|guideline|handbook|playbook|policy|sop|knowledge base/.test(text)) return "Internal Docs";
    if (/portal|sign.?in|login|account|dashboard|workspace/.test(text)) return "Portals";
    return "Tools";
  }
  function safeUrl(value) {
    const raw = String(value || "").trim();
    if (!raw) return "#";
    return /^https?:\/\//i.test(raw) ? raw : "https://" + raw;
  }
  function domainFor(value) {
    try { return new URL(safeUrl(value)).hostname.replace(/^www\./i, ""); }
    catch (_) { return String(value || "").replace(/^https?:\/\//i, "").split("/")[0]; }
  }
  content.innerHTML =
    '<section class="bc-quicklinks" id="quick-links-dashboard">' +
      '<div class="bc-quicklinks-toolbar">' +
        '<label class="bc-quicklinks-search"><span aria-hidden="true">⌕</span><input id="quick-links-search" type="search" placeholder="Search docs, tools, and portals..." aria-label="Search quick links"></label>' +
        (canManage ? '<button type="button" class="bc-quicklinks-add" id="quick-links-add">+ Add link</button>' : '') +
      '</div>' +
      '<div class="bc-quicklinks-filters" role="group" aria-label="Filter resources">' +
        '<button type="button" class="is-active" data-link-category="all">All resources</button>' +
        categories.map((category) => '<button type="button" data-link-category="' + category + '">' + category + '</button>').join("") +
      '</div>' +
      '<div id="record-form-host"></div><p class="notice" id="record-notice" role="status"></p>' +
      '<div class="bc-quicklinks-groups" id="quick-links-groups"></div>' +
    '</section>';
  const dashboard = content.querySelector("#quick-links-dashboard");
  const search = dashboard.querySelector("#quick-links-search");
  const groupsHost = dashboard.querySelector("#quick-links-groups");
  const categoryButtons = dashboard.querySelectorAll("[data-link-category]");
  if (canManage) {
    dashboard.querySelector("#quick-links-add").addEventListener("click", () => showRecordForm("quick-links"));
  }
  let selectedCategory = "all";

  function renderCard(row, category) {
    const icon = category === "Internal Docs" ? "▤" : category === "Portals" ? "◫" : "⌘";
    const title = escapeHtml(row.title || "Untitled link");
    const href = escapeHtml(safeUrl(row.url));
    const domain = escapeHtml(domainFor(row.url));
    const description = escapeHtml(String(row.description || "").trim());
    const id = escapeHtml(row.id);
    const menu = canManage ? `
      <details class="bc-quicklink-menu" name="quick-link-actions">
        <summary aria-label="Actions for ${title}">⋯</summary>
        <div class="bc-quicklink-menu-panel">
          <button type="button" data-link-edit="${id}">Edit</button>
          <button type="button" data-link-delete="${id}">Delete</button>
        </div>
      </details>` : "";

    return `
      <article class="bc-quicklink-card${canManage ? " bc-quicklink-manageable" : ""}">
        <a class="bc-quicklink-open" href="${href}" target="_blank" rel="noopener noreferrer">
          <span class="bc-quicklink-icon" aria-hidden="true">${icon}</span>
          <div class="bc-quicklink-info">
            <h3>${title}</h3>
            <span class="bc-quicklink-domain">${domain}</span>
            ${description ? '<p class="bc-quicklink-description">' + description + '</p>' : ''}
          </div>
          <span class="bc-quicklink-stub" aria-hidden="true">↗</span>
        </a>
        ${menu}
      </article>`;
  }

  function draw() {
    const query = search.value.trim().toLowerCase();
    const filtered = links.filter((row) => {
      const matchesQuery = !query || [row.title, row.url, row.description, categoryFor(row)].join(" ").toLowerCase().includes(query);
      return matchesQuery && (selectedCategory === "all" || categoryFor(row) === selectedCategory);
    });
    const groups = selectedCategory === "all" ? categories : [selectedCategory];
    groupsHost.innerHTML = groups.map((category) => {
      const rows = filtered.filter((row) => categoryFor(row) === category);
      return '<section class="bc-quicklinks-group" data-category="' + category + '">' +
        '<div class="bc-quicklinks-group-head"><h2>' + category + '</h2><span>' + String(rows.length).padStart(2,"0") + '</span></div>' +
        (rows.length
          ? '<div class="bc-quicklinks-grid">' + rows.map((row) => renderCard(row, category)).join("") + '</div>'
          : '<p class="bc-quicklinks-empty">' + (query ? "No matching links in this category." : "No saved links in this category yet.") + '</p>') +
        '</section>';
    }).join("");
  }

  search.addEventListener("input", draw);
  categoryButtons.forEach((button) => button.addEventListener("click", () => {
    selectedCategory = button.dataset.linkCategory;
    categoryButtons.forEach((item) => item.classList.toggle("is-active", item === button));
    draw();
  }));

  if (canManage) {
    function closeOtherMenus(event) {
      for (const menu of groupsHost.querySelectorAll(".bc-quicklink-menu[open]")) {
        if (!menu.contains(event.target)) menu.open = false;
      }
    }
    function closeMenu(menu) {
      menu.open = false;
      menu.querySelector("summary").focus({ preventScroll: true });
    }

    dashboard.addEventListener("pointerdown", closeOtherMenus);
    dashboard.addEventListener("focusin", closeOtherMenus);
    groupsHost.addEventListener("keydown", (event) => {
      if (event.key !== "Escape") return;
      const menu = event.target.closest(".bc-quicklink-menu[open]");
      if (menu) {
        event.preventDefault();
        closeMenu(menu);
      }
    });
    groupsHost.addEventListener("click", async (event) => {
      const edit = event.target.closest("[data-link-edit]");
      const remove = event.target.closest("[data-link-delete]");
      const action = edit || remove;
      if (!action) return;
      closeMenu(action.closest(".bc-quicklink-menu"));

      if (edit) {
        const row = links.find((item) => String(item.id) === edit.dataset.linkEdit);
        if (!row) return;
        showRecordForm("quick-links", row);
        dashboard.querySelector('#record-form [name="title"]')?.focus();
      } else {
        await deleteRecord("quick-links", remove.dataset.linkDelete);
      }
    });
  }
  draw();
}

async function renderPage(page) {
  if (!activeTeamKey) return showTeamSelection();
  livingDesk.stop();
  paperCat.clearDesk();
  paperCat.clearEffects();
  const request = ++pageRequest;
  const team = activeTeamKey;
  const user = activeUser.id;
  const isCurrent = () => request === pageRequest && activeTeamKey === team && activeUser?.id === user;
  if (page === "review-case-library") page = "official-brand-website";
  if (!Object.hasOwn(pageInfo, page)) page = "desk";
  currentPage = page;
  workspace.dataset.workspacePage = page;
  const deskHome = $("#desk-home");
  if (page === "desk") deskHome.setAttribute("aria-current", "page");
  else deskHome.removeAttribute("aria-current");
  sessionStorage.setItem("teamBcSelectedTeam", activeTeamKey);
  sessionStorage.setItem("teamBcCurrentPage", page);
  const [title, subtitle] = pageInfo[page];
  $("#crumb").textContent = title; $("#crumb").dataset.page = page;
  $("#page-title").textContent = title; $("#page-subtitle").textContent = subtitle;
  document.querySelectorAll(".nav-item[data-page]").forEach((button) => button.classList.toggle("active", button.dataset.page === page));
  const requestNav = $("#team-requests-nav");
  if (requestNav) requestNav.classList.toggle("hidden", !canManageActiveTeam());
  const content = $("#page-content");
  content.innerHTML = '<section class="content-panel">' + paperCat.loading("Loading…") + '</section>';
  try {
    if (page === "desk") paperDesk.render(content);
    else if (page === "overview") await renderOverview(content, isCurrent);
    else if (page === "agents") await renderAgentsPage(content, isCurrent);
    else if (page === "coaching") await renderCoachingPage(content, isCurrent);
    else if (page === "ic-logs") await renderICLogsPage(content, isCurrent);
    else if (page === "quick-links") await renderQuickLinksPage(content, isCurrent);
    else if (page === "bc-ai") await renderBCAIPage(content);
    else if (Object.hasOwn(bcCommentPages, page)) await renderBCAIComments(content, bcCommentPages[page]);
    else if (page === "irr-bc-markdowns") renderMarkdownsPage(content);\n    else if (page === "irr-tips") renderIRRTipsPage(content);
    else if (page === "official-brand-website") renderOfficialBrandWebsite(content);
    else if (page === "team-requests") await renderTeamRequests(content, isCurrent);
    else await renderRecordsPage(page, content);
  } catch (error) {
    if (!isCurrent()) return;
    content.innerHTML = '<section class="content-panel"><p class="notice">' + escapeHtml(friendlyError(error)) + '</p><button class="small-button" id="retry-load">Try again</button></section>';
    $("#retry-load").addEventListener("click", () => renderPage(page));
  }
}
const workspaceTools = $("#workspace-tools");
const workspaceToolsToggle = workspaceTools.querySelector("summary");
const workspaceToolsPanel = workspaceTools.querySelector(".desk-tools-panel");
function closeWorkspaceTools(immediately = false) {
  if (!workspaceTools.open) return;
  if (immediately) {
    paperMotion.resetPanel(workspaceToolsPanel);
    workspaceTools.open = false;
  } else {
    paperMotion.exitPanel(workspaceToolsPanel, () => { workspaceTools.open = false; });
  }
}
function openWorkspacePage(page, folder) {
  closeWorkspaceTools();
  paperMotion.cancelFlight();
  const content = $("#page-content");
  const previousPage = currentPage;
  const request = pageRequest;
  const team = activeTeamKey;
  const user = activeUser?.id;
  const navigate = () => {
    renderPage(page);
    $("#page-title").focus({ preventScroll: true });
    window.scrollTo?.({ top: 0, behavior: "instant" });
  };
  if (folder) {
    paperMotion.openFolder(folder, content, () => {
      if (request === pageRequest && activeTeamKey === team && activeUser?.id === user && folder.isConnected) navigate();
    });
    return;
  }
  const returning = page === "desk" && previousPage !== "desk" && paperMotion.enabled();
  const source = returning ? paperMotion.toolBounds(content) : null;
  navigate();
  if (source) {
    const target = [...content.querySelectorAll("[data-desk-page]")].find(button => button.dataset.deskPage === previousPage);
    paperMotion.closeFolder(target, source);
  }
}
workspaceToolsToggle.addEventListener("click", event => {
  event.preventDefault();
  if (workspaceTools.open && workspaceToolsPanel.dataset.paperMotion !== "closing") closeWorkspaceTools();
  else {
    workspaceTools.open = true;
    paperMotion.enterPanel(workspaceToolsPanel);
  }
});
$("#desk-home").addEventListener("click", () => openWorkspacePage("desk"));
$("#nav").addEventListener("click", (event) => {
  const button = event.target.closest("button[data-page]");
  if (button) openWorkspacePage(button.dataset.page);
});
workspaceTools.addEventListener("click", (event) => {
  if (event.target.closest("#back-teams, #back-login")) closeWorkspaceTools(true);
  else if (event.target.closest("#change-password-toggle")) closeWorkspaceTools();
});
workspaceTools.addEventListener("keydown", (event) => {
  if (event.key !== "Escape" || !workspaceTools.open || document.querySelector("dialog[open]")) return;
  event.preventDefault();
  closeWorkspaceTools();
  workspaceToolsToggle.focus();
});
document.addEventListener("click", (event) => {
  if (workspaceTools.open && !workspaceTools.contains(event.target)) closeWorkspaceTools();
});
$("#team-switch").addEventListener("change", (event) => {
  if (activeTeams.some((team) => team.team_key === event.target.value)) enterTeam(event.target.value);
});
async function restoreSavedSession() {
  if (!supabaseClient) return;
  try {
    const { data, error } = await supabaseClient.auth.getSession();
    if (error) throw error;
    const user = data?.session?.user;
    if (!user || passwordRecoveryUserId) return;
    const { memberships, teams } = await getUserTeams(user);
    await openAuthenticatedWorkspace(user, memberships, teams);
  } catch (error) {
    message(loginNotice, "Couldn't restore your workspace right now. " + friendlyError(error));
  }
}
supabaseClient?.auth.onAuthStateChange((event, session) => {
  if (event !== "PASSWORD_RECOVERY" || !session?.user) return;
  passwordRecoveryUserId = session.user.id;
  showAuthScreen();
  message($("#password-reset-notice"), "");
  showPanel(passwordResetPanel);
});
restoreSavedSession();
