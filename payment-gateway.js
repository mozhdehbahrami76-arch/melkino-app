
// MELKINO ENTERPRISE MULTI-TENANT + SUBSCRIPTION ENGINE

// ---------- TENANT SYSTEM ----------
function getTenant(){
  const s = JSON.parse(localStorage.getItem("session") || "null");
  return s?.agencyId || null;
}

// ---------- SUBSCRIPTION ----------
async function checkPlan(){
  try{
    const s = JSON.parse(localStorage.getItem("session") || "null");
    if(!s || !s.agencyId) return true;

    const doc = await firebase.firestore()
      .collection("agencies")
      .doc(s.agencyId)
      .get();

    if(!doc.exists) return true;

    const data = doc.data();

    if(data.plan === "expired"){
      alert("اشتراک شما منقضی شده است");
      return false;
    }

    return true;
  }catch(e){
    return true;
  }
}

// ---------- LIMIT CONTROL ----------
async function checkLimits(){
  try{
    const s = JSON.parse(localStorage.getItem("session") || "null");
    if(!s || !s.agencyId) return true;

    const props = await firebase.firestore()
      .collection("properties")
      .where("agencyId","==",s.agencyId)
      .get();

    const count = props.size;

    const agency = await firebase.firestore()
      .collection("agencies")
      .doc(s.agencyId)
      .get();

    const limit = agency.exists ? (agency.data().propertyLimit || 999999) : 999999;

    if(count > limit){
      alert("حد مجاز ثبت ملک تمام شده است");
      return false;
    }

    return true;
  }catch(e){
    return true;
  }
}

// ---------- SUPER ADMIN CONTROL ----------
function isSuperAdmin(){
  const s = JSON.parse(localStorage.getItem("session") || "null");
  return s?.role === "super_admin";
}

// ---------- BOOT ----------
async function enterpriseBoot(){
  await checkPlan();
  await checkLimits();
  console.log("ENTERPRISE LAYER ACTIVE");
}

document.addEventListener("DOMContentLoaded", enterpriseBoot);
