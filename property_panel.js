
<script>
/* =========================
   MELKINO PROPERTY PANEL (FINAL)
   Pin / Status / Promotion / Filters
   NO UI CHANGE - OVERLAY ONLY
========================= */

function mountPropertyPanel(){

  const box = document.createElement("div");
  box.style.position="fixed";
  box.style.left="10px";
  box.style.bottom="10px";
  box.style.width="360px";
  box.style.maxHeight="85vh";
  box.style.overflow="auto";
  box.style.background="#0f172a";
  box.style.color="#fff";
  box.style.padding="10px";
  box.style.borderRadius="12px";
  box.style.zIndex="99999";
  box.style.fontSize="12px";

  box.innerHTML = `
    <b>🏠 Property Control</b><hr/>

    <input id="pt" placeholder="title" style="width:100%;margin:3px;padding:6px">
    <input id="pr" placeholder="price" style="width:100%;margin:3px;padding:6px">
    <input id="pc" placeholder="city" style="width:100%;margin:3px;padding:6px">

    <select id="st" style="width:100%;margin:3px;padding:6px">
      <option value="active">active</option>
      <option value="pending">pending</option>
      <option value="sold">sold</option>
      <option value="expired">expired</option>
    </select>

    <label><input type="checkbox" id="pin"> Pin Property</label>

    <button onclick="createProperty()" style="width:100%;padding:6px;margin-top:5px;background:#2563eb;color:#fff">
      Save Property
    </button>

    <hr/>

    <button onclick="loadProperties()" style="width:100%;padding:6px;background:#16a34a;color:#fff">
      Load Properties
    </button>

    <button onclick="filterPinned()" style="width:100%;padding:6px;background:#f59e0b;color:#000">
      Show Pinned
    </button>

    <div id="out"></div>
  `;

  document.body.appendChild(box);
}

async function createProperty(){
  const fn = window.melkinoCreateProperty;
  if(!fn) return alert("DB not ready");

  await fn({
    title: document.getElementById("pt").value,
    price: document.getElementById("pr").value,
    city: document.getElementById("pc").value,
    status: document.getElementById("st").value,
    isPinned: document.getElementById("pin").checked,
    rank: document.getElementById("pin").checked ? 1000 : 0
  });

  alert("Saved");
}

async function loadProperties(){
  const fn = window.melkinoGetProperties;
  const data = await fn();

  render(data);
}

function filterPinned(){
  const fn = window.melkinoGetProperties;
  fn().then(d=>{
    render(d.filter(x=>x.isPinned));
  });
}

function render(data){
  const out = document.getElementById("out");

  data.sort((a,b)=> (b.rank||0)-(a.rank||0));

  out.innerHTML = "<hr/><b>Properties</b><br/>" +
    data.map(p=>`
      <div style="border:1px solid #333;margin:5px;padding:5px">
        <b>${p.title}</b><br/>
        ${p.city} | ${p.price}<br/>
        status: ${p.status || "active"}<br/>
        pinned: ${p.isPinned ? "YES" : "NO"}<br/>
        rank: ${p.rank || 0}
      </div>
    `).join("");
}

window.addEventListener("load", mountPropertyPanel);

</script>
