/* Digital Mana Badi social ribbon — one responsive placement controller. */
(() => {
  const SOCIAL_LINKS = {
    website: "https://daggulurumppschoolno1.pages.dev/",
    whatsapp: "https://wa.me/919666766688",
    youtube: "https://youtube.com/@srinivasarajuvegesna-i1k?si=tZVzZlPjnANCrjFt",
    instagram: "",
    facebook: ""
  };
  const icons = {
    website: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="#34784E" stroke-width="2"/><path d="M3.5 12h17M12 3c2.3 2.4 3.4 5.4 3.4 9s-1.1 6.6-3.4 9c-2.3-2.4-3.4-5.4-3.4-9S9.7 5.4 12 3Z" fill="none" stroke="#34784E" stroke-width="1.5"/></svg>',
    whatsapp: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#25D366" d="M12 2.2a9.7 9.7 0 0 0-8.3 14.7L2.4 22l5.2-1.3A9.8 9.8 0 1 0 12 2.2Z"/><path fill="#fff" d="M17.5 14.5c-.3-.2-1.8-.9-2.1-1s-.5-.2-.7.2-.8 1-.9 1.2-.3.2-.6.1a7.7 7.7 0 0 1-2.3-1.4 8.5 8.5 0 0 1-1.6-2c-.2-.3 0-.5.1-.6l.5-.6c.1-.2.2-.3.3-.5s0-.4 0-.5l-.9-2.1c-.2-.5-.5-.4-.7-.4h-.6c-.2 0-.5.1-.8.4s-1 1-1 2.3 1 2.7 1.1 2.9a11 11 0 0 0 4.3 4c.6.3 1.1.5 1.5.6.6.2 1.2.2 1.7.1.5-.1 1.8-.7 2-1.4.3-.7.3-1.3.2-1.4s-.2-.2-.5-.3Z"/></svg>',
    youtube: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="5" width="20" height="14" rx="4" fill="#FF0033"/><path d="m10 8.5 6 3.5-6 3.5Z" fill="#fff"/></svg>',
    instagram: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5" fill="none" stroke="#E4405F" stroke-width="2.2"/><circle cx="12" cy="12" r="4.2" fill="none" stroke="#E4405F" stroke-width="2.1"/><circle cx="17.6" cy="6.6" r="1.3" fill="#E4405F"/></svg>',
    facebook: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="#0866FF"/><path fill="#fff" d="M13.5 20v-7h2.4l.4-2.8h-2.8V8.4c0-.8.3-1.4 1.4-1.4h1.5V4.5c-.3 0-1.2-.1-2.2-.1-2.2 0-3.7 1.3-3.7 3.8v2.1H8.1V13h2.4v7Z"/></svg>'
  };
  const labels = [["whatsapp","WhatsApp"],["youtube","YouTube"],["website","Website"],["instagram","Instagram"],["facebook","Facebook"]];

  function createRibbon(){
    const ribbon=document.createElement("aside");
    ribbon.className="social-ribbon";
    ribbon.id="socialMediaRibbon";
    ribbon.setAttribute("aria-label","Connect with us");
    ribbon.innerHTML='<button type="button" class="social-ribbon-toggle" aria-expanded="false" aria-label="Open social links"><span>‹</span></button><div class="social-ribbon-panel"><div class="social-ribbon-head">CONNECT</div><div class="social-ribbon-links"></div></div>';
    const links=ribbon.querySelector(".social-ribbon-links");
    labels.forEach(([key,label])=>{
      const href=SOCIAL_LINKS[key];
      const item=document.createElement(href?"a":"span");
      item.className="social-ribbon-link";
      if(href){item.href=href;item.target="_blank";item.rel="noopener noreferrer";}
      else{item.setAttribute("aria-disabled","true");item.title=label+" link will be added";}
      item.setAttribute("aria-label",label);
      item.innerHTML=icons[key]+'<span class="social-name"></span>';
      item.querySelector(".social-name").textContent=label;
      links.append(item);
    });
    const toggle=ribbon.querySelector(".social-ribbon-toggle");
    toggle.addEventListener("click",()=>{
      const expanded=ribbon.classList.toggle("is-expanded");
      toggle.setAttribute("aria-expanded",String(expanded));
      toggle.setAttribute("aria-label",expanded?"Close social links":"Open social links");
      toggle.querySelector("span").textContent=expanded?"›":"‹";
    });
    return ribbon;
  }

  function start(){
    const view=document.getElementById("view");
    if(!view)return;
    const ribbon=createRibbon();
    let lastPlacement="";
    const place=()=>{
      const welcome=view.querySelector(".welcome-panel");
      const roles=view.querySelector(".role-stack");
      const lock=view.querySelector(".dmb-app-lock");
      const login=view.querySelector(".role-login-layout");
      const isWelcome=Boolean(welcome&&roles);
      const isEntry=Boolean(lock||login);
      const isDesktop=window.matchMedia("(min-width:761px)").matches;

      if(isEntry&&isDesktop){
        lastPlacement="entry-side";
        ribbon.classList.remove("compact","is-expanded","social-auto-hidden");
        ribbon.classList.add("entry-side","social-auto-visible");
        if(ribbon.parentElement!==document.body)document.body.append(ribbon);
        return;
      }

      ribbon.classList.remove("entry-side");
      if(isWelcome||isEntry){
        const anchor=lock||login||(isWelcome?(view.querySelector("#dmbInstallApp")||roles):null);
        const nextPlacement=lock?"lock":login?"login":"welcome";
        if(lastPlacement!==nextPlacement)ribbon.classList.remove("compact","is-expanded");
        lastPlacement=nextPlacement;
        ribbon.classList.add("social-auto-visible");
        ribbon.classList.remove("social-auto-hidden");
        if(anchor&&(ribbon.parentElement!==view||anchor.nextElementSibling!==ribbon)){
          anchor.insertAdjacentElement("afterend",ribbon);
        }
      }else if(!isDesktop){
        /* On phones, place dashboard links in normal document flow above the footer. */
        lastPlacement="dashboard-mobile-row";
        ribbon.classList.remove("entry-side","compact","is-expanded","social-auto-hidden");
        ribbon.classList.add("mobile-dashboard-ribbon","social-auto-visible");
        if(ribbon.parentElement!==view)view.append(ribbon);
      }else{
        lastPlacement="dashboard-side";
        ribbon.classList.remove("mobile-dashboard-ribbon","social-auto-hidden");
        ribbon.classList.add("compact","is-expanded","social-auto-visible");
        if(ribbon.parentElement!==document.body)document.body.append(ribbon);
      }
    };
    place();
    new MutationObserver(place).observe(view,{childList:true,subtree:false});
    window.addEventListener("resize",place,{passive:true});
  }

  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",start,{once:true});
  else start();
})();
