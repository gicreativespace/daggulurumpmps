const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
export function mountRoleDashboard({view,role,language,onHome,onLearning,onAddTeacher,onCreateClass,onEditTeacher,onEditClass,onLogout,teachers=[],classes=[],teacher=null}) {
  let lang=language,page="overview";
  const t=(te,en)=>lang==="te"?te:en;
  const title=role==="headmaster"?t("ప్రధానోపాధ్యాయుల డాష్‌బోర్డ్","Head Master Dashboard"):t("ఉపాధ్యాయుల డాష్‌బోర్డ్","Teacher Dashboard");
  const nav=role==="headmaster"?[["overview","అవలోకనం","Overview"],["classes","తరగతులు","Classes"],["teachers","ఉపాధ్యాయులు","Teachers"]]:[["overview","అవలోకనం","Overview"],["classes","నా తరగతులు","My Classes"]];
  const button=(label,action,cls="secondary")=>'<button type="button" class="'+cls+'" data-action="'+action+'">'+label+'</button>';
  const empty=(te,en)=>'<div class="empty">'+t(te,en)+'</div>';
  const className=c=>c.className||("Class "+(c.classLevel||String(c.id||"").replace("class-","")));
  function classList(items,editable){
    if(!items.length)return empty("ఇంకా తరగతులు సృష్టించలేదు.","No classes have been created yet.");
    return '<div class="data-list">'+items.map(c=>'<article class="data-item"><div><strong>'+esc(className(c))+'</strong><small>'+esc(c.strength??(c.students||[]).length)+' '+t("విద్యార్థులు","students")+'</small></div>'+(editable?button(t("తెరవండి","Open"),"edit-class:"+esc(c.id),"primary"):"")+'</article>').join("")+'</div>';
  }
  function teacherList(){
    if(!teachers.length)return empty("ఇంకా ఉపాధ్యాయులను చేర్చలేదు.","No teachers have been added yet.");
    return '<div class="data-list">'+teachers.map(x=>'<article class="data-item"><div><strong>'+esc(x.name)+'</strong><small>'+esc(x.mobile)+' · '+(x.status==="active"?t("సక్రియం","Active"):t("నిలిపివేశారు","Inactive"))+'</small><small>'+esc((x.assignments||[]).map(a=>a.className+" ("+(a.subjects||[]).join(", ")+")").join(" · "))+'</small></div>'+button(t("సవరించండి","Edit"),"edit-teacher:"+esc(x.id),"primary")+'</article>').join("")+'</div>';
  }
  function render(){
    const isHead=role==="headmaster";
    let content="";
    if(page==="overview"){
      content='<section class="panel"><div class="dashboard-head"><div><h1>'+title+'</h1><p>'+t("పాఠశాల నిర్వహణ","School workspace")+'</p></div></div><div class="stats-grid"><article class="stat-card"><strong>'+classes.length+'</strong><span>'+t("తరగతులు","Classes")+'</span></article><article class="stat-card"><strong>'+teachers.length+'</strong><span>'+t("ఉపాధ్యాయులు","Teachers")+'</span></article><article class="stat-card"><strong>'+classes.reduce((n,c)=>n+(Number(c.strength)||((c.students||[]).length)),0)+'</strong><span>'+t("విద్యార్థులు","Students")+'</span></article></div>'+(isHead?'<div class="dashboard-actions">'+button(t("＋ తరగతి సృష్టించండి","＋ Create Class"),"create-class","primary")+button(t("＋ ఉపాధ్యాయుడిని చేర్చండి","＋ Add Teacher"),"add-teacher","primary")+'</div>':'<p>'+t("మీకు కేటాయించిన తరగతులు మరియు సబ్జెక్టులు మాత్రమే ఇక్కడ కనిపిస్తాయి.","Only your assigned classes and subjects are shown here.")+'</p>')+'</section><section class="panel"><div class="section-head"><h2>'+t(isHead?"తరగతుల జాబితా":"నా తరగతులు","Classes")+'</h2></div>'+classList(isHead?classes:(classes||[]),isHead)+'</section>'+(isHead?'<section class="panel"><div class="section-head"><h2>'+t("ఉపాధ్యాయులు","Teachers")+'</h2></div>'+teacherList()+'</section>':'')+'<section class="panel"><div class="section-head"><h2>'+t("అభ్యాసం & ప్రేరణ","Learning & Inspiration")+'</h2></div>'+button(t("అభ్యాసం ప్రారంభించండి","Open Learning & Inspiration"),"learning","primary")+'</section>';
    }else if(page==="classes"){
      const rows=isHead?classes:classes;
      content='<section class="panel"><div class="section-head"><h2>'+t(isHead?"తరగతుల నిర్వహణ":"నా తరగతులు & సబ్జెక్టులు",isHead?"Class Management":"My Classes & Subjects")+'</h2>'+(isHead?button(t("＋ కొత్త తరగతి","＋ New Class"),"create-class","primary"):"")+'</div>'+classList(rows,isHead)+'</section>';
      if(!isHead&&teacher)content+='<section class="panel"><h2>'+t("సబ్జెక్టుల కేటాయింపు","Subject Assignments")+'</h2>'+((teacher.assignments||[]).map(a=>'<article class="data-item"><div><strong>'+esc(a.className||a.classId)+'</strong><small>'+esc((a.subjects||[]).join(" · "))+'</small></div></article>').join("")||empty("కేటాయింపులు లేవు.","No assignments."))+'</section>';
    }else if(page==="teachers"){
      content='<section class="panel"><div class="section-head"><h2>'+t("ఉపాధ్యాయుల నిర్వహణ","Teacher Management")+'</h2>'+button(t("＋ ఉపాధ్యాయుడిని చేర్చండి","＋ Add Teacher"),"add-teacher","primary")+'</div>'+teacherList()+'</section>';
    }
    view.innerHTML='<div class="role-dashboard"><div class="dashboard-head"><div><h1>'+title+'</h1><p>'+t("డిజిటల్ మన బడి","Digital Mana Badi")+'</p></div><div class="dashboard-actions"><button class="secondary" id="dashHome">'+t("హోమ్","Home")+'</button><button class="secondary" id="dashLogout">'+t("లాగ్ అవుట్","Log out")+'</button></div></div><nav class="bottom-nav">'+nav.map(([id,te,en])=>'<button type="button" data-page="'+id+'" class="'+(page===id?"active":"")+'"><span class="nav-icon">'+(id==="overview"?"⌂":id==="classes"?"▦":"♙")+'</span><small>'+t(te,en)+'</small></button>').join("")+'</nav><main class="dmb-page">'+content+'</main></div>';
    view.querySelector("#dashHome").onclick=onHome;
    view.querySelector("#dashLogout").onclick=()=>{onLogout?.();};
    view.querySelectorAll("[data-page]").forEach(b=>b.onclick=()=>{page=b.dataset.page;render();});
    view.querySelectorAll("[data-action]").forEach(b=>b.onclick=()=>{const a=b.dataset.action;if(a==="learning")onLearning?.();else if(a==="create-class")onCreateClass?.();else if(a==="add-teacher")onAddTeacher?.();else if(a.startsWith("edit-class:"))onEditClass?.(a.slice(11));else if(a.startsWith("edit-teacher:"))onEditTeacher?.(a.slice(13));});
  }
  render();
}
