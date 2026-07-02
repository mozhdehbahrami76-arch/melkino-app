
// ADMIN UNIFIED DATA LAYER (NO UI CHANGE)

// single source of truth helpers
function mkSafe(n){ return Number(n||0); }

// USERS REALTIME
function initUsersUnified(){
  firebase.firestore().collection("users")
  .onSnapshot(snap=>{
    const users = snap.docs.map(d=>d.data());

    const el = document.getElementById("totalUsers");
    if(el) el.innerText = users.length;

    window.__USERS = users;
  });
}

// PROPERTIES REALTIME
function initPropertiesUnified(){
  firebase.firestore().collection("properties")
  .onSnapshot(snap=>{
    let total=0, sold=0, revenue=0;

    snap.forEach(d=>{
      const p = d.data();
      total++;

      if(p.status === "sold"){
        sold++;
        revenue += mkSafe(p.price);
      }
    });

    const t1 = document.getElementById("totalProperties");
    const t2 = document.getElementById("soldProperties");
    const t3 = document.getElementById("totalRevenue");

    if(t1) t1.innerText = total;
    if(t2) t2.innerText = sold;
    if(t3) t3.innerText = revenue.toLocaleString();

    window.__PROPERTIES = snap.docs.map(d=>({id:d.id,...d.data()}));
  });
}

// SINGLE BOOT
function initAdminUnified(){
  initUsersUnified();
  initPropertiesUnified();
}
