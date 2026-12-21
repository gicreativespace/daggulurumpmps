const CACHE="digital-mana-badi-dashboard-v58";
const CORE=["./","./index.html","./css/app.css","./css/styles.css","./css/welcome-screen.css","./css/headmaster-login.css","./css/tribute-splash.css","./css/tribute-intro.css","./css/social-ribbon.css","./css/social-placement.css","./css/entry-screens-fit.css","./css/parent-portal.css","./css/letters-practice.css","./js/app.js","./js/modules/letters-practice.js","./js/modules/role-dashboards.js","./js/modules/student-import.js","./js/modules/parent-portal.js","./js/shared/tribute-splash.js","./js/shared/tribute-intro.js","./js/shared/social-ribbon.js","./js/shared/install-prompt.js","./js/firebase-client.js","./config/school-config.js","./css/app-lock-screen.css","./css/fixed-chrome.css","./css/shared-chrome.css","./js/shared/daily-footer.js","./assets/branding/tribute/b-v-raju.jpg","./assets/branding/tribute/c-v-p-murthy-raju.jpg","./assets/branding/tribute/d-n-raju.jpg","./assets/branding/digital-mana-badi-logo.png","./assets/app-icons/icon-192.png"];
self.addEventListener("install",event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(CORE)).then(()=>self.skipWaiting())));
self.addEventListener("activate",event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim())));
self.addEventListener("fetch",event=>{
  const url=new URL(event.request.url);
  if(event.request.method!=="GET"||url.origin!==self.location.origin)return;
  event.respondWith(fetch(event.request).then(response=>{
    if(response.ok&&url.pathname.startsWith(self.registration.scope.replace(self.location.origin,"")))caches.open(CACHE).then(cache=>cache.put(event.request,response.clone()));
    return response;
  }).catch(()=>caches.match(event.request).then(cached=>cached||caches.match("./index.html"))));
});