(() => {
 'use strict';
 // Abertura animada. Mesma lógica de dispensa da versão aprovada (clique, toque, rolagem, teclado,
 // fallback de carregamento, movimento reduzido, restauração de rolagem e foco).
 // A cena é desenhada num canvas na resolução real da tela, a partir das imagens originais,
 // para que o zoom da câmera não perca nitidez.
 const welcome=document.getElementById('welcome');
 if(!welcome)return;
 const main=document.querySelector('main');
 const enter=welcome.querySelector('button');
 const canvas=welcome.querySelector('canvas');
 const ctx=canvas.getContext('2d');
 const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;

 // Linha do tempo (segundos)
 const WALK=2.0;            // casal e cachorras caminhando para o portal (leve recuo da câmera)
 const CAM_START=1.45, CAM_DUR=2.25; // voo da câmera para a frente
 const DOOR_START=CAM_START+.32*CAM_DUR, DOOR_DUR=.77; // portas abrindo
 const FADE=reduce?200:700;
 const AUTO=reduce?1.2:CAM_START+CAM_DUR-FADE/1000; // o esmaecimento termina junto com o movimento

 const controller=new AbortController();
 const signal=controller.signal;
 let closing=false,startY=null,loadTimeout,autoTimeout,raf=0,t0=0,W=0,H=0,dpr=1;
 const previousOverflow=document.body.style.overflow;
 const previousInert=main?.inert;
 const img=Object.fromEntries([...welcome.querySelectorAll('img[data-k]')].map(i=>[i.dataset.k,i]));

 function finish(){
  clearTimeout(loadTimeout);clearTimeout(autoTimeout);cancelAnimationFrame(raf);
  controller.abort();welcome.remove();
  document.documentElement.classList.remove('welcome-active');
  document.body.style.overflow=previousOverflow;
  if(main){main.inert=previousInert;main.setAttribute('tabindex','-1');main.focus({preventScroll:true});}
  if(header)header.inert=false;
  document.dispatchEvent(new CustomEvent('welcome:done'));
 }
 function dismiss(){
  if(closing)return;closing=true;
  welcome.classList.add('leaving');
  setTimeout(finish,FADE);
 }

 // ---------- utilidades ----------
 const clamp=v=>Math.max(0,Math.min(1,v));
 const lin=(a,b,v)=>clamp((v-a)/(b-a));
 function bezier(x1,y1,x2,y2){
  return t=>{let lo=0,hi=1,s=.5;for(let i=0;i<40;i++){s=(lo+hi)/2;const x=3*(1-s)*(1-s)*s*x1+3*(1-s)*s*s*x2+s*s*s;if(x<t)lo=s;else hi=s;}
   return 3*(1-s)*(1-s)*s*y1+3*(1-s)*s*s*y2+s*s*s;};
 }
 const camEase=bezier(.55,0,.22,1), inOut=bezier(.45,0,.25,1), outEase=bezier(.2,.6,.35,1);
 const ZEND=.96;
 const VP_Y=.6;            // altura do horizonte na tela (dentro da abertura das portas)
 // A capela usada aqui é assets/welcome/chapel-hd.webp: a chapel.png (com o piso e o tapete estendidos)
 // combinada com a grande_capela.png para ter mais resolução no zoom. Se a chapel.png for editada de
 // novo, a chapel-hd.webp e a chapel-floor.webp precisam ser geradas outra vez a partir dela.
 // Medidas na ilustração da capela (chapel.png, em pixels da largura de 2048):
 const CH_VPX=1029.3, CH_VPY=439.6; // ponto de fuga do tapete
 const CH_FLOOR_EDGE=477.3;         // borda do fundo do piso, atrás do arco
 const CH_CUT=752;                  // abaixo daqui a ilustração esmaece para o creme; a camada da capela
                                    // continua com chapel-floor.webp (piso estendido em perspectiva)
 const FOREST_AT_FLOOR=.80; // linha da floresta onde terminam as plantas; abaixo dela a ilustração é lisa
 // Profundidade de cada plano: escala = D/(D-z). Quanto menor D, mais perto da câmera.
 const DEPTH={sky:12,forest:5,chapel:2.33,front:1,near:.6};
 const SOL_RATIO=.865; // raiz da razão entre as áreas ocupadas pelas cachorras nas ilustrações

 function resize(){
  dpr=Math.min(window.devicePixelRatio||1,2);
  W=canvas.clientWidth;H=canvas.clientHeight;
  canvas.width=Math.round(W*dpr);canvas.height=Math.round(H*dpr);
  ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
 }
 function layer(s,ox,oy){ctx.setTransform(dpr*s,0,0,dpr*s,dpr*(ox-ox*s),dpr*(oy-oy*s));}

 // Porta girando para dentro com perspectiva (equivalente ao rotateY + perspective:700px da versão aprovada).
 function door(im,x0,y0,dw,dh,hingeLeft,angle){
  const lw=dw*.502,P=700,cx=x0+dw/2,cy=y0+dh/2,N=28,sw=im.naturalWidth,sh=im.naturalHeight;
  const c=Math.cos(angle),s=Math.sin(angle);
  const proj=u=>{const f=P/(P+u*s);const x=hingeLeft?x0+u*c:x0+dw-u*c;return{X:cx+(x-cx)*f,f};};
  for(let i=0;i<N;i++){
   const a=proj(lw*i/N),b=proj(lw*(i+1)/N),f=(a.f+b.f)/2;
   const left=Math.min(a.X,b.X),w=Math.abs(b.X-a.X)+.6;
   const col=hingeLeft?i:N-1-i;
   ctx.drawImage(im,sw*col/N,0,sw/N,sh,left-.3,cy+(y0-cy)*f,w,dh*f);
  }
 }

 function draw(t){
  const p=clamp((t-CAM_START)/CAM_DUR),z=ZEND*camEase(p);
  const sc=k=>DEPTH[k]/(DEPTH[k]-z);
  ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,canvas.width,canvas.height);

  // Geometria. Um único ponto de fuga (horizonte) para céu, floresta, capela, portal e câmera:
  // é o ponto onde o tapete da capela converge, posicionado dentro da abertura das portas.
  const pw=H*1.4,ph=pw*img.portal.naturalHeight/img.portal.naturalWidth,portalBottom=H*.8,portalX=W/2-pw/2,portalTop=portalBottom-ph;
  const vpx=W/2,vpy=H*VP_Y;
  const cw=Math.max(W,H*1.778),k=cw/2048,chLeft=vpx-CH_VPX*k,chTop=vpy-CH_VPY*k;
  const ch=img.chapel,S=ch.naturalWidth/2048;

  // Céu
  layer(sc('sky'),vpx,vpy);
  {const bx=-.04*W,by=-.04*H,bw=1.08*W,bh=1.08*H,r=Math.max(bw/2048,bh/864),iw=2048*r,ih=864*r;
   ctx.drawImage(img.sky,bx+(bw-iw)/2,by+(bh-ih)/2,iw,ih);}
  // Floresta: posicionada para que, no quadro final, as plantas terminem exatamente na borda do piso
  // da capela; a faixa lisa da parte de baixo da ilustração fica escondida atrás do piso.
  layer(sc('forest'),vpx,vpy);
  {const fw=Math.max(W,2*H)*1.06,fh=fw*1029/2048;
   const endScale=n=>DEPTH[n]/(DEPTH[n]-ZEND);
   const floorBelowVp=(CH_FLOOR_EDGE-CH_VPY)*k*endScale('chapel')/endScale('forest');
   ctx.drawImage(img.forest,W/2-fw/2,vpy+floorBelowVp-FOREST_AT_FLOOR*fh,fw,fh);}
  // Capela (interior). O piso continua para a frente com a extensão em perspectiva,
  // para nunca aparecer um vão quando o chão da frente se afasta mais rápido.
  layer(sc('chapel'),vpx,vpy);
  ctx.drawImage(img.floor,chLeft,chTop+CH_CUT*k,cw,img.floor.naturalHeight*k);
  ctx.drawImage(ch,0,0,ch.naturalWidth,CH_CUT*S,chLeft,chTop,cw,CH_CUT*k);
  // Portal, portas e o chão da frente (a mesma ilustração, recortada a partir da base do portal,
  // com o esmaecimento para o creme). Na composição inicial as duas cópias coincidem pixel a pixel.
  const sf=Math.min(sc('front'),12),af=1-lin(6,10.5,sf);
  if(af>0){
   layer(sf,vpx,vpy);ctx.globalAlpha=af;
   ctx.save();ctx.beginPath();ctx.rect(chLeft-W,portalBottom,cw+2*W,H*2);ctx.clip();
   ctx.drawImage(ch,chLeft,chTop,cw,ch.naturalHeight/S*k);
   ctx.restore();
   // abertura das portas: medida na ilustração (topo na linha 452 de 903, ou seja, a partir do topo da imagem)
   const doorTop=452.4*pw/img.portal.naturalWidth;
   const dx=portalX+pw*.4215,dy=portalTop+doorTop,dw=pw*.1565,dh=portalBottom-dy;
   const ang=83*Math.PI/180*inOut(clamp((t-DOOR_START)/DOOR_DUR));
   ctx.save();ctx.beginPath();ctx.rect(dx,dy,dw,dh);ctx.clip();
   door(img.doorL,dx,dy,dw,dh,true,ang);door(img.doorR,dx,dy,dw,dh,false,ang);
   ctx.restore();
   ctx.drawImage(img.portal,portalX,portalTop,pw,ph);
   ctx.globalAlpha=1;
  }
  // Casal e cachorras: caminham alguns passos em direção ao portal; depois a câmera passa por cima deles
  const sn=Math.min(sc('near'),6),an=1-lin(1.9,3,sn);
  if(an>0){
   layer(sn,W/2,H*.22);
   const e=outEase(clamp(t/WALK)),walking=t<WALK+.4;
   const k=1.14-.14*e,feetY=H*.87,dyWalk=H*.045*(1-e);
   const bob=walking?-Math.abs(Math.sin(t*Math.PI/.55))*H*.004:0;
   ctx.transform(k,0,0,k,W/2-W/2*k,feetY-feetY*k+dyWalk);
   ctx.globalAlpha=an;
   const blur=6*lin(1.3,3,sn);
   if(blur>.2)ctx.filter=`blur(${(blur*dpr).toFixed(2)}px)`;
   // cachorras
   // Tamanhos: a Vênus define o tamanho; a Sol usa SOL_RATIO para parecer do mesmo tamanho
   // (a ilustração da Sol ocupa mais área da imagem que a da Vênus).
   const mobile=W<=600,vw=mobile?Math.min(W*.243,H*.178):H*.21,sw=vw*SOL_RATIO,db=mobile?H*.10:H*.17;
   const inset=W*.07,gap=H*.156;
   const dogs=[[img.sol,mobile?inset:W/2-gap-sw,sw,0],[img.venus,mobile?W-vw-inset:W/2+gap,vw,.16]];
   ctx.shadowColor='rgba(9,46,58,.27)';ctx.shadowBlur=5*dpr*sn*k;ctx.shadowOffsetY=8*dpr*sn*k;
   for(const [im,x,dw,ph2] of dogs){
    const h=dw*im.naturalHeight/im.naturalWidth,bound=Math.sin(((t+ph2)/.36)*Math.PI*2);
    ctx.save();ctx.translate(x+dw/2,H-db);ctx.rotate(-.015*Math.max(0,bound));ctx.drawImage(im,-dw/2,-h-2.5*Math.max(0,bound),dw,h);ctx.restore();
   }
   ctx.shadowColor='transparent';ctx.shadowBlur=0;ctx.shadowOffsetY=0;
   // casal
   const chH=H*.39,chW=chH*962/1236;ctx.drawImage(img.couple,W/2-chW/2,feetY-chH+bob,chW,chH);
   ctx.filter='none';ctx.globalAlpha=1;
  }
 }
 function frame(now){
  if(!t0)t0=now;
  draw((now-t0)/1000);
  if(!closing||welcome.isConnected)raf=requestAnimationFrame(frame);
 }

 welcome.hidden=false;
 document.documentElement.classList.add('welcome-active');
 if(main)main.inert=true;
 const header=document.querySelector('[data-nav]');if(header)header.inert=true;
 welcome.addEventListener('click',dismiss,{signal});
 welcome.addEventListener('wheel',event=>{event.preventDefault();if(Math.abs(event.deltaY)>3)dismiss();},{passive:false,signal});
 welcome.addEventListener('touchstart',event=>{startY=event.touches[0]?.clientY;},{passive:true,signal});
 welcome.addEventListener('touchmove',event=>{event.preventDefault();if(startY!==null&&Math.abs(event.touches[0].clientY-startY)>12)dismiss();},{passive:false,signal});
 document.addEventListener('keydown',event=>{
  if(['Escape','Enter',' ','ArrowDown','PageDown'].includes(event.key)){event.preventDefault();dismiss();}
  if(event.key==='Tab'){event.preventDefault();enter.focus();}
 },{signal});
 window.addEventListener('resize',()=>{resize();if(reduce)draw(WALK+1e-3);},{signal});
 loadTimeout=setTimeout(dismiss,15000);
 Promise.all(Object.values(img).map(i=>i.decode())).then(()=>{
  clearTimeout(loadTimeout);if(closing)return;
  resize();
  welcome.classList.add('playing');
  if(reduce)draw(WALK+1e-3);else raf=requestAnimationFrame(frame);
  autoTimeout=setTimeout(dismiss,AUTO*1000);
 }).catch(dismiss);
})();
