// Daily inspiration footer: 30 bilingual messages with lightweight inline SVG sketches.
// Keeps the existing footer markup, layout, signature, and contact-popup behavior unchanged.
const footerMessage = document.querySelector("#footerMessage");
const footerSketch = document.querySelector(".daily-footer-sketch");
const languageToggle = document.querySelector("#languageToggle");

const dailyMessages = [
  { te: "ఒక మొక్కను నాటి, ప్రేమతో పెంచు.", en: "Plant a tree and help it grow with care.", art: '<path d="M48 49V23M48 36C37 25 29 27 24 29c4 9 12 13 24 13M48 31c8-12 16-13 24-11-3 10-11 16-24 19M48 23c-6-7-5-13 0-18 6 6 6 12 0 18Z"/><path d="M31 51h34M36 46l-5 5m29-5 5 5"/>' },
  { te: "పరిశుభ్రమైన పరిసరాలు ఆరోగ్యానికి పునాది.", en: "A clean surrounding is the foundation of good health.", art: '<path d="M25 45h46M32 45l5-22h22l5 22M38 23l-4-8h28l-4 8M43 31h10M43 37h10"/><path d="M19 18l3 4m55-4-3 4M48 7v7"/>' },
  { te: "నీటి ప్రతి చుక్కను జాగ్రత్తగా వాడాలి.", en: "Use every drop of water wisely.", art: '<path d="M48 8C40 20 31 29 31 38a17 17 0 0 0 34 0C65 29 56 20 48 8Z"/><path d="M40 40c1 6 4 8 9 9M18 49h17m26 0h17M23 44l-5 5 5 5m50-10 5 5-5 5"/>' },
  { te: "చిన్న మంచి పని కూడా పెద్ద మార్పుకు దారి.", en: "One small good deed can make a big difference.", art: '<path d="M48 48V29M48 35 32 22M48 38l17-17"/><path d="M20 20c5-7 13-7 17 0-4 7-12 7-17 0ZM59 17c5-7 13-7 17 0-4 7-12 7-17 0Z"/><path d="M34 49h28"/>' },
  { te: "ప్రకృతిని కాపాడటం మనందరి బాధ్యత.", en: "Protecting nature is everyone’s responsibility.", art: '<path d="M18 46c8-12 17-18 30-18s22 6 30 18M25 46l-5 7m51-7 5 7M48 28V12"/><path d="M48 20c-9-9-18-5-18 2 7 5 14 4 18-2ZM48 17c8-10 18-7 18 0-7 6-14 5-18 0Z"/>' },
  { te: "ప్రతి రోజు ఒక కొత్త విషయం నేర్చుకో.", en: "Learn something new every day.", art: '<path d="M17 18c12-4 22-2 31 5v29c-9-7-19-9-31-5ZM79 18c-12-4-22-2-31 5v29c9-7 19-9 31-5Z"/><path d="M24 27h16m-16 7h16m16-7h16m-16 7h16"/>' },
  { te: "పుస్తకం మంచి స్నేహితుడు; చదువు మంచి మార్గదర్శి.", en: "A book is a good friend; learning is a wise guide.", art: '<path d="M17 18h25c4 0 6 3 6 7v27c-2-4-5-6-10-6H17ZM79 18H54c-4 0-6 3-6 7v27c2-4 5-6 10-6h21Z"/><path d="M25 27h14m-14 7h14m18-7h14m-14 7h14"/>' },
  { te: "ప్రశ్నించడం జ్ఞానానికి మొదటి అడుగు.", en: "Asking questions is the first step to knowledge.", art: '<path d="M29 42c-8-7-7-20 2-27 10-8 28-5 34 5 7 12-1 23-12 26v7H39v-7Z"/><path d="M41 23c1-6 13-7 15 0 1 5-7 7-7 12M49 42v1"/>' },
  { te: "తప్పుల నుంచి నేర్చుకుంటేనే ఎదుగుదల.", en: "Growth begins when we learn from mistakes.", art: '<path d="M48 50V13M48 25l-13-9m13 19 14-11"/><path d="M26 16l9 0-1 9m36-1 1-9-9 1"/><path d="M25 48h46"/>' },
  { te: "జ్ఞానాన్ని పంచితే అది మరింత పెరుగుతుంది.", en: "Knowledge grows when it is shared.", art: '<path d="M48 46V25M48 34 29 20m19 14 19-14"/><circle cx="25" cy="17" r="8"/><circle cx="71" cy="17" r="8"/><circle cx="48" cy="17" r="8"/><path d="M18 48h60"/>' },
  { te: "సమయాన్ని గౌరవిస్తే లక్ష్యానికి చేరువవుతాం.", en: "Respect time and move closer to your goal.", art: '<circle cx="48" cy="29" r="21"/><path d="M48 15v15l11 7M48 8v4M25 29h-4m50 0h-4M48 50v4"/>' },
  { te: "క్రమశిక్షణ విజయానికి బలమైన పునాది.", en: "Discipline is a strong foundation for success.", art: '<path d="M25 13h46v38H25zM34 23l5 5 9-10m-14 19 5 5 9-10m5-9h13m-13 19h13"/>' },
  { te: "చిన్న లక్ష్యాలు పెద్ద విజయాలకు దారి చూపుతాయి.", en: "Small goals lead us towards big achievements.", art: '<path d="M16 48h64M23 48V37h12v11M42 48V27h12v21M61 48V15h12v33"/><path d="m24 28 17-9 12 2 20-13m-8 0h8v8"/>' },
  { te: "ప్రయత్నం ఆపకపోతే పురోగతి ఆగదు.", en: "Keep trying, and progress will follow.", art: '<path d="M18 47h60M23 43l14-14 11 8 23-24"/><path d="M61 13h10v10"/><circle cx="23" cy="43" r="3"/>' },
  { te: "ఓర్పుతో చేసే పని మంచి ఫలితాన్నిస్తుంది.", en: "Patient effort brings meaningful results.", art: '<path d="M48 10v38M31 18h34M25 18l-9 19h18L25 18Zm46 0-9 19h18L71 18Z"/><path d="M34 49h28M40 54h16"/>' },
  { te: "స్నేహం అంటే ఒకరినొకరు గౌరవించుకోవడం.", en: "Friendship means respecting one another.", art: '<circle cx="34" cy="20" r="9"/><circle cx="62" cy="20" r="9"/><path d="M17 49c1-13 8-19 17-19s16 6 17 19M45 49c1-13 8-19 17-19s16 6 17 19"/><path d="m39 39 9 8 9-8"/>' },
  { te: "సహాయం చేసే చేయి సమాజానికి బలం.", en: "A helping hand makes a community stronger.", art: '<path d="M18 34h15l10 8h13l8-8h10M18 34v15h19l10 5 20-9 11-11-5-5-14 9"/><path d="m35 34 8-8h14l8 8M42 42l8 4 8-4"/>' },
  { te: "మంచి మాట మనసుకు ఆనందం ఇస్తుంది.", en: "Kind words bring happiness to hearts.", art: '<path d="M18 16h60v32H46L32 57v-9H18z"/><path d="M30 29h36M30 37h25"/><path d="m43 8 5-5 5 5"/>' },
  { te: "కలిసి పనిచేస్తే కష్టమైన పని కూడా సులభం.", en: "Working together makes hard tasks easier.", art: '<circle cx="25" cy="19" r="7"/><circle cx="48" cy="15" r="7"/><circle cx="71" cy="19" r="7"/><path d="M12 47c1-11 5-17 13-17s12 6 13 17m-2 0c1-14 5-21 12-21s11 7 12 21m-2 0c1-11 5-17 13-17s12 6 13 17"/>' },
  { te: "ఇతరుల విజయాన్ని అభినందించడం గొప్ప గుణం.", en: "Celebrating others’ success is a wonderful quality.", art: '<path d="M48 9v12m-18-6 7 10m29-10-7 10"/><path d="M31 27h34l-4 17H35zM39 44v8m18-8v8M32 53h32"/><path d="m39 34 6 5 12-12"/>' },
  { te: "ఆరోగ్యమే నిజమైన సంపద.", en: "Good health is a true treasure.", art: '<path d="M48 49S18 33 18 20c0-12 16-16 30-2 14-14 30-10 30 2 0 13-30 29-30 29Z"/><path d="M23 31h15l6-10 8 19 6-9h15"/>' },
  { te: "ఆటలు శరీరానికి ఉత్సాహం, మనసుకు ఆనందం.", en: "Play brings energy to the body and joy to the mind.", art: '<circle cx="48" cy="29" r="20"/><path d="m48 9 7 10-7 10-12-4 0-12m12 16 12 9-5 11M36 25 24 33l5 12 14 4m12-30 12-2 1 13-9 7"/>' },
  { te: "పరిశుభ్రమైన చేతులు ఆరోగ్యాన్ని కాపాడతాయి.", en: "Clean hands help protect our health.", art: '<path d="M28 49V28c0-4 6-4 6 0v8-18c0-5 7-5 7 0v17-22c0-5 7-5 7 0v22-17c0-5 7-5 7 0v20l5-7c4-5 10 0 7 5L54 52H36Z"/><path d="M18 15l4-4m52 4-4-4M48 5V1"/>' },
  { te: "చిరునవ్వు రోజును అందంగా మారుస్తుంది.", en: "A smile can brighten the whole day.", art: '<circle cx="48" cy="30" r="22"/><circle cx="40" cy="24" r="2"/><circle cx="56" cy="24" r="2"/><path d="M37 37c6 8 16 8 22 0M48 4v-3M18 12l-4-4m64 4 4-4"/>' },
  { te: "తగినంత విశ్రాంతి కూడా మంచి అలవాటే.", en: "Getting enough rest is a healthy habit.", art: '<path d="M22 42h52v10H22zM28 42V30h16c7 0 10 5 10 12M22 37h-5v15m57-10v10"/><path d="M59 15c-3 9 4 16 13 15-4 7-14 9-21 3-7-7-3-18 8-18Z"/>' },
  { te: "మన బడి మనందరి బాధ్యత.", en: "Our school is everyone’s responsibility.", art: '<path d="M14 49h68M20 49V25l28-14 28 14v24M30 49V31h36v18M43 49V36h10v13"/><path d="M16 25h64M48 11V5m-6 6h12"/>' },
  { te: "నిజాయితీ మనిషికి గొప్ప గౌరవం తెస్తుంది.", en: "Honesty earns lasting respect.", art: '<path d="M48 8 72 17v16c0 12-10 19-24 24-14-5-24-12-24-24V17Z"/><path d="m36 31 8 8 17-18"/>' },
  { te: "మన ఊరు శుభ్రంగా ఉంటే మన జీవితం అందంగా ఉంటుంది.", en: "A clean village makes life better for everyone.", art: '<path d="M13 49h70M20 49V31l14-11 14 11v18M48 49V27l15-12 15 12v22"/><path d="M28 37h12v12M57 32h12v8M61 15l2-8m-7 8-5-6m14 6 6-6"/>' },
  { te: "మంచి నాయకుడు ముందుగా మంచి మనిషి కావాలి.", en: "A good leader must first be a good person.", art: '<path d="M48 10 53 22l13 1-10 8 3 13-11-7-11 7 3-13-10-8 13-1Z"/><path d="M48 47v8M31 55h34"/><circle cx="48" cy="8" r="3"/>' },
  { te: "దేశాన్ని ప్రేమించు; పౌర బాధ్యతను పాటించు.", en: "Love your country and fulfil your civic duty.", art: '<path d="M18 16h60v12H18zM18 28h60v12H18zM18 40h60v12H18z"/><path d="M48 28a6 6 0 1 0 0 12 6 6 0 0 0 0-12Z"/><path d="M48 28v12m-6-6h12m-10-4 8 8m0-8-8 8"/>' }
];

function getIndiaDateParts() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(new Date());
  return Object.fromEntries(parts.filter(part => part.type !== "literal").map(part => [part.type, Number(part.value)]));
}

function getTodayMessageIndex() {
  const { year, month, day } = getIndiaDateParts();
  const todayUtc = Date.UTC(year, month - 1, day);
  // Day 1 was shown on 20 December 2026; 21 December is Day 2.
  // The message advances at 00:00 Asia/Kolkata and repeats every 30 days.
  const cycleStartUtc = Date.UTC(2026, 11, 20);
  const dayNumber = Math.floor((todayUtc - cycleStartUtc) / 86400000);
  return ((dayNumber % dailyMessages.length) + dailyMessages.length) % dailyMessages.length;
}

function updateDailyFooter() {
  if (!footerMessage) return;
  const item = dailyMessages[getTodayMessageIndex()];
  const language = localStorage.getItem("dmb-language") || "te";
  footerMessage.textContent = language === "te" ? item.te : item.en;
  if (footerSketch) {
    footerSketch.innerHTML = `<g fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${item.art}</g>`;
    footerSketch.setAttribute("aria-label", language === "te" ? "రోజువారీ ప్రేరణ చిత్రం" : "Daily inspiration illustration");
  }
}

function scheduleNextIndiaDayRefresh() {
  const { year, month, day } = getIndiaDateParts();
  const nextMidnightUtc = Date.UTC(year, month - 1, day + 1) - (5 * 60 + 30) * 60000;
  const delay = Math.max(1000, nextMidnightUtc - Date.now() + 1000);
  window.setTimeout(() => {
    updateDailyFooter();
    scheduleNextIndiaDayRefresh();
  }, delay);
}

updateDailyFooter();
languageToggle?.addEventListener("click", updateDailyFooter);
window.addEventListener("focus", updateDailyFooter);
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) updateDailyFooter();
});
window.addEventListener("storage", event => {
  if (event.key === "dmb-language") updateDailyFooter();
});
scheduleNextIndiaDayRefresh();
