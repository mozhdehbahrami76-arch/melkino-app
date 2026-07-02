
// TIME-BASED REVENUE REPORTS (DAILY / WEEKLY / MONTHLY)

function getRange(ms){
  const now = Date.now();
  return (itemTime)=>{
    return (now - (itemTime || now)) <= ms;
  };
}

function initTimeReports(){

  const db = firebase.firestore();

  db.collection("payments").onSnapshot(snap=>{
    let daily=0, weekly=0, monthly=0;

    const isDay = getRange(86400000);
    const isWeek = getRange(604800000);
    const isMonth = getRange(2592000000);

    snap.forEach(doc=>{
      const p = doc.data();
      const t = p.time || p.createdAt || Date.now();
      const amt = Number(p.amount || 0);

      if(isDay(t)) daily += amt;
      if(isWeek(t)) weekly += amt;
      if(isMonth(t)) monthly += amt;
    });

    const d = document.getElementById("revenueDaily");
    const w = document.getElementById("revenueWeekly");
    const m = document.getElementById("revenueMonthly");

    if(d) d.innerText = daily.toLocaleString();
    if(w) w.innerText = weekly.toLocaleString();
    if(m) m.innerText = monthly.toLocaleString();
  });
}
