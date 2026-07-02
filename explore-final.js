export async function createProperty(p){
  if (window.melkinoCreateProperty) return window.melkinoCreateProperty(p);
  const rows = JSON.parse(localStorage.getItem('melkino_properties') || '[]');
  const item = { id: `p_${Date.now()}`, createdAt: Date.now(), ...p };
  rows.unshift(item);
  localStorage.setItem('melkino_properties', JSON.stringify(rows));
  return item;
}

export async function getProperties(){
  if (window.melkinoGetProperties) return window.melkinoGetProperties();
  return JSON.parse(localStorage.getItem('melkino_properties') || '[]');
}
