
// IMAGE UPLOAD + COMPRESSION (NO DELETE, PRO VERSION)

// compress image before upload
function compressImage(file, maxW=1280, quality=0.7){
  return new Promise((resolve)=>{
    const reader = new FileReader();
    reader.onload = function(e){
      const img = new Image();
      img.onload = function(){
        const canvas = document.createElement("canvas");
        const scale = Math.min(1, maxW / img.width);
        canvas.width = img.width * scale;
        canvas.height = img.height * scale;

        const ctx = canvas.getContext("2d");
        ctx.drawImage(img,0,0,canvas.width,canvas.height);

        canvas.toBlob((blob)=>{
          resolve(blob);
        }, "image/jpeg", quality);
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  });
}

// override uploadImage (from previous system)
async function uploadImage(file){

  // compress first
  const compressed = await compressImage(file);

  const storageRef = firebase.storage().ref();
  const ref = storageRef.child("properties/" + Date.now() + ".jpg");

  const snapshot = await ref.put(compressed);
  return await snapshot.ref.getDownloadURL();
}
