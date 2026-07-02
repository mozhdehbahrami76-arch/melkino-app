
// MELKINO TENANT FILTER HELPERS
// Multi-agency helper functions. Does not change UI.

function melkinoCurrentAgency(){
  try {
    const s = JSON.parse(localStorage.getItem("session") || "null");
    return s?.agencyId || null;
  } catch(e){
    return null;
  }
}

function melkinoAttachAgency(data){
  const agencyId = melkinoCurrentAgency();
  return {
    ...data,
    agencyId: agencyId,
    updatedAt: Date.now()
  };
}
