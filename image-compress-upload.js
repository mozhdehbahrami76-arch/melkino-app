
// MELKINO EXPLORE FINAL (NO DELETE VERSION)
// only cooperative properties shown

function initExploreFinal(){

  const db = firebase.firestore();
  const container = document.getElementById("exploreContainer");

  let all = [];

  db.collection("properties").onSnapshot(snap=>{
    all = [];

    snap.forEach(doc=>{
      const p = doc.data();

      // ONLY PUBLIC COOP LISTINGS
      if(p.cooperationEnabled === true){
        all.push({id:doc.id, ...p});
      }
    });

    render(all);
  });

  function render(data){
    if(!container) return;

    container.innerHTML = data.map(p=>`
      <div class="card" onclick="openProperty('${p.id}')">
        <img src="${p.images?.[0] || ''}" />
        <div class="info">
          <h3>${p.title || ''}</h3>
          <p>${p.province || ''} - ${p.city || ''}</p>
          <b>${Number(p.price||0).toLocaleString()}</b>
          <small>${p.area || ''} متر | ${p.rooms || ''} خواب</small>
        </div>
      </div>
    `).join("");
  }

  window.openProperty = function(id){

    const p = all.find(x=>x.id===id);
    if(!p) return;

    const modal = document.createElement("div");
    modal.className = "modal";

    modal.innerHTML = `
      <div class="modal-content">
        <span onclick="this.parentElement.parentElement.remove()" class="close">×</span>

        <div class="gallery">
          ${(p.images||[]).map(img=>`<img src="${img}" />`).join("")}
        </div>

        <h2>${p.title}</h2>
        <p>${p.province} - ${p.city}</p>

        <h3>${Number(p.price||0).toLocaleString()} تومان</h3>
        <p>${p.area} متر | ${p.rooms} خواب</p>

        <button onclick="requestCooperation('${id}')">
          ثبت همکاری
        </button>
      </div>
    `;

    document.body.appendChild(modal);
  }

  window.requestCooperation = function(id){

    const user = JSON.parse(localStorage.getItem("session")||"{}");

    firebase.firestore().collection("cooperations").add({
      propertyId:id,
      user:user.username || "unknown",
      time:Date.now()
    });

    alert("درخواست همکاری ثبت شد");
  }
}
