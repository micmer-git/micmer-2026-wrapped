(() => {
 const names=["Welcome — Year in Motion 98","Year summary — Year in Motion 98","Sports — Year in Motion 98","GPS journey — Year in Motion 98","2026 tally — Year in Motion 98","Top moments — Year in Motion 98","Medal.bmp — Paint","GPS explorer — Year in Motion 98"];
 const short=["Welcome","Year summary","Sports","GPS journey","2026 tally","Top moments","GPS medal","GPS explorer"];
 const story=document.body.classList.contains("story");
 const logo='<span class="win-logo" aria-hidden="true"><i></i><i></i><i></i><i></i></span>';
 const STORY=parseInt(new URLSearchParams(location.search).get('story')||'0',10);
 let menu=null;
 function closeMenu(){if(menu){menu.remove();menu=null;}}
 document.querySelectorAll(".screen").forEach((sec,i)=>{
   const card=sec.querySelector(".card");
   const title=document.createElement("div");title.className="win-title";
   title.innerHTML=logo+'<span class="wt">'+names[i]+'</span><span class="win-controls" aria-hidden="true"><i>_</i><i>□</i><i>×</i></span>';
   card.appendChild(title);
   const bar=document.createElement("nav");bar.className="win-taskbar";bar.setAttribute("aria-label","Desktop navigation");
   bar.innerHTML='<button type="button" class="start" aria-label="Start menu">'+logo+'Start</button>'+
     '<button type="button" class="nav prev" aria-label="Previous screen" '+(i===0?'disabled':'')+'>◀</button>'+
     '<span class="task-current">'+short[i]+' '+(story?'(Story '+STORY+'/7)':'('+(i+1)+'/8)')+'</span>'+
     '<button type="button" class="nav next" aria-label="Next screen" '+(i===7?'disabled':'')+'>▶</button>'+
     '<span class="clock">2026</span>';
   sec.appendChild(bar);
   bar.querySelector(".prev").addEventListener("click",()=>window.DesktopNav9?.go(i-1));
   bar.querySelector(".next").addEventListener("click",()=>window.DesktopNav9?.go(i+1));
   bar.querySelector(".start").addEventListener("click",e=>{
     e.stopPropagation();
     if(menu){closeMenu();return;}
     menu=document.createElement("div");menu.className="start-menu";
     short.forEach((n,j)=>{
       const b=document.createElement("button");b.type="button";b.textContent=n;
       b.addEventListener("click",()=>{closeMenu();window.DesktopNav9?.go(j);});menu.appendChild(b);
     });
     const a=document.createElement("a");a.href="explore.html";a.textContent="Explore GPS medal";menu.appendChild(a);
     document.body.appendChild(menu);
   });
 });
 document.addEventListener("click",e=>{if(menu&&!menu.contains(e.target))closeMenu();});
 document.addEventListener("keydown",e=>{if(e.key==="Escape")closeMenu();});
 if(story){
   const link=document.getElementById("medalExploreLink");
   if(link){link.removeAttribute("href");}
 }
 const css=document.createElement("style");
 css.textContent='.start-menu{position:fixed;z-index:1000;left:6px;bottom:36px;width:230px;background:#c0c0c0;border:3px solid;border-color:#fff #404040 #404040 #fff;padding:3px 3px 3px 25px;background-image:linear-gradient(0deg,#000080,#1084d0);background-repeat:no-repeat;}.start-menu>*{display:block;width:100%;background:#c0c0c0!important;border:0!important;box-shadow:none!important;color:#111;text-align:left;padding:9px 12px;font:600 14px Barlow,Arial,sans-serif;text-decoration:none}.start-menu>*:hover{background:#000080!important;color:#fff!important}';
 document.head.appendChild(css);
})();
