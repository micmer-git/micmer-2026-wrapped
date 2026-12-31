(() => {
const names=["shoe","bike","cup","mtn","compass","ribbon","globe","flag","pulse","clock","calendar","flame","computer","folder","trash","palette","hike","swim","ski","virtual","heart","sun","cloud","tree","balloon","bottle","pencil","boots"];
const images={};
const ready=Promise.all(names.map(n=>new Promise(res=>{const im=new Image();images[n]=im;im.onload=()=>res();im.onerror=()=>res();im.src="paint/"+n+".png";})));
document.querySelectorAll("img[data-paint]").forEach(im=>{im.src="paint/"+im.dataset.paint+".png";});
window.Paint10={images,ready};
})();
