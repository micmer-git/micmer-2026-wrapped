(() => {
  let uid=0;
  const NS="http://www.w3.org/2000/svg";
  const palettes={
    rainbow:["#ff6250","#ffac24","#ffe943","#78df70","#51cff6","#b297ff"],
    gold:["#fff58a","#ffda36","#ffad1c","#ff7825"],
    blue:["#a1f3ff","#55c5ff","#628cf8","#b69aff"],
    pink:["#ffb0d8","#ff79a9","#ff606f","#ffbd70"]
  };
  function node(tag,attrs={},text){
    const e=document.createElementNS(NS,tag);
    for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));
    if(text!==undefined)e.textContent=text;
    return e;
  }
  const rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
  const hex=a=>"#"+a.map(v=>Math.round(Math.max(0,Math.min(255,v))).toString(16).padStart(2,"0")).join("");
  function rainbow(t){
    const p=palettes.rainbow,v=Math.max(0,Math.min(1,t))*(p.length-1),i=Math.min(p.length-2,Math.floor(v)),f=v-i;
    return rgb(p[i]).map((c,k)=>c+(rgb(p[i+1])[k]-c)*f);
  }
  const measure=document.createElement("canvas").getContext("2d");
  function line(str,shape,palette){
    const fs=100,font="italic 900 100px Barlow, Arial, sans-serif";
    measure.font=font;
    const chars=[...str];
    const widths=chars.map(ch=>measure.measureText(ch).width+(ch===" "?0:9));
    const total=widths.reduce((a,b)=>a+b,0);
    const pad=18;
    const width=Math.max(160,total+pad*2+12);
    const svg=node("svg",{class:"wa-line","aria-hidden":"true",focusable:"false"});
    const id="wa"+(++uid),defs=node("defs");
    svg.appendChild(defs);
    let x=(width-total)/2-4;
    const glyphs=chars.map((ch,i)=>{
      const center=x+widths[i]/2;x+=widths[i];
      const q=(center-width/2)/(total/2||1);
      let y=118,rot=0;
      if(shape==="arc"){y=116+36*q*q;rot=q*13;}
      else if(shape==="wave"){y=132-16*Math.sin((q+1)*Math.PI*.95);rot=-8*Math.cos((q+1)*Math.PI*.95);}
      else if(shape==="down"){y=145-30*q*q;rot=-q*10;}
      let cols=palettes[palette]||palettes.gold;
      if(palette==="rainbow"){
        const c=rainbow(chars.length>1?i/(chars.length-1):0);
        cols=[hex(c.map(v=>v+(255-v)*.38)),hex(c),hex(c.map(v=>v*.86))];
      }
      const gid=id+"-"+i;
      const grad=node("linearGradient",{id:gid,gradientUnits:"userSpaceOnUse",x1:0,y1:-76,x2:0,y2:4});
      cols.forEach((c,k)=>grad.appendChild(node("stop",{offset:(k/(cols.length-1)*100)+"%","stop-color":c})));
      defs.appendChild(grad);
      return {ch,center,y,rot,gid};
    });
    const top=Math.min(...glyphs.map(g=>g.y))-91;
    const bottom=Math.max(...glyphs.map(g=>g.y))+37;
    const height=bottom-top;
    svg.setAttribute("viewBox","0 "+top.toFixed(1)+" "+width.toFixed(1)+" "+height.toFixed(1));
    const depth=11;
    for(let layer=depth;layer>=0;layer--){
      const g=node("g",{transform:"translate("+(layer*.85)+","+(layer*.85)+")"});
      glyphs.forEach(gl=>{
        if(gl.ch===" ")return;
        const a={x:0,y:0,"text-anchor":"middle","font-family":"Barlow, Arial, sans-serif","font-size":fs,"font-weight":900,"font-style":"italic",
          transform:"translate("+gl.center.toFixed(2)+","+gl.y.toFixed(2)+") rotate("+gl.rot.toFixed(2)+")"};
        if(layer===0)Object.assign(a,{fill:"url(#"+gl.gid+")",stroke:"#11113d","stroke-width":5,"paint-order":"stroke fill","stroke-linejoin":"round"});
        else{
          const c=layer===depth?"#17172f":"#292978";
          Object.assign(a,{fill:c,stroke:c,"stroke-width":layer===depth?6:4,"stroke-linejoin":"round"});
        }
        g.appendChild(node("text",a,gl.ch));
      });
      svg.appendChild(g);
    }
    svg.style.aspectRatio=width.toFixed(2)+" / "+height.toFixed(2);
    svg.dataset.ratio=String(width/height);
    return svg;
  }
  function render(el,lines,shape="wave",palette="gold"){
    if(!el)return;
    const arr=Array.isArray(lines)?lines:[lines];
    el.replaceChildren();
    el.classList.add("wordart");
    el.setAttribute("aria-label",arr.join(" "));
    arr.forEach(s=>el.appendChild(line(s,shape,palette)));
  }
  function fit(){
    document.querySelectorAll(".wordart").forEach(el=>{
      const maxH=parseFloat(getComputedStyle(el).getPropertyValue("--wa-h"))||58;
      const w=el.clientWidth;
      if(!w)return;
      el.querySelectorAll(".wa-line").forEach(svg=>{
        const ratio=+svg.dataset.ratio;
        let h=Math.min(maxH,w/ratio);
        svg.style.width=(h*ratio)+"px";
        svg.style.height=h+"px";
      });
    });
  }
  function all(){
    document.querySelectorAll("[data-wa]").forEach(el=>{
      if(el.dataset.waSource===undefined)el.dataset.waSource=el.textContent.trim();
    });
  }
  window.WordArt9={render,fit,all};
})();
