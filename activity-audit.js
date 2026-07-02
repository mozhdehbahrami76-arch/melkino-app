
// ADVANCED ANALYTICS DASHBOARD (NO DELETE)

// requires Chart.js

function initAnalytics(){

  const db = firebase.firestore();

  db.collection("properties").onSnapshot(snap=>{

    let monthly = {};
    let prices = [];
    let count = 0;

    snap.forEach(doc=>{
      const p = doc.data();
      count++;

      const d = new Date(p.createdAt || Date.now()).getMonth();

      monthly[d] = (monthly[d] || 0) + Number(p.price || 0);

      prices.push(Number(p.price || 0));
    });

    const labels = Object.keys(monthly);
    const data = Object.values(monthly);

    const ctx = document.getElementById("analyticsChart");
    if(ctx){
      new Chart(ctx,{
        type:"bar",
        data:{
          labels:labels,
          datasets:[{
            label:"Sales Analytics",
            data:data,
            backgroundColor:"#1a5c3a"
          }]
        }
      });
    }

    const avg = prices.length ? prices.reduce((a,b)=>a+b,0)/prices.length : 0;

    const el = document.getElementById("avgPrice");
    if(el) el.innerText = Math.round(avg).toLocaleString();

    const el2 = document.getElementById("totalCount");
    if(el2) el2.innerText = count;

  });

}
