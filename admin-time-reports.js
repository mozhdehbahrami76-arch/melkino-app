
// ADMIN FULL SAAS REALTIME FIX

function initAdminRealtime(){

  const db = firebase.firestore();

  // LIVE USERS COUNT
  db.collection("users").onSnapshot(snap=>{
    const count = snap.size;
    const el = document.getElementById("totalUsers");
    if(el) el.innerText = count;
  });

  // LIVE PROPERTIES
  db.collection("properties").onSnapshot(snap=>{
    let total = 0;
    let sold = 0;
    let revenue = 0;

    snap.forEach(doc=>{
      const p = doc.data();
      total++;

      if(p.status === "sold"){
        sold++;
        revenue += Number(p.price || 0);
      }
    });

    const t1 = document.getElementById("totalProperties");
    const t2 = document.getElementById("soldProperties");
    const t3 = document.getElementById("totalRevenue");

    if(t1) t1.innerText = total;
    if(t2) t2.innerText = sold;
    if(t3) t3.innerText = revenue.toLocaleString();
  });

}
