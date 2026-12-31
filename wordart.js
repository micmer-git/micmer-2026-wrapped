(() => {
  const NS="http://www.w3.org/2000/svg";
  const styles={
    chrome:{font:'italic 900 150px "WA Serif", "Times New Roman", serif',shape:"arc",fill:[[0,"#ffffff"],[.18,"#bcecff"],[.43,"#318be8"],[.49,"#102c89"],[.53,"#ffffff"],[.7,"#a5dcff"],[1,"#1760c8"]],side:"#123579",deep:"#071b49",line:"#07142e",edge:"#e8faff",dx:.65,dy:1},
    fire:{font:'150px "WA Anton", Impact, sans-serif',shape:"inflate",fill:[[0,"#fffbd0"],[.18,"#fff34d"],[.43,"#ffb000"],[.72,"#ff5a00"],[1,"#d90000"]],side:"#a51d00",deep:"#5c0800",line:"#210b00",edge:"#fff2a6",dx:.85,dy:.85},
    gold:{font:'italic 900 150px "WA Serif", "Times New Roman", serif',shape:"arc",fill:[[0,"#fffbd1"],[.2,"#ffe95c"],[.45,"#f5b800"],[.5,"#a65d00"],[.56,"#fff5a0"],[.78,"#ffd52c"],[1,"#d88b00"]],side:"#9b5200",deep:"#4d2500",line:"#2b1600",edge:"#fff8cf",dx:0,dy:1.1},
    bubble:{font:'150px "WA Bubble", Barlow, sans-serif',shape:"wave",fill:[[0,"#ffffff"],[.16,"#ffc4ed"],[.4,"#ff6fc4"],[.72,"#ed299e"],[1,"#b41378"]],side:"#7d168d",deep:"#43085d",line:"#31073f",edge:"#ffffff",dx:.7,dy:.85},
    green:{font:'150px "WA Slab", Barlow, sans-serif',shape:"perspective",fill:[[0,"#efffb0"],[.25,"#b8f542"],[.5,"#5bd52c"],[.53,"#168f32"],[.78,"#39b83e"],[1,"#a5ef5a"]],side:"#075e32",deep:"#03351f",line:"#062515",edge:"#f0ffd0",dx:-.65,dy:.9},
    blue:{font:'150px "WA Anton", Impact, sans-serif',shape:"slant",fill:[[0,"#e5ffff"],[.18,"#7ff5ff"],[.48,"#00c8ed"],[.52,"#0067c7"],[.8,"#008ee8"],[1,"#0040a8"]],side:"#001f78",deep:"#001044",line:"#00102e",edge:"#ffffff",dx:.9,dy:.65},
    purple:{font:'150px "WA Slab", Barlow, sans-serif',shape:"down",fill:[[0,"#ffffff"],[.2,"#e4ccff"],[.48,"#ad77f2"],[.52,"#6523b5"],[.8,"#914de0"],[1,"#d5a6ff"]],side:"#43158c",deep:"#25084f",line:"#1b0638",edge:"#f5eaff",dx:.55,dy:1},
    red:{font:'150px "WA Slab", Barlow, sans-serif',shape:"wave",fill:[[0,"#fff2d6"],[.17,"#ffb18c"],[.46,"#ff3b24"],[.52,"#b80000"],[.75,"#ef311e"],[1,"#ff7754"]],side:"#7b0000",deep:"#3d0000",line:"#250000",edge:"#fff0d8",dx:.8,dy:.8},
    rainbow:{font:'150px "WA Anton", Impact, sans-serif',shape:"inflate",fill:[[0,"#ff3535"],[.18,"#ff9b00"],[.36,"#ffe928"],[.54,"#3ed34a"],[.72,"#00bde8"],[.86,"#3555e8"],[1,"#d43ad0"]],side:"#24246e",deep:"#11113d",line:"#10102c",edge:"#ffffff",dx:.6,dy:1}
  };
  const alias={black:null};
  const cv=(w,h)=>{const c=document.createElement("canvas");c.width=Math.max(1,Math.ceil(w));c.height=Math.max(1,Math.ceil(h));return c;};
  function tint(src,fill){
    const c=cv(src.width,src.height),x=c.getContext("2d");
    x.drawImage(src,0,0);x.globalCompositeOperation="source-in";x.fillStyle=fill;x.fillRect(0,0,c.width,c.height);return c;
  }
  function line(str,shape,palette){
    const st=styles[palette]||styles.gold;
    shape=shape||st.shape;
    const srcMeasure=cv(1,1).getContext("2d");
    srcMeasure.font=st.font;
    const m=srcMeasure.measureText(str);
    const left=Math.ceil(m.actualBoundingBoxLeft||0),right=Math.ceil(m.actualBoundingBoxRight||m.width);
    const asc=Math.ceil(m.actualBoundingBoxAscent||120),desc=Math.ceil(m.actualBoundingBoxDescent||10);
    const tw=left+right+8,th=asc+desc+8;
    const src=cv(tw,th),sc=src.getContext("2d");
    sc.font=st.font;sc.fillStyle="#000";sc.textBaseline="alphabetic";sc.fillText(str,left+4,asc+4);

    // Continuous envelope warp, as in the original WordArt gallery.
    const pad=34;
    const extra=shape==="inflate"?50:shape==="arc"||shape==="down"?55:shape==="wave"?52:40;
    const slant=shape==="slant"||shape==="inflate"?.12:0;
    const W=Math.ceil(tw+pad*2+slant*(th+60)),H=Math.ceil(th+extra+pad*2);
    const mask=cv(W,H),mc=mask.getContext("2d");
    for(let x=0;x<tw;x+=2){
      const sw=Math.min(2,tw-x),q=(x+sw/2)/tw*2-1;
      let y=pad+4,sy=1;
      if(shape==="arc"){y+=42*q*q;}
      else if(shape==="down"){y+=36*(1-q*q);}
      else if(shape==="wave"){y+=23+20*Math.sin(q*Math.PI*1.05);}
      else if(shape==="inflate"){sy=.79+.27*(1-q*q);y+= (1-sy)*th/2+39*(1-sy)/.27*.25;}
      else if(shape==="perspective"){sy=.78+.22*(q+1)/2;y+=30*(1-(q+1)/2)+(1-sy)*th*.25;}
      else if(shape==="slant"){y+=28*(1-(q+1)/2);}
      const dx=pad+x+(slant?slant*th*.55:0);
      mc.drawImage(src,x,0,sw,th,dx,y,sw+.65,th*sy);
    }
    let warped=mask;
    if(slant){
      warped=cv(W,H);const z=warped.getContext("2d");
      z.setTransform(1,0,-slant,1,slant*H/2,0);
      z.drawImage(mask,0,0);
    }

    // Dilate to create a uniform outer outline around the entire warped word.
    function dilate(input,r){
      const c=cv(W,H),x=c.getContext("2d");
      const n=24;
      for(let i=0;i<n;i++){const a=i/n*Math.PI*2;x.drawImage(input,Math.cos(a)*r,Math.sin(a)*r);}
      x.drawImage(input,0,0);return c;
    }
    const outer=dilate(warped,4.5);
    const out=cv(W,H),o=out.getContext("2d");
    const depth=15;
    const whole=cv(W,H),wc=whole.getContext("2d");
    for(let k=depth;k>=0;k--)wc.drawImage(outer,k*st.dx,k*st.dy);

    o.save();o.shadowColor="rgba(0,0,0,.42)";o.shadowBlur=3;o.shadowOffsetX=7;o.shadowOffsetY=8;
    o.drawImage(tint(whole,st.deep),0,0);o.restore();
    const side=tint(outer,st.side),deep=tint(outer,st.deep);
    o.drawImage(deep,st.dx*depth,st.dy*depth);
    // Draw the dark backing extrusion first, then the colored inner faces.
    for(let k=depth-1;k>0;k--)o.drawImage(deep,k*st.dx,k*st.dy);
    const inner=tint(dilate(warped,1.7),st.side);
    for(let k=depth-3;k>0;k--)o.drawImage(inner,k*st.dx,k*st.dy);
    o.drawImage(tint(outer,st.line),0,0);
    o.drawImage(tint(dilate(warped,1.8),st.edge),0,0);

    const grad=o.createLinearGradient(0,pad,0,H-pad);
    st.fill.forEach(([p,c])=>grad.addColorStop(p,c));
    o.drawImage(tint(warped,grad),0,0);

    // Crop transparent margins while keeping room for the shadow.
    const img=o.getImageData(0,0,W,H).data;
    let x0=W,y0=H,x1=0,y1=0;
    for(let y=0;y<H;y++)for(let x=0;x<W;x++){
      if(img[(y*W+x)*4+3]>8){if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;}
    }
    x0=Math.max(0,x0-3);y0=Math.max(0,y0-3);x1=Math.min(W-1,x1+12);y1=Math.min(H-1,y1+12);
    const cw=x1-x0+1,ch=y1-y0+1,crop=cv(cw,ch);
    crop.getContext("2d").drawImage(out,x0,y0,cw,ch,0,0,cw,ch);

    const svg=document.createElementNS(NS,"svg");
    svg.setAttribute("viewBox","0 0 "+cw+" "+ch);
    svg.setAttribute("class","wa-line");svg.setAttribute("aria-hidden","true");svg.setAttribute("focusable","false");
    const image=document.createElementNS(NS,"image");
    image.setAttribute("width",cw);image.setAttribute("height",ch);
    image.setAttribute("href",crop.toDataURL("image/png"));
    // Insert decoded image before the page declares itself ready.
    svg.appendChild(image);
    svg.style.aspectRatio=cw+" / "+ch;
    svg.dataset.ratio=String(cw/ch);
    const decoder=new Image();decoder.src=crop.toDataURL("image/png");
    pending.push(decoder.decode().catch(()=>{}));
    return svg;
  }
  let pending=[];
  function render(el,lines,shape,palette){
    if(!el)return;
    const arr=Array.isArray(lines)?lines:[lines];
    el.replaceChildren();el.classList.add("wordart");el.setAttribute("aria-label",arr.map(s=>Array.isArray(s)?s[0]:s).join(" "));
    arr.forEach((s,i)=>{
      if(Array.isArray(s))el.appendChild(line(s[0],s[1],s[2]));
      else el.appendChild(line(s,shape,palette));
    });
  }
  function fit(){
    document.querySelectorAll(".wordart").forEach(el=>{
      const maxH=parseFloat(getComputedStyle(el).getPropertyValue("--wa-h"))||58;
      const w=el.clientWidth;if(!w)return;
      el.querySelectorAll(".wa-line").forEach(svg=>{
        const ratio=+svg.dataset.ratio,h=Math.min(maxH,w/ratio);
        svg.style.width=(h*ratio)+"px";svg.style.height=h+"px";
      });
    });
  }
  function all(){}
  const fonts=['italic 900 150px "WA Serif"','150px "WA Anton"','150px "WA Bubble"','150px "WA Slab"'];
  window.WordArt9={render,fit,all,load:()=>Promise.all(fonts.map(f=>document.fonts.load(f))),ready:()=>Promise.all(pending)};
})();
