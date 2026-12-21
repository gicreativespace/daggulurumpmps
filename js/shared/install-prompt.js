/* Welcome-screen PWA install control. Does not alter shared app chrome. */
(() => {
  let deferredPrompt = null;
  const INSTALLED_KEY = "dmb-pwa-installed";
  const wasInstalled = () => {
    try { return localStorage.getItem(INSTALLED_KEY) === "1"; }
    catch { return false; }
  };
  const isInstalled = () =>
    wasInstalled() ||
    window.matchMedia("(display-mode: standalone)").matches ||
    navigator.standalone === true ||
    document.documentElement.classList.contains("is-installed-app");

  function syncButton() {
    const button = document.getElementById("dmbInstallApp");
    if (!button) return;
    button.hidden = isInstalled();
    button.setAttribute("aria-label", "Install Digital Mana Badi app");
    button.title = deferredPrompt ? "Install Digital Mana Badi" : "Show installation instructions";
  }

  window.addEventListener("beforeinstallprompt", event => {
    event.preventDefault();
    deferredPrompt = event;
    syncButton();
  });

  window.addEventListener("appinstalled", () => {
    deferredPrompt = null;
    try { localStorage.setItem(INSTALLED_KEY, "1"); } catch {}
    syncButton();
  });

  document.addEventListener("click", async event => {
    const button = event.target.closest("#dmbInstallApp");
    if (!button) return;
    if (isInstalled()) { syncButton(); return; }
    if (!deferredPrompt) {
      const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
      alert(isIOS
        ? "To install: open the Share menu in Safari, then choose “Add to Home Screen”."
        : "Install option is not available in this browser yet. Open this site in Chrome or another browser that supports app installation, then use its Install app / Add to Home Screen option.");
      return;
    }
    const promptEvent = deferredPrompt;
    deferredPrompt = null;
    button.disabled = true;
    try {
      await promptEvent.prompt();
      await promptEvent.userChoice;
    } catch (error) {
      console.warn("PWA install prompt was not completed:", error);
    } finally {
      button.disabled = false;
      syncButton();
    }
  });

  const observer = new MutationObserver(syncButton);
  observer.observe(document.getElementById("view") || document.documentElement, { childList: true, subtree: true });
  window.matchMedia("(display-mode: standalone)").addEventListener?.("change", syncButton);
  syncButton();
})();
