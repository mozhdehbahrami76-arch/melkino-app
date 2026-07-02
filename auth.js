
/* =========================
   MELKINO AGENCY AUTH (FINAL)
   NO USERS - ONLY AGENCIES
========================= */

window.MELKINO_AUTH = {

  login(agencyCode, password){

    // demo local auth (Firebase later replaces this)
    const agency = {
      A123: {password:"1234", plan:"pro", name:"Demo Agency"}
    };

    if(agency[agencyCode] && agency[agencyCode].password === password){
      localStorage.setItem("melkino_agency", JSON.stringify({
        agencyCode,
        plan: agency[agencyCode].plan
      }));

      return true;
    }

    return false;
  },

  current(){
    return JSON.parse(localStorage.getItem("melkino_agency")||"null");
  }

};
