const people = [
  { image: "./assets/branding/tribute/b-v-raju.jpg", name: "శ్రీ బి.వి. రాజు", full: "డా. బి.వి. రాజు (భూపతిరాజు విస్సంరాజు)", short: "కలల సాకార శిల్పి" },
  { image: "./assets/branding/tribute/c-v-p-murthy-raju.jpg", name: "శ్రీ సి.వి.పి. మూర్తి రాజు", full: "శ్రీ సి.వి.పి. మూర్తి రాజు", short: "నిస్వార్థ త్యాగధనుడు" },
  { image: "./assets/branding/tribute/d-n-raju.jpg", name: "శ్రీ దంతులూరి నారాయణ రాజు", full: "శ్రీ దంతులూరి నారాయణ రాజు", short: "స్వాతంత్ర్య సమరయోధుడు, విద్యా దార్శనికుడు" }
];

const stories = [
  {
    number: "01",
    title: "కలల సాకార శిల్పి",
    name: "డా. బి.వి. రాజు (భూపతిరాజు విస్సంరాజు)",
    image: people[0].image,
    quote: "విద్య అనేది కేవలం ఉపాధి కోసం మాత్రమే కాదు, అది సమాజాన్ని నిర్మించే ఆయుధం",
    sections: [
      ["మూలాలు మరియు ఎదుగుదల", "1920లో పశ్చిమ గోదావరి జిల్లాలోని కుముదవల్లి అనే చిన్న గ్రామంలో ఒక సాధారణ రైతు కుటుంబంలో ఆయన జన్మించారు. చిన్నతనం నుండే చదువుపై అపారమైన ఆసక్తి ఉండేది. పట్టుదలతో బెనారస్ హిందూ విశ్వవిద్యాలయం నుండి కెమికల్ ఇంజనీరింగ్ పూర్తి చేసి, ఆ తర్వాత అమెరికాలోని ప్రతిష్టాత్మక హార్వర్డ్ విశ్వవిద్యాలయంలో ఉన్నత విద్యను అభ్యసించారు."],
      ["పారిశ్రామిక శిఖరం", "భారతదేశానికి తిరిగి వచ్చిన తర్వాత, సిమెంట్ కార్పొరేషన్ ఆఫ్ ఇండియా (CCI) ఛైర్మన్‌గా బాధ్యతలు చేపట్టి సంస్థను లాభాల బాట పట్టించారు. ఆ తర్వాత సొంతంగా 'రాశి సిమెంట్స్', 'శ్రీ విష్ణు సిమెంట్స్' స్థాపించి దేశ పారిశ్రామిక రంగంలో తనకంటూ ఒక ప్రత్యేక స్థానాన్ని సంపాదించుకున్నారు."],
      ["సొంత గడ్డపై విద్యా వెలుగులు", "డబ్బు, హోదా అన్నీ ఉన్నా, తన ప్రాంతంలోని యువత—ముఖ్యంగా ఆడపిల్లలు సాంకేతిక విద్యకు దూరంగా ఉండటం ఆయనను కదిలించింది. 72 ఏళ్ల వయసులో, అందరూ విశ్రాంతి తీసుకునే సమయంలో ఆయన ఒక కొత్త ప్రయాణాన్ని ప్రారంభించారు. 1992లో 'శ్రీ విష్ణు ఎడ్యుకేషనల్ సొసైటీ'ని స్థాపించి, భీమవరంలో మహిళా ఇంజనీరింగ్ కళాశాలను ఏర్పాటు చేశారు. పల్లెటూరి ఆడపిల్లలు నేడు ప్రపంచ స్థాయి కంపెనీలలో ఇంజనీర్లుగా రాణిస్తున్నారంటే దానికి కారణం ఆనాడు ఆయన వేసిన విత్తనమే."],
      ["మనకు నేర్పే పాఠం", "మనం ఎంత ఎత్తుకు ఎదిగినా మన మూలాలను మర్చిపోకూడదు. వయసు అనేది కేవలం ఒక సంఖ్య మాత్రమే; సమాజానికి ఏదైనా చేయాలనే తపన ఉంటే ఏ వయసులోనైనా అద్భుతాలు సృష్టించవచ్చు."]
    ]
  },
  {
    number: "02",
    title: "నిస్వార్థ త్యాగధనుడు",
    name: "శ్రీ సి.వి.పి. మూర్తి రాజు",
    image: people[1].image,
    quote: "నాకు ఉన్నదంతా సమాజానిదే, నేను కేవలం ధర్మకర్తను మాత్రమే",
    sections: [
      ["గాంధేయ మార్గం", "1919లో తణుకు సమీపంలోని సత్యవాడలో ఒక సంపన్న జమీందారీ కుటుంబంలో ఆయన జన్మించారు. రాజభోగాలు అనుభవించే అవకాశం ఉన్నప్పటికీ, మహాత్మా గాంధీ సిద్ధాంతాలు ఆయన జీవితాన్ని పూర్తిగా మార్చేశాయి. ఖద్దరు ధరించి, సామాన్యుడిలా జీవించడం ప్రారంభించారు."],
      ["వేల ఎకరాల మహాదానం", "ఆ రోజుల్లో గ్రామీణ ప్రాంతాల్లో పాఠశాలలు లేక పేద పిల్లలు చదువుకు దూరమవుతుండటం చూసి ఆయన చలించిపోయారు. తనకున్న సుమారు 1,800 ఎకరాల సారవంతమైన భూమిని, విలువైన ఆస్తులను 'చింతలపాటి బాపిరాజు ధర్మసంస్థ' పేరుతో ట్రస్ట్‌గా మార్చారు. ఆ ఆస్తులతో పశ్చిమ గోదావరి జిల్లా వ్యాప్తంగా 68 పాఠశాలలు, కళాశాలలను నిర్మించారు. అంతటితో ఆగకుండా, ఆ విద్యాసంస్థలన్నీ నిరంతరాయంగా నడవాలని వాటిని ప్రభుత్వానికి అప్పగించి, తన కుటుంబం కోసం ఏమీ ఉంచుకోలేదు."],
      ["నిరాడంబర రాజకీయ జీవితం", "ఆరుసార్లు ఎమ్మెల్యేగా, రాష్ట్ర మంత్రిగా పనిచేసినా ఆయన ఏనాడూ అధికార దర్పాన్ని ప్రదర్శించలేదు. పదవిలో ఉన్నా, లేకపోయినా ఒకే రకమైన సాదాసీదా జీవితాన్ని గడిపారు. 93 ఏళ్ల పరిపూర్ణ జీవితంలో చివరి శ్వాస వరకు విలువలకు కట్టుబడి జీవించారు."],
      ["మనకు నేర్పే పాఠం", "నిజమైన సంపద మనం కూడబెట్టుకున్న దాంట్లో ఉండదు, మనం పంచిన దాంట్లోనే ఉంటుంది. అధికారం, డబ్బు ఉన్నప్పుడు వినయంగా ఉండటమే నిజమైన గొప్పతనం."]
    ]
  },
  {
    number: "03",
    title: "స్వాతంత్ర్య సమరయోధుడు, విద్యా దార్శనికుడు",
    name: "శ్రీ దంతులూరి నారాయణ రాజు",
    image: people[2].image,
    quote: "బానిస సంకెళ్లు తెంచుకోవాలన్నా, స్వతంత్ర దేశాన్ని నిర్మించుకోవాలన్నా ఆయుధం చదువే",
    sections: [
      ["ఉద్యమ బాట", "1898లో భీమవరం సమీపంలోని కోపల్లె గ్రామంలో జన్మించిన నారాయణ రాజు, యవ్వనంలోనే దేశభక్తితో స్వాతంత్ర్య ఉద్యమంలోకి అడుగుపెట్టారు. సహాయ నిరాకరణ, శాసనోల్లంఘన, క్విట్ ఇండియా ఉద్యమాలలో చురుగ్గా పాల్గొని బ్రిటిష్ వారి లాఠీ దెబ్బలకు, జైలు శిక్షలకు వెరవకుండా పోరాడారు."],
      ["భీమవరం విద్యా ప్రదాత", "స్వాతంత్ర్యం రావడానికి రెండేళ్ల ముందే, 1945లో ఒక గొప్ప ఆలోచనకు శ్రీకారం చుట్టారు. గోదావరి ప్రాంత విద్యార్థులు ఉన్నత చదువుల కోసం మద్రాసు లేదా రాజమండ్రి వెళ్లాల్సిన కష్టాన్ని తప్పించడానికి, భీమవరంలో 'వెస్ట్ గోదావరి భీమవరం (W.G.B) కళాశాల'ను స్థాపించారు. ఆయన మరణానంతరం ఆయన సేవలకు గుర్తుగా ఆ కళాశాలకు 'డి.ఎన్.ఆర్. కళాశాల' (D.N.R. College) అని పేరు పెట్టారు. నేడు లక్షలాది మందికి విద్యాబుద్ధులు నేర్పిన మహావృక్షంగా ఆ కళాశాల నిలిచింది."],
      ["ప్రజా సేవలో అంకితభావం", "తాలూకా బోర్డు అధ్యక్షుడిగా, శాసనసభ్యుడిగా ఆయన చేసిన అభివృద్ధి పనులు చరిత్రలో నిలిచిపోయాయి. గ్రామీణ ప్రాంతాలకు రోడ్లు, తాగునీరు, ఉచిత వైద్యశాలలు ఏర్పాటు చేసి ప్రజల గుండెల్లో చిరస్థాయిగా నిలిచారు."],
      ["మనకు నేర్పే పాఠం", "పరిస్థితులు అనుకూలంగా లేవని సాకులు చెప్పకూడదు. కష్టకాలంలో కూడా భవిష్యత్ తరాల కోసం ఆలోచించి, బలమైన పునాదులు వేయడమే నిజమైన నాయకత్వ లక్షణం."]
    ]
  }
];

const conclusion = [
  ["బి.వి. రాజు గారి నుండి", "నిరంతర శ్రమ, ఆధునిక దృక్పథం నేర్చుకుందాం."],
  ["సి.వి.పి. మూర్తి రాజు గారి నుండి", "నిస్వార్థ త్యాగం, నిరాడంబరత అలవర్చుకుందాం."],
  ["దంతులూరి నారాయణ రాజు గారి నుండి", "ధైర్యం, దూరదృష్టితో కూడిన నాయకత్వాన్ని స్ఫూర్తిగా తీసుకుందాం."]
];

function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}

export function showTributeIntroduction(onContinue) {
  const overlay = document.createElement("section");
  overlay.className = "tribute-intro";
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-modal", "true");
  overlay.setAttribute("aria-label", "పశ్చిమ గోదావరి విద్యాదాతలకు నివాళి");

  const renderIntro = () => {
    overlay.innerHTML = `
      <div class="tribute-intro__shell">
        <div class="tribute-intro__topline"><span>WEST GODAVARI · LEGACY OF EDUCATION</span><span>మన గర్వం · మన స్ఫూర్తి</span></div>
        <header class="tribute-intro__heading">
          <span class="tribute-intro__kicker">A TRIBUTE TO THE VISIONARIES</span>
          <h1>స్వాగతం</h1>
          <p>పశ్చిమ గోదావరి జిల్లాకు చెందిన ప్రముఖ విద్యాదాతలు, సంఘసేవకులు</p>
          <strong>మన జిల్లాలో విద్యాభివృద్ధికి మార్గదర్శకులు అయిన</strong>
        </header>
        <div class="tribute-intro__people">
          ${people.map((person, index) => `
            <article class="tribute-intro__person">
              <div class="tribute-intro__portrait"><img src="${person.image}" alt="${escapeHtml(person.name)}" loading="eager"></div>
              <span class="tribute-intro__person-index">0${index + 1}</span>
              <h2>${escapeHtml(person.name)}</h2>
              <p>${escapeHtml(person.short)}</p>
            </article>
          `).join("")}
        </div>
        <p class="tribute-intro__message">వారి జీవిత ప్రయాణం నేటి తరానికి ఒక దిక్సూచి.</p>
        <div class="tribute-intro__actions">
          <button type="button" class="tribute-intro__read" data-read-stories><span>వారి జీవిత కథలు చదవండి</span><b aria-hidden="true">↗</b></button>
          <button type="button" class="tribute-intro__continue" data-continue>ముందుకు సాగండి <span aria-hidden="true">→</span></button>
        </div>
        <footer class="tribute-intro__footer"><span>డిజిటల్ మన బడి</span><span>Learn · Inspire · Motivate</span></footer>
      </div>`;
    overlay.querySelector("[data-read-stories]").addEventListener("click", renderStories);
    overlay.querySelector("[data-continue]").addEventListener("click", () => {
      overlay.remove();
      if (typeof onContinue === "function") onContinue();
    });
  };

  const renderStories = () => {
    overlay.innerHTML = `
      <div class="tribute-stories">
        <header class="tribute-stories__toolbar">
          <button type="button" class="tribute-stories__back" data-back>← తిరిగి వెళ్ళండి</button>
          <span>మన జిల్లాకు చెందిన మహనీయులు</span>
        </header>
        <div class="tribute-stories__hero">
          <span class="tribute-intro__kicker">THE STORIES THAT INSPIRE US</span>
          <h1>మహనీయుల జీవిత ప్రయాణం</h1>
          <p>త్యాగం · విద్యాదానం · సమాజ సేవ</p>
        </div>
        <div class="tribute-stories__opening">
          పశ్చిమ గోదావరి జిల్లా అంటే కేవలం పచ్చని వరి పొలాలు, గోదావరి పరవళ్లు మాత్రమే కాదు; అది త్యాగాలకు, విద్యాదానానికి పుట్టినిల్లు. ఒకరు ప్రపంచ స్థాయి పారిశ్రామికవేత్తగా ఎదిగి తమ సొంత గడ్డపై సాంకేతిక విద్యా విప్లవాన్ని సృష్టించారు. మరొకరు గాంధీజీ పిలుపుతో తనకున్న వేల ఎకరాల ఆస్తిని పేదల చదువు కోసం రాసిచ్చేశారు. ఇంకొకరు స్వాతంత్ర్య పోరాటంలో జైలుకు వెళ్తూనే, రాబోయే తరాలకు ఉన్నత విద్యను అందించడానికి పునాదులు వేశారు.
          <strong>ఆ ముగ్గురు మహనీయుల జీవిత ప్రయాణం నేటి తరానికి ఒక దిక్సూచి.</strong>
        </div>
        ${stories.map(story => `
          <article class="tribute-story" id="tribute-story-${story.number}">
            <div class="tribute-story__heading">
              <div class="tribute-story__portrait"><img src="${story.image}" alt="${escapeHtml(story.name)}" loading="lazy"></div>
              <div><span class="tribute-story__number">${story.number} / 03</span><h2>${escapeHtml(story.title)}</h2><h3>${escapeHtml(story.name)}</h3></div>
            </div>
            <blockquote>“${escapeHtml(story.quote)}”</blockquote>
            ${story.sections.map((section, index) => `
              <section class="tribute-story__section ${index === story.sections.length - 1 ? "is-lesson" : ""}">
                <h4>${escapeHtml(section[0])}</h4><p>${escapeHtml(section[1])}</p>
              </section>`).join("")}
          </article>`).join("")}
        <section class="tribute-stories__conclusion">
          <span class="tribute-intro__kicker">A LESSON FOR OUR LIVES</span>
          <h2>మన జీవితానికి మార్గదర్శనం</h2>
          <p>ఈ ముగ్గురు మహనీయుల జీవితాలను గమనిస్తే ఒకే ఒక సత్యం కనిపిస్తుంది—<strong>“సమాజం మనకు ఏమిచ్చిందని కాకుండా, మనం సమాజానికి ఏమిచ్చామన్నదే మన జీవిత సార్థకత.”</strong></p>
          <div class="tribute-stories__lessons">
            ${conclusion.map(item => `<p><strong>${escapeHtml(item[0])}</strong><span>${escapeHtml(item[1])}</span></p>`).join("")}
          </div>
        </section>
        <footer class="tribute-stories__end">
          <p>మన గడ్డకు గర్వకారణమైన మహనీయుల సేవలను స్మరించుకుంటూ…</p>
          <button type="button" class="tribute-intro__continue" data-continue>Welcome Screen‌కు వెళ్దాం <span aria-hidden="true">→</span></button>
        </footer>
      </div>`;
    overlay.querySelector("[data-back]").addEventListener("click", renderIntro);
    overlay.querySelector("[data-continue]").addEventListener("click", () => {
      overlay.remove();
      if (typeof onContinue === "function") onContinue();
    });
  };

  renderIntro();
  document.body.append(overlay);
  document.body.classList.add("tribute-intro-active");
  overlay.addEventListener("click", event => {
    if (event.target === overlay) event.stopPropagation();
  });
}
