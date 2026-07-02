
/* =========================
   MELKINO AI SEARCH LAYER (FINAL)
   Natural language to filter mapping (MVP AI logic)
========================= */

window.MELKINO_AI = {

  interpret(text){

    text = (text||"").toLowerCase();

    const query = {
      text: text,
      bedrooms: null,
      minArea: null,
      maxArea: null,
      roofGarden: false,
      masterRoom: false,
      pinnedOnly: false,
      status: null
    };

    // simple NLP rules
    if(text.includes("پین")) query.pinnedOnly = true;
    if(text.includes("روف")) query.roofGarden = true;
    if(text.includes("مستر")) query.masterRoom = true;

    // bedrooms detection
    const bedMatch = text.match(/(\d+)\s*خواب/);
    if(bedMatch) query.bedrooms = parseInt(bedMatch[1]);

    // area detection
    const areaMatch = text.match(/(\d+)\s*متر/);
    if(areaMatch) query.minArea = parseInt(areaMatch[1]);

    // status
    if(text.includes("فروخته")) query.status = "sold";
    if(text.includes("فعال")) query.status = "active";

    return query;
  }

};
