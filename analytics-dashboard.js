
// ADVANCED REVENUE BREAKDOWN (ENTERPRISE)

// Collections assumed:
// subscriptions, services, payments

function initAdvancedRevenue(){

  const db = firebase.firestore();

  function safeNum(x){ return Number(x || 0); }

  db.collection("subscriptions").onSnapshot(snap=>{
    let subTotal = 0;
    snap.forEach(d=> subTotal += safeNum(d.data().amount));

    const el = document.getElementById("revenueSubscriptions");
    if(el) el.innerText = subTotal.toLocaleString();
  });

  db.collection("services").onSnapshot(snap=>{
    let serviceTotal = 0;
    let nonSubTotal = 0;

    snap.forEach(d=>{
      const p = d.data();
      const amt = safeNum(p.amount);

      serviceTotal += amt;

      if(p.type !== "subscription"){
        nonSubTotal += amt;
      }
    });

    const e1 = document.getElementById("revenueServices");
    const e2 = document.getElementById("revenueNonSubServices");

    if(e1) e1.innerText = serviceTotal.toLocaleString();
    if(e2) e2.innerText = nonSubTotal.toLocaleString();
  });

  db.collection("payments").onSnapshot(snap=>{
    let total = 0;
    snap.forEach(d=> total += safeNum(d.data().amount));

    const el = document.getElementById("revenueTotal");
    if(el) el.innerText = total.toLocaleString();
  });
}

// EXPORTS
function exportSectionToExcel(sectionId){

  const table = document.getElementById(sectionId);
  if(!table){
    alert("No data");
    return;
  }

  const wb = XLSX.utils.table_to_book(table, {sheet:"Report"});
  XLSX.writeFile(wb, sectionId + ".xlsx");
}

function exportSectionToPDF(sectionId){

  const el = document.getElementById(sectionId);
  if(!el){
    alert("No data");
    return;
  }

  const doc = new jspdf.jsPDF();
  doc.text(el.innerText || "Report", 10, 10);
  doc.save(sectionId + ".pdf");
}
