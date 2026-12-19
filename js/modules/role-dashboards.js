const copy = {
  headmaster: {
    title: ["ప్రధానోపాధ్యాయుల డాష్‌బోర్డ్", "Head Master Dashboard"],
    subtitle: ["పాఠశాల పనితీరును ఒకేచోట పర్యవేక్షించండి", "A clear view of school operations"],
    nav: [["overview","అవలోకనం","Overview"],["attendance","హాజరు","Attendance"],["diary","ఈ-డైరీ","E-Diary"],["notices","నోటీసులు","Notices"],["classes","తరగతులు","Classes"],["teachers","ఉపాధ్యాయులు","Teachers"],["reports","నివేదికలు","Reports"]]
  },
  teacher: {
    title: ["ఉపాధ్యాయుల డాష్‌బోర్డ్", "Teacher Dashboard"],
    subtitle: ["మీ తరగతి కార్యకలాపాలు", "Your classroom workspace"],
    nav: [["overview","అవలోకనం","Overview"],["attendance","హాజరు నమోదు","Take Attendance"],["diary","క్లాస్ డైరీ","Class Diary"],["notices","నోటీసులు","Notices"],["classes","నా తరగతులు","My Classes"]]
  },
  parent: {
    title: ["తల్లిదండ్రుల డాష్‌బోర్డ్", "Parent Dashboard"],
    subtitle: ["మీ పిల్లల పాఠశాల సమాచారం", "Your child's school information"],
    nav: [["overview","అవలోకనం","Overview"],["profile","పిల్లల వివరాలు","Child Profile"],["attendance","హాజరు","Attendance"],["diary","క్లాస్ డైరీ","Class Diary"],["notices","నోటీసులు","Notices"]]
  }
};
const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const empty = (te,en) => '<div class="dmb-empty"><span class="dmb-empty-mark">—</span><strong>'+te+'</strong><p>'+en+'</p></div>';
export function mountRoleDashboard({view,role,language,onHome,onLearning}) {
  const cfg=copy[role]; if(!cfg){onHome();return;}
  const t=(te,en)=>language==="te"?te:en;
  let page="overview", notices=[];
  const title=(te,en)=>t(te,en);
  const demo='<div class="dmb-demo-note"><b>'+t("డెమో ప్రివ్యూ","DEMO PREVIEW")+'</b><span>'+t("లాగిన్ తాత్కాలికంగా నిలిపివేయబడింది. ఈ స్క్రీన్‌లో నిజమైన పాఠశాల డేటా చదవడం లేదా సేవ్ చేయడం జరగదు.","Authentication is temporarily bypassed. No live school data is read or saved from this preview.")+'</span></div>';
  const btn=(label,action,kind="secondary")=>'<button type="button" class="'+kind+' dmb-action" data-action="'+action+'">'+label+'</button>';
  const section=(heading,sub,body,action="")=>'<section class="dmb-section"><div class="dmb-section-head"><div><h2>'+heading+'</h2><p>'+sub+'</p></div>'+action+'</div>'+body+'</section>';
  function shell(content){
    view.innerHTML='<div class="dmb-dashboard"><header class="dmb-dash-head"><div><div class="dmb-eyebrow">DIGITAL MANA BADI · '+(role==="headmaster"?"SCHOOL ADMINISTRATION":role==="teacher"?"TEACHER WORKSPACE":"PARENT CONNECT")+'</div><h1>'+title(...cfg.title)+'</h1><p>'+title(...cfg.subtitle)+'</p></div><button type="button" class="secondary" id="dashHome">'+t("హోమ్","Home")+'</button></header>'+demo+'<nav class="dmb-nav" aria-label="Dashboard sections">'+cfg.nav.map(([id,te,en])=>'<button type="button" data-page="'+id+'" class="'+(page===id?"active":"")+'">'+t(te,en)+'</button>').join("")+'</nav><main class="dmb-page">'+content+'</main>'+(role!=="parent"?'<section class="dmb-learning"><div><strong>'+t("అభ్యాసం & ప్రేరణ","Learning & Inspiration")+'</strong><p>'+t("అక్షరాల రాత అభ్యాసం","Letter-writing practice")+'</p></div>'+btn(t("ప్రారంభించండి","Open"),"learning","primary")+'</section>':'')+'</div>';
    view.querySelector("#dashHome").onclick=onHome;
    view.querySelectorAll("[data-page]").forEach(b=>b.onclick=()=>{page=b.dataset.page;render();});
    view.querySelectorAll("[data-action]").forEach(b=>b.onclick=()=>action(b.dataset.action));
  }
  function overview(){
    if(role==="headmaster") return '<div class="dmb-primary-grid">'+
      '<article class="dmb-metric-card"><div class="dmb-card-kicker">TODAY · ATTENDANCE</div><h2>'+t("రోజువారీ హాజరు","Daily Attendance")+'</h2><div class="dmb-no-value">—</div><p>'+t("ఇంకా హాజరు నమోదు కాలేదు","No attendance has been submitted")+'</p>'+btn(t("హాజరు వివరాలు","View attendance"),"attendance")+'</article>'+
      '<article class="dmb-metric-card"><div class="dmb-card-kicker">TODAY · E-DIARY</div><h2>'+t("ఈ-డైరీ సమర్పణ","E-Diary submissions")+'</h2><div class="dmb-no-value">—</div><p>'+t("తరగతుల డైరీ వివరాలు అందుబాటులో లేవు","Class diary data is not available")+'</p>'+btn(t("డైరీ చూడండి","View diary"),"diary")+'</article></div>'+
      section(t("తరగతుల వారీ పర్యవేక్షణ","Class-wise Monitoring"),t("1–5 తరగతుల హాజరు మరియు డైరీ స్థితి","Attendance and diary status for Classes 1–5"),'<div class="dmb-class-grid">'+[1,2,3,4,5].map(n=>'<article class="dmb-class-card"><strong>'+t("తరగతి","Class")+' '+n+'</strong><span>'+t("డేటా ఇంకా లేదు","No data yet")+'</span><small>'+t("హాజరు · ఈ-డైరీ","Attendance · E-Diary")+'</small></article>').join("")+'</div>')+
      section(t("నోటీస్ బోర్డు","Notice Board"),t("పాఠశాల ప్రకటనలు మరియు ముఖ్య సమాచారం","School announcements and updates"),noticeList(),btn(t("＋ నోటీసు సృష్టించండి","＋ Create Notice"),"create-notice","primary"))+
      '<div class="dmb-secondary-grid">'+section(t("ఉపాధ్యాయుల అవలోకనం","Teachers Overview"),t("ఉపాధ్యాయులు మరియు వారి కేటాయింపులు","Teachers and their assignments"),empty(t("ఉపాధ్యాయుల డేటా లేదు","No teacher data"),t("లాగిన్ ప్రారంభించిన తర్వాత వివరాలు కనిపిస్తాయి.","Teacher records appear after authentication is enabled.")))+section(t("పెండింగ్ కార్యకలాపాలు","Pending Activities"),t("పూర్తి కావాల్సిన రోజువారీ పనులు","Daily items awaiting completion"),empty(t("పెండింగ్ వివరాలు లేవు","No pending data"),t("ఇంకా నిజమైన రికార్డులు లేవు.","There are no live records yet.")))+'</div>'+
      section(t("నెలవారీ నివేదికలు","Monthly Reports"),t("హాజరు ధోరణి మరియు డైరీ చరిత్ర","Attendance trends and diary history"),empty(t("నివేదికలు సిద్ధంగా లేవు","Reports are not available"),t("నిజమైన డేటా కనెక్షన్ తర్వాత నివేదికలు రూపొందుతాయి.","Reports will be generated after live data integration.")))+
      section(t("ఇటీవలి కార్యకలాపాలు","Recent Activity"),t("హాజరు, డైరీ మరియు నోటీసుల తాజా మార్పులు","Latest attendance, diary and notice updates"),empty(t("కార్యకలాపాలు లేవు","No recent activity"),t("ఇంకా ఏ రికార్డూ నమోదు కాలేదు.","No records have been recorded yet.")));
    if(role==="teacher") return section(t("నా తరగతులు","My Classes"),t("మీకు కేటాయించిన తరగతులు మరియు సబ్జెక్టులు","Classes and subjects assigned to you"),empty(t("కేటాయించిన తరగతుల సమాచారం లేదు","No assigned classes available"),t("లాగిన్ మరియు టీచర్ కేటాయింపులు ప్రారంభమైన తర్వాత మీ తరగతులు కనిపిస్తాయి.","Your classes will appear after teacher sign-in and assignment data are enabled.")))+
      '<div class="dmb-primary-grid">'+section(t("రోజువారీ హాజరు","Daily Attendance"),t("మీకు కేటాయించిన తరగతుల విద్యార్థుల హాజరు నమోదు చేయండి","Record attendance for your assigned classes"),empty(t("తరగతి ఎంపిక అందుబాటులో లేదు","No class available"),t("డెమో మోడ్‌లో కేటాయింపులు లోడ్ చేయబడవు.","Assignments are not loaded in demo mode.")),btn(t("హాజరు తెరవండి","Open Attendance"),"attendance"))+
      section(t("క్లాస్ డైరీ","Class Diary"),t("పాఠ్యాంశాలు, హోంవర్క్ మరియు ముఖ్య గమనికలు","Topics, homework and important notes"),empty(t("డైరీ నమోదు సిద్ధంగా ఉంది","Diary workspace ready"),t("నిజమైన తరగతి కేటాయింపు వచ్చిన తర్వాత నమోదు చేయవచ్చు.","You can submit once a real class assignment is available.")),btn(t("డైరీ తెరవండి","Open Diary"),"diary"))+'</div>'+section(t("తాజా నోటీసులు","Latest Notices"),t("పాఠశాల నుంచి వచ్చిన ప్రకటనలు","Announcements from the school"),empty(t("నోటీసులు లేవు","No notices"),t("ప్రచురించిన నోటీసులు ఇక్కడ కనిపిస్తాయి.","Published notices will appear here.")));
    return '<div class="dmb-parent-switch"><div><b>'+t("పిల్లల ప్రొఫైల్","Child profile")+'</b><p>'+t("లింక్ చేసిన విద్యార్థిని ఎంచుకోండి","Select a linked child")+'</p></div><span>—</span></div>'+section(t("పిల్లల వివరాలు","Child Profile"),t("విద్యార్థి, తరగతి మరియు పాఠశాల వివరాలు","Student, class and school information"),empty(t("ఇంకా పిల్లల ఖాతా లింక్ కాలేదు","No child account is linked yet"),t("పాఠశాల ధృవీకరణతో Parent–Child linking ప్రారంభించిన తర్వాత వివరాలు కనిపిస్తాయి.","Details will appear after verified Parent–Child linking is enabled.")))+
      '<div class="dmb-primary-grid">'+section(t("హాజరు","Attendance"),t("రోజువారీ హాజరు వివరాలు","Daily attendance details"),empty(t("హాజరు సమాచారం లేదు","No attendance available"),t("లింక్ చేసిన పిల్లల హాజరు ఇక్కడ కనిపిస్తుంది.","Linked child's attendance will appear here.")))+section(t("క్లాస్ డైరీ","Class Diary"),t("రోజువారీ పాఠాలు మరియు హోంవర్క్","Daily lessons and homework"),empty(t("డైరీ సమాచారం లేదు","No diary available"),t("టీచర్ సమర్పించిన వివరాలు ఇక్కడ కనిపిస్తాయి.","Teacher-submitted details will appear here.")))+'</div>'+section(t("పాఠశాల నోటీసులు","School Notices"),t("తల్లిదండ్రుల కోసం ప్రచురించిన ప్రకటనలు","Announcements published for parents"),empty(t("నోటీసులు లేవు","No notices"),t("మీ పిల్లల తరగతికి సంబంధించిన నోటీసులు ఇక్కడ కనిపిస్తాయి.","Notices for your child's class will appear here.")));
  }
  function noticeList(){return notices.length?'<div class="dmb-notice-list">'+notices.map(n=>'<article><b>'+esc(n.title)+'</b><p>'+esc(n.body)+'</p><small>'+esc(n.status)+' · Preview only</small></article>').join("")+'</div>':empty(t("ప్రస్తుతం నోటీసులు లేవు","No notices yet"),t("కొత్త ప్రకటనలు ఇక్కడ కనిపిస్తాయి.","New announcements will appear here."));}
  function pageContent(){
    if(page==="overview")return overview();
    if(page==="notices")return section(t("నోటీస్ బోర్డు","Notice Board"),t("ప్రచురిత ప్రకటనలు మరియు డ్రాఫ్ట్‌లు","Published notices and drafts"),noticeList(),role==="headmaster"?btn(t("＋ నోటీసు సృష్టించండి","＋ Create Notice"),"create-notice","primary"):"");
    if(page==="attendance")return section(t(role==="headmaster"?"హాజరు పర్యవేక్షణ":"హాజరు నమోదు",role==="headmaster"?"Attendance Monitoring":"Attendance Entry"),t("తరగతి మరియు తేదీ వారీగా హాజరు వివరాలు","Attendance by class and date"),empty(t("నిజమైన హాజరు రికార్డులు లేవు","No live attendance records"),t("డేటా కనెక్షన్ మరియు అనుమతులు ప్రారంభించిన తర్వాత వివరాలు కనిపిస్తాయి.","Records will appear after secure data integration and permissions are enabled.")),role==="teacher"?btn(t("హాజరు నమోదు ప్రారంభించండి","Start attendance"),"attendance-form","primary"):"");
    if(page==="diary")return section(t("ఈ-డైరీ పర్యవేక్షణ","E-Diary Monitoring"),t("తరగతి, తేదీ మరియు ఉపాధ్యాయుల వారీగా","By class, date and teacher"),empty(t("డైరీ రికార్డులు లేవు","No diary records"),t("సమర్పించిన డైరీలు ఇక్కడ కనిపిస్తాయి.","Submitted diaries will appear here.")),role==="teacher"?btn(t("డైరీ నమోదు చేయండి","Create diary"),"diary-form","primary"):"");
    if(page==="classes")return section(t(role==="teacher"?"నా తరగతులు":"తరగతుల జాబితా",role==="teacher"?"My Classes":"Class List"),t("తరగతులు మరియు విద్యార్థుల వివరాలు","Classes and student details"),empty(t("తరగతి డేటా లేదు","No class data"),t("తరగతి వివరాలు సురక్షిత డేటా కనెక్షన్ తర్వాత కనిపిస్తాయి.","Class records will appear after secure data integration.")));
    if(page==="teachers")return section(t("ఉపాధ్యాయుల జాబితా","Teachers List"),t("పాఠశాల ఉపాధ్యాయులు మరియు కేటాయింపులు","School teachers and assignments"),empty(t("ఉపాధ్యాయుల డేటా లేదు","No teacher data"),t("ఇంకా నిజమైన రికార్డులు లేవు.","No live records yet.")));
    if(page==="reports")return section(t("నెలవారీ నివేదికలు","Monthly Reports"),t("Attendance and E-Diary summaries","Attendance and E-Diary summaries"),empty(t("నివేదికలు అందుబాటులో లేవు","Reports unavailable"),t("నిజమైన డేటా వచ్చిన తర్వాత రూపొందుతాయి.","Reports will be generated from live records.")));
    if(page==="profile")return section(t("పిల్లల వివరాలు","Child Profile"),t("లింక్ చేసిన విద్యార్థి వివరాలు","Linked student details"),empty(t("పిల్లల ఖాతా లింక్ కాలేదు","No linked child"),t("ధృవీకరించిన linking అవసరం.","Verified linking is required.")));
    return overview();
  }
  function render(){shell(pageContent());}
  function action(name){
    if(name==="learning"){onLearning();return;}
    if(name==="attendance"||name==="diary"||name==="notices"){page=name;render();return;}
    if(name==="create-notice"){noticeComposer();return;}
    if(name==="attendance-form"||name==="diary-form"){
      shell(section(name==="attendance-form"?t("హాజరు నమోదు","Take Attendance"):t("క్లాస్ డైరీ నమోదు","Create Class Diary"),t("ఈ ఫారం డెమో ప్రివ్యూ మాత్రమే; డేటా సేవ్ కాదు.","This form is a preview only; data is not saved."),'<form class="dmb-form" id="previewForm">'+(name==="attendance-form"?'<label>'+t("తరగతి","Class")+'<select required><option value="">'+t("తరగతి కేటాయింపు అవసరం","Class assignment required")+'</option></select></label><p>'+t("నిజమైన టీచర్ లాగిన్ మరియు తరగతి కేటాయింపులు ప్రారంభించిన తర్వాత విద్యార్థుల జాబితை காட்டும்.","The student roster will load after teacher authentication and class assignment are enabled.")+'</p>':'<label>'+t("తరగతి","Class")+'<select required><option value="">'+t("తరగతి కేటాయింపు అవసరం","Class assignment required")+'</option></select></label><label>'+t("పాఠ్యాంశాలు / Topics","Subjects / Topics")+'<textarea required></textarea></label><label>'+t("హోంవర్క్","Homework")+'<textarea></textarea></label><label>'+t("ముఖ్య గమనికలు","Important Notes")+'<textarea></textarea></label>')+'<p class="dmb-inline-note">'+t("ఇది ఇంకా లైవ్ సేవ్‌కు అనుసంధానించబడలేదు.","This is not connected to live saving yet.")+'</p><button class="primary" type="submit">'+t("సమీక్షించండి","Review")+'</button></form>'));
      view.querySelector("#previewForm").onsubmit=e=>{e.preventDefault();const note=view.querySelector(".dmb-inline-note");note.textContent=t("డెమో ఫారం ధృవీకరించబడింది. Firebase అనుసంధానం తర్వాతే సేవ్ అవుతుంది.","Preview form validated. It will save only after Firebase integration.");};return;
    }
  }
  function noticeComposer(){
    shell(section(t("కొత్త నోటీసు","Create Notice"),t("ప్రకటన వివరాలు నమోదు చేయండి","Enter announcement details"),'<form class="dmb-form" id="noticeForm"><label>'+t("శీర్షిక","Title")+'<input name="title" maxlength="120" required></label><label>'+t("వివరాలు","Message")+'<textarea name="body" required></textarea></label><label>'+t("ఎవరికి","Audience")+'<select name="audience"><option>Teachers</option><option>Parents</option><option>Both</option></select></label><label>'+t("ప్రచురణ తేదీ","Publish date")+'<input name="publishAt" type="datetime-local" required></label><label>'+t("గడువు తేదీ (ఐచ్ఛికం)","Expiry date (optional)")+'<input name="expiresAt" type="date"></label><label>'+t("తరగతులు","Classes")+'<input name="classes" placeholder="Class 1, Class 2…"></label><p class="dmb-inline-note">'+t("డెమో ప్రివ్యూ మాత్రమే — సేవ్ లేదా ప్రచురణ జరగదు.","Preview only — nothing is saved or published.")+'</p><div class="dmb-form-actions"><button type="button" class="secondary" id="noticeBack">'+t("వెనక్కి","Back")+'</button><button type="submit" class="primary">'+t("ప్రివ్యూ","Preview")+'</button></div></form>'));
    view.querySelector("#noticeBack").onclick=()=>{page="notices";render();};
    view.querySelector("#noticeForm").onsubmit=e=>{e.preventDefault();const f=e.currentTarget;const title=f.elements.title.value.trim();const body=f.elements.body.value.trim();const msg=view.querySelector(".dmb-inline-note");msg.textContent=t("ప్రివ్యూ సిద్ధంగా ఉంది: ","Preview ready: ")+title+" — "+body.slice(0,110);};
  }
  render();
}
