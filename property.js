export function initDB(){
  console.log('MELKINO DB bridge ready');
}

export async function createDoc(collectionName, data){
  if (collectionName === 'properties' && window.melkinoCreateProperty) {
    return window.melkinoCreateProperty(data);
  }
  const key = `melkino_${collectionName}`;
  const rows = JSON.parse(localStorage.getItem(key) || '[]');
  const item = { id: `${collectionName}_${Date.now()}`, ...data };
  rows.unshift(item);
  localStorage.setItem(key, JSON.stringify(rows));
  return item;
}

export async function listDocs(collectionName){
  if (collectionName === 'properties' && window.melkinoGetProperties) {
    return window.melkinoGetProperties();
  }
  return JSON.parse(localStorage.getItem(`melkino_${collectionName}`) || '[]');
}
