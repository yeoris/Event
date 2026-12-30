/* 브랜드 커스터마이징 공용 모듈 — 슬롯·크레인·관리 화면이 같이 씀.
   저장: localStorage('luckyDrawBrand') — 같은 기기·브라우저에서는 화면 전환/재접속해도 유지, 다른 탭은 storage 이벤트로 즉시 반영. */
(function(){
  const KEY='luckyDrawBrand', DEFAULT='BRAND NAME', MAXLEN=24;
  const B={DEFAULT,MAXLEN,
    get(){ try{ const v=(localStorage.getItem(KEY)||'').trim(); return v||DEFAULT; }catch(e){ return DEFAULT; } },
    raw(){ try{ return (localStorage.getItem(KEY)||''); }catch(e){ return ''; } },
    set(v){ v=String(v||'').replace(/\s+/g,' ').trim().slice(0,MAXLEN); try{ if(v) localStorage.setItem(KEY,v); else localStorage.removeItem(KEY); }catch(e){} B._ping(); return v||DEFAULT; },
    onChange(fn){ B._fns.push(fn); }, _fns:[], _ping(){ B._fns.forEach(f=>{try{f(B.get());}catch(e){}}); }
  };
  addEventListener('storage',e=>{ if(e.key===KEY||e.key===null) B._ping(); });
  /* 명패 위의 기존 글자를 가리는 '밑판 패치': 글자 좌우의 명패 픽셀을 행 단위로 읽어 가로 그라데이션으로 채움.
     (밑판만 있는 별도 PNG가 오면 이 패치는 쓰지 않고 그 이미지를 바로 그리면 됨) */
  B.makePatch=function(img,rect,sx0,sx1){
    const [x,y,w,h]=rect, c=document.createElement('canvas'); c.width=w; c.height=h; const k=c.getContext('2d');
    try{
      const s=document.createElement('canvas'); s.width=img.width; s.height=img.height; const sg=s.getContext('2d'); sg.drawImage(img,0,0);
      for(let r=0;r<h;r++){
        const a=sg.getImageData(sx0-3,y+r,6,1).data, b=sg.getImageData(sx1-3,y+r,6,1).data;
        const av=i=>{let t=0;for(let p=0;p<6;p++)t+=a[p*4+i];return t/6}, bv=i=>{let t=0;for(let p=0;p<6;p++)t+=b[p*4+i];return t/6};
        const gr=k.createLinearGradient(0,0,w,0); gr.addColorStop(0,`rgb(${av(0)|0},${av(1)|0},${av(2)|0})`); gr.addColorStop(1,`rgb(${bv(0)|0},${bv(1)|0},${bv(2)|0})`);
        k.fillStyle=gr; k.fillRect(0,r,w,1);
      }
    }catch(e){ k.fillStyle='#8a6f68'; k.fillRect(0,0,w,h); }
    return c;
  };
  /* 글자 레이어: g 는 좌표계가 이미 맞춰진 컨텍스트. cx,cy 중심, maxW 안에 자동 축소 */
  B.drawText=function(g,text,cx,cy,maxW,px,color){
    g.save(); g.textAlign='center'; g.textBaseline='middle';
    const fam='"Playfair Display","Cormorant Garamond",Georgia,"Times New Roman","Noto Serif KR","Batang",serif';
    let s=px; g.font=`700 ${s}px ${fam}`; if('letterSpacing' in g) g.letterSpacing=(s*.07)+'px';
    let w=g.measureText(text).width; if(w>maxW){ s=Math.max(px*.4,px*maxW/w); g.font=`700 ${s}px ${fam}`; if('letterSpacing' in g) g.letterSpacing=(s*.07)+'px'; }
    g.fillStyle='rgba(255,236,228,.55)'; g.fillText(text,cx,cy+1.2);          // 각인 느낌의 아래 하이라이트
    g.fillStyle=color||'#5f4640'; g.fillText(text,cx,cy);
    g.restore();
  };
  window.Brand=B;
})();
