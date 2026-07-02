
/* =========================
   MELKINO SMART SEARCH ENGINE
   Real Estate AI-like Filter Engine (Client Side MVP)
========================= */

window.MELKINO_SEARCH = {

  search(properties, query){

    return properties.filter(p => {

      // text search
      if(query.text){
        const t = query.text.toLowerCase();
        const matchText =
          (p.title||"").toLowerCase().includes(t) ||
          (p.city||"").toLowerCase().includes(t);
        if(!matchText) return false;
      }

      // bedrooms
      if(query.bedrooms && p.bedrooms != query.bedrooms) return false;

      // area range
      if(query.minArea && p.area < query.minArea) return false;
      if(query.maxArea && p.area > query.maxArea) return false;

      // price range
      if(query.minPrice && p.price < query.minPrice) return false;
      if(query.maxPrice && p.price > query.maxPrice) return false;

      // features
      if(query.roofGarden && !p.features?.roofGarden) return false;
      if(query.masterRoom && !p.features?.masterRoom) return false;
      if(query.lighting && p.features?.lighting !== query.lighting) return false;

      // status
      if(query.status && p.status !== query.status) return false;

      // pinned
      if(query.pinnedOnly && !p.isPinned) return false;

      return true;
    });
  },

  rank(properties){

    return properties.sort((a,b)=>{

      const scoreA =
        (a.isPinned ? 1000 : 0) +
        (a.views || 0) +
        (a.area || 0)/10;

      const scoreB =
        (b.isPinned ? 1000 : 0) +
        (b.views || 0) +
        (b.area || 0)/10;

      return scoreB - scoreA;
    });

  }

};
