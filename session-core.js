
// WHATSAPP LEVEL CHAT (PRO - NO UI CHANGE)
// requires Firebase Firestore

let typingTimeout;

function sendMessage(to, text){
  const session = JSON.parse(localStorage.getItem("session"));

  return firebase.firestore().collection("chats").add({
    from: session.username,
    to,
    text,
    time: Date.now(),
    seen:false,
    type:"text"
  });
}

// typing indicator
function setTyping(to){
  const session = JSON.parse(localStorage.getItem("session"));

  firebase.firestore().collection("typing").doc(session.username+"_"+to)
  .set({
    from:session.username,
    to,
    typing:true,
    time:Date.now()
  });

  clearTimeout(typingTimeout);
  typingTimeout = setTimeout(()=>{
    firebase.firestore().collection("typing").doc(session.username+"_"+to).delete();
  },1500);
}

// seen system
function markSeen(chatId){
  firebase.firestore().collection("chats").doc(chatId)
  .update({seen:true});
}

// file upload
async function sendFile(to,file){
  const storageRef = firebase.storage().ref();
  const ref = storageRef.child("chat/"+Date.now()+"_"+file.name);

  const snap = await ref.put(file);
  const url = await snap.ref.getDownloadURL();

  const session = JSON.parse(localStorage.getItem("session"));

  return firebase.firestore().collection("chats").add({
    from:session.username,
    to,
    file:url,
    fileName:file.name,
    time:Date.now(),
    type:"file",
    seen:false
  });
}
