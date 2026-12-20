// Lightweight footer language sync. Keeps the footer separate from the main screen.
const footerMessage = document.querySelector("#footerMessage");
const languageToggle = document.querySelector("#languageToggle");

function updateDailyFooterLanguage() {
  if (!footerMessage) return;
  const language = localStorage.getItem("dmb-language") || "te";
  footerMessage.textContent = language === "te"
    ? "ఈరోజు ఒక మొక్క నాటి ప్రేమగా పెంచు."
    : "Plant a tree today and care for it.";
}

updateDailyFooterLanguage();
languageToggle?.addEventListener("click", updateDailyFooterLanguage);
