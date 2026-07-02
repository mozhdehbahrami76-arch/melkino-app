
// MELKINO PRICE FORMATTER (NO DELETE)

// format number with commas
function formatNumber(x){
  if(!x) return "";
  return x.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

// convert to simple persian label
function getUnitText(value){
  if(!value) return "";
  if(value >= 1e9) return " (میلیارد تومان)";
  if(value >= 1e6) return " (میلیون تومان)";
  return " (تومان)";
}

// live formatter
document.addEventListener("input", function(e){

  const el = e.target;

  if(!el) return;

  const isPriceField =
    (el.name && el.name.includes("price")) ||
    (el.placeholder && el.placeholder.includes("قیمت")) ||
    (el.id && el.id.includes("price"));

  if(!isPriceField) return;

  let raw = el.value.replace(/,/g,"").replace(/[^0-9]/g,"");

  if(!raw) return;

  let num = parseInt(raw);

  el.value = formatNumber(num);

  // show unit label next to input if possible
  let labelId = el.id + "_label";
  let label = document.getElementById(labelId);

  if(label){
    label.innerText = getUnitText(num);
  }
});
