/* Emberwatch Hunt original boss rigs. Ground-anchored, left-facing; no external assets. */
(() => {
  'use strict';
  const PI = Math.PI, tau = PI * 2;
  const bound = (x,a=0,b=1) => Math.max(a,Math.min(b,x));
  const mix = (a,b,n) => a+(b-a)*n;
  const ease = n => n*n*(3-2*n);
  const rand = x => {const k=Math.sin(x*12.9898+20.179)*43758.5453;return k-Math.floor(k);};
  function drawBeast(g,{id,x,y,scale=1,time=0,pose='idle',parts=[],progress=null,reduced=false,onAnchor}={}) {
    if(!g||!['briar','bell'].includes(id)||![x,y,scale,time].every(Number.isFinite)||scale<=0)return false;
    const broken = new Set(Array.isArray(parts)?parts:[]), briar=id==='briar';
    const t = time, p = Number.isFinite(progress)?bound(progress):pose==='fallen'?1:(Math.abs(t)%(pose==='cast'?1.33:.62))/(pose==='cast'?1.33:.62);
    const low=reduced?.38:1, idle=reduced?0:Math.sin(t*(briar?2.3:1.75)), cast=pose==='cast'?ease(p):0;
    const snap=pose==='strike'?Math.sin(PI*p):0, flinch=pose==='hurt'?1-ease(p):0, fallen=pose==='fallen'?ease(p):0;
    const mark=(id,x,y)=>{
      if(typeof onAnchor!=='function')return;
      const m=g.getTransform();onAnchor(id,{x:m.a*x+m.c*y+m.e,y:m.b*x+m.d*y+m.f});
    };
    const G=(x0,y0,x1,y1,stops)=>{const q=g.createLinearGradient(x0,y0,x1,y1);stops.forEach(v=>q.addColorStop(...v));return q;};
    function ink(a,fill,edge='#151c1a',w=2){g.beginPath();g.moveTo(a[0],a[1]);for(let i=2;i<a.length;i+=2)g.lineTo(a[i],a[i+1]);g.closePath();if(fill){g.fillStyle=fill;g.fill();}if(edge){g.strokeStyle=edge;g.lineWidth=w;g.stroke();}}
    function line(a,c,w=1){g.beginPath();g.moveTo(a[0],a[1]);for(let i=2;i<a.length;i+=2)g.lineTo(a[i],a[i+1]);g.strokeStyle=c;g.lineWidth=w;g.stroke();}
    function blob(a,c,fill,edge='#151c1a',w=2){g.beginPath();g.moveTo(...a);for(const q of c)g.bezierCurveTo(...q);g.closePath();g.fillStyle=fill;g.fill();if(edge){g.strokeStyle=edge;g.lineWidth=w;g.stroke();}}
    function oval(x,y,rx,ry,fill){g.beginPath();g.ellipse(x,y,rx,ry,0,0,tau);g.fillStyle=fill;g.fill();}
    function light(x,y,r,clr,alpha){if(alpha<=0)return;g.save();g.globalAlpha*=bound(alpha);const q=g.createRadialGradient(x,y,0,x,y,r);q.addColorStop(0,clr+'dc');q.addColorStop(.32,clr+'61');q.addColorStop(1,clr+'00');g.fillStyle=q;g.fillRect(x-r,y-r,2*r,2*r);g.restore();}
    function flecks(x,y,w,h,seed,a='#acac806c',b='#181b17b3',n=24){
      g.save();g.clip();
      for(let i=0;i<n;i++){const k=seed*37+i*13,px=x+rand(k)*w,py=y+rand(k+1)*h,l=.8+rand(k+2)*4.6;
        ink([px,py,px+l,py-1-rand(k+3)*1.5,px+l*.88,py+1.2,px+l*.22,py+1.7],i%3?a:b,null);
      }
      g.restore();
    }
    function layered(a,c,x1,y1,x2,y2,stops,seed,tex1,tex2){blob(a,c,G(x1,y1,x2,y2,stops));flecks(Math.min(x1,x2)-8,Math.min(y1,y2)-9,Math.abs(x1-x2)+16,Math.abs(y1-y2)+18,seed,tex1,tex2);}
    function slash(cx,cy,r,ang,color,width){g.beginPath();g.ellipse(cx,cy,r,r*.55,ang,-1.9,.45);g.strokeStyle=color;g.lineWidth=width;g.stroke();}
    function groundClaw(xx,yy,sz,near,pal){
      ink([xx-13*sz,yy-8*sz,xx-7*sz,yy-15*sz,xx+10*sz,yy-13*sz,xx+17*sz,yy-2*sz,xx+12*sz,yy+1,xx-17*sz,yy+1],near?pal[0]:pal[1]);
      for(let i=0;i<3;i++){const a=xx+(i*7-10)*sz;ink([a,yy-6*sz,a-4*sz,yy,a+4*sz,yy,a+6*sz,yy-5*sz],near?pal[2]:pal[3],'#242921',.8);}
    }
    const settle=(cast*13+flinch*7-snap*7+fallen*51)*low, recoil=(-snap*22+flinch*10)*low;
    g.save();g.translate(x,y);g.scale(scale,scale);g.lineCap='round';g.lineJoin='round';
    const shade=briar?112:111;oval(10,4,shade,8.5,'#080d0c8f');oval(4,-1,shade*.78,5.5,'#101614bb');
    if(cast>.06){
      const l=briar?'#9ab85f':'#eb9d5d';
      g.save();g.globalAlpha*=Math.min(.54,cast*.64)*(reduced?.73:1);
      g.setLineDash([6,7]);g.beginPath();g.ellipse(-30,1,105+cast*13,11+cast*3,0,0,tau);g.strokeStyle=l;g.lineWidth=1.4;g.stroke();g.setLineDash([]);g.restore();
    }
    if(fallen>.12){g.globalAlpha*=1-fallen*.62;g.translate(-10*fallen,-2);g.rotate(-.105*fallen);g.scale(1.06,.99-fallen*.37);}
    const armorT = ['#647149','#45523a','#282f24','#3c4330','#1f2922'];
    const bronzeT = ['#b88b58','#89734b','#584b32','#67533d','#2c3327'];
    const footT = briar?['#4a513b','#2e3d32','#a19770','#777657']:['#5c5038','#393d33','#c5a77f','#8f7e59'];
    const ribs = briar?armorT:bronzeT;
    const armX = (snap*20-cast*8)*low;
    const leg = (hipX,hipY,kneeX,kneeY,fx,near,weight) => {
      const kx=kneeX+armX*weight,ky=kneeY+settle*.39;
      const lo=near?ribs[1]:ribs[4],sh=near?ribs[0]:ribs[2];
      ink([hipX-15,hipY-5,hipX+16,hipY-7,kx+12,ky-9,kx+10,ky+8,fx+11,-20,fx+8,-5,fx-14,-7,fx-12,-21,kx-13,ky+5,kx-17,ky-9],G(hipX,hipY,fx,-5,[[0,sh],[.34,lo],[.62,ribs[3]],[1,lo]]),'#1b221d');
      flecks(Math.min(hipX,kx,fx)-14,hipY,Math.max(hipX,kx,fx)-Math.min(hipX,kx,fx)+28,-hipY,near?13:4,near?'#ddd09565':'#b9a57440','#121c1a9a',14);
      if(near){
        for(let i=0;i<3;i++){const a=mix(kx,fx,i*.28),b=mix(ky,-13,i*.25);line([a-7,b,a+5,b+4,a+9,b+2],'#20261e',2.4);line([a-6,b-1,a+5,b+2],'#ad946968',.8);}
        line([hipX+3,hipY-1,kx-6,ky-9,kx-8,ky,fx-8,-15],'#c3b38780',1.14);
      }
      groundClaw(fx,-1,.81,near,footT);
    };
    if(briar) {
      const bd = '#233027', wood = '#8e784e', edge = '#111b18';
      const bodyStops=[[0,'#929470'],[.17,'#666f4f'],[.39,'#4b5540'],[.61,'#303d32'],[1,'#1d2a25']];
      leg(53,-63+settle,64,-36,76,false,-.25);leg(-44,-77+settle,-35,-43,-44,false,.45);
      g.save();g.translate(recoil,settle);
      // Broad neck into a heavy forward shoulder; back rises in thorn ridges.
      layered([-76,-69],[[-98,-90,-78,-124,-57,-127],[-34,-133,-11,-122,8,-111],[26,-109,53,-119,80,-105],[106,-98,108,-67,92,-51],[81,-36,44,-36,19,-48],[0,-55,-11,-45,-33,-49],[-47,-53,-62,-52,-76,-69]],-73,-128,91,-43,bodyStops,9,'#b4a98969','#1b2422c0');
      mark('body',28,-66);mark('plate',-37,-119);
      // Bark bonds form divided blade-like plates instead of flat surface banding.
      const segments=[[-51,-126,26,35],[-18,-120,35,20],[17,-118,37,21],[55,-114,37,23],[79,-99,26,22]];
      for(const [i,[a,b,w,h]] of segments.entries()){
        const damaged=broken.has('plate')&&i===0;
        if(damaged){
          ink([a-5,b+12,a+9,b+4,a+11,b+17,a+19,b+20,a+7,b+36,a-8,b+29],G(a,b,a+8,b+39,[[0,'#624735'],[.4,'#9c5d48'],[1,'#3a2925']]),edge);
          line([a+3,b+12,a-1,b+23,a+4,b+32],'#d19b708f',1.4);continue;
        }
        const u=a+w, v=b+h;
        const q=[a,b+7,a+6,b-1,a+w*.53,b-6,u-5,b+2,u,b+h*.45,u-7,v-2,a+11,v+3,a+3,v-2];
        ink(q,G(a,b,u,v,[[0,'#858c63'],[.21,'#666c49'],[.58,'#424c35'],[.78,'#2d3a2c'],[1,'#222b22']]),edge);
        flecks(a,b-4,w,h+5,11+i,'#baa7747c','#142018a7',21);
        line([a+3,b+8,a+11,b+3,a+w*.47,b-2,u-8,b+4],i<3?'#bcad7891':'#89996e91',1.65);
        for(let j=1;j<=3;j++){const l=a+j*w*.21;line([l,b+6,l+5,b+12,l+2,v-1],j%2?'#272b23':'#9f966163',.8+j*.2);}
      }
      const spike=[[-66,-115,-81,-138,-55,-124],[-43,-124,-48,-146,-24,-129],[-7,-116,-4,-135,10,-116],[26,-115,39,-133,44,-112],[59,-110,75,-125,77,-104],[80,-101,102,-111,94,-93]];
      for(const [i,a] of spike.entries()){
        if(i===1&&broken.has('plate'))continue;
        ink(a,G(a[2],a[3],a[0],a[1],[[0,'#bcb18b'],[.32,'#7e8055'],[1,'#303c2c']]),edge,1.6);
      }
      for(let i=0;i<6;i++){const a=-39+i*22,b=-77+(i%3)*6;line([a-8,b+7,a-2,b,a+7,b-2],'#c2b5865e',1.09);}
      g.save();g.translate(91,-68);g.rotate(idle*.10*low+cast*.23);
      blob([0,0],[[9,-5,15,-11,24,-12],[37,-21,46,-16,51,-11],[42,-11,33,-7,28,1],[20,9,8,13,0,0]],G(12,-16,21,9,[[0,'#66714f'],[1,'#293b2f']]),edge);
      ink([41,-12,55,-18,54,-10,59,-7,43,-6],'#7b7a56',edge);g.restore();
      g.restore();
      leg(53,-73+settle,78,-45,85,true,-.22);leg(-44,-83+settle,-58,-45,-69,true,.78);
      g.save();g.translate(-65+recoil,-104+settle);g.rotate((cast*.24-snap*.38+flinch*.22+idle*.035)*low);
      mark('crown',17,-38);
      // Antler-crown silhouette is separate from the skull and breaks at visible stumps.
      for(const far of [true,false]){
        g.save();if(far){g.translate(17,4);g.scale(.86,.93);g.globalAlpha*=.78;}
        const a=broken.has('crown')?[-4,-8,0,-23,-4,-30,-10,-26,-12,-17,-21,-17,-17,-8,-6,-3]:
          [-4,-8,3,-22,21,-36,19,-54,27,-62,28,-49,41,-50,51,-64,50,-50,41,-40,31,-42,25,-28,19,-17,8,-6,-4,-3,-10,0,-20,-15,-24,-26,-28,-31,-21,-31,-15,-21,-12,-17];
        ink(a,G(-20,-56,33,-6,[[0,'#d6c392'],[.16,'#a89163'],[.45,wood],[.64,'#60563d'],[1,'#433c2d']]),'#292c22',1.7);flecks(-28,-61,87,56,far?8:5,'#dac08a91','#3e352787',22);
        line(broken.has('crown')?[-9,-28,-11,-22,-7,-18]:[-1,-13,6,-25,20,-37,21,-47,25,-58],'#c2b081a6',1.2);
        if(!broken.has('crown')){line([29,-43,40,-44,48,-53],'#dfc78cac',1.1);line([-19,-26,-17,-21,-14,-19],'#ac9a70',1);}
        g.restore();
      }
      layered([-61,0],[[-62,-17,-37,-22,-22,-21],[-15,-28,5,-20,14,-13],[24,-2,12,17,0,23],[-18,24,-27,20,-38,17],[-52,15,-58,12,-61,0]],-55,-17,10,23,[[0,'#a59267'],[.23,'#6a674b'],[.45,'#505442'],[.67,'#343d30'],[1,bd]],18,'#d1bc8d84','#1726208c');
      blob([-57,11],[[-45,15,-39,16,-31,12],[-16,9,-5,12,3,10],[-3,19,-18,23,-33,21],[-45,23,-52,24,-57,11]],'#303628','#181d18',1.36);
      line([-54,12,-43,15,-31,12,-18,12,-12,10],'#ac977588',1.2);
      for(let i=0;i<5;i++)ink([-47+i*6,13,-44+i*6,13,-43+i*6,17],'#cab593','#3d392d',.56);
      ink([-40,-8,-34,-13,-20,-14,-30,-5,-39,-4],'#1f2721',edge,1);
      light(-32,-8,17,'#d3d084',.29+cast*.53);line([-37,-8,-30,-9,-28,-10],flinch>.48?'#fbefb1':'#d8d286',2.35);
      line([-52,-1,-57,-3,-56,3],'#394534',2.1);line([-52,-10,-42,-14,-36,-13],'#c4aa7e91',1.14);
      g.restore();
    } else {
      const wingBroken=broken.has('wing'), crestBroken=broken.has('crest');
      const wingTurn=(idle*.07-cast*.43+snap*.51+flinch*.21+fallen*.1)*low;
      function wing(near){
        g.save();g.translate((near?30:52)+recoil,(near?-83:-81)+settle);
        g.rotate(wingTurn+(near?0:.22));
        if(!near){g.scale(.81,.87);g.globalAlpha*=.62;}
        if(near)mark('wing',59,-38);
        const tip=wingBroken?60:108;
        const skin=G(-16,-53,tip,35,[[0,'#bca475'],[.22,'#775b45'],[.46,'#634c42'],[.68,'#423e37'],[.84,'#383d33'],[1,'#222b24']]);
        blob([-9,-2],[[0,-22,4,-44,19,-63],[33,-75,46,-62,60,-55],[77,-45,91,-37,tip,-31],[tip-14,-26,tip-26,-14,tip-27,7],[tip-37,-7,tip-47,-4,tip-48,22],[tip-57,10,tip-63,15,tip-69,37],[tip-78,22,tip-90,28,tip-94,35],[-1,15,-2,5,-9,-2]],skin,'#1b231d',2.15);
        flecks(-10,-66,tip+15,109,near?23:24,'#bd9c7063','#261f1a89',38);
        const alt=wingBroken?[[23,-39,40,-32,tip-27,7],[14,-24,18,-9,tip-48,22]]:
          [[25,-57,78,-44,tip,-31],[26,-53,63,-27,tip-27,7],[16,-36,49,-9,tip-48,22],[9,-24,24,7,tip-69,37]];
        for(const [i,a] of alt.entries()){
          line([-3,5,...a],'#2b2a22',i===0?4.6:3.4);line([-1,3,...a],'#be9e7099',i===0?1.76:1.10);
          line([a[0]+3,a[1]+2,a[2]+1,a[3]+2],'#dfb9874f',.84);
        }
        if(wingBroken){line([15,-56,26,-60,40,-55,49,-43,60,-31,43,-26,45,-15],'#c789679e',1.45);}
        else{line([37,-61,53,-56,74,-47,97,-36],'#c8ab7e8c',1.45);}
        g.restore();
      }
      wing(false);leg(61,-56+settle,80,-32,90,false,-.1);leg(-41,-57+settle,-31,-31,-36,false,.15);
      g.save();g.translate(recoil,settle);
      layered([-77,-39],[[-94,-62,-68,-99,-35,-102],[-11,-119,23,-115,55,-97],[84,-95,103,-79,108,-56],[109,-37,80,-30,62,-28],[32,-38,19,-28,-12,-29],[-35,-21,-67,-26,-77,-39]],-64,-106,93,-30,[[0,'#aa8b57'],[.21,'#8a704a'],[.47,'#565541'],[.79,'#3d4638'],[1,'#272f26']],11,'#dfbc838a','#2a241ab3');
      mark('body',4,-53);
      // Chitin bands catch bronze highlights like overlapping old metal.
      for(let i=0;i<6;i++){
        const a=-44+i*22,b=-103+Math.abs(i-2)*5;
        const shape=[a-13,b+8,a+1,b-4,a+12,b+5,a+23,b+18,a+16,b+28,a+8,b+23,a-4,b+20];
        ink(shape,G(a,b,a+19,b+23,[[0,'#cab17b'],[.19,'#a88756'],[.37,'#7f714e'],[.61,'#57523c'],[1,'#342f23']]),'#28291d',1.4);
        flecks(a-13,b-4,35,35,26+i,'#d7bd888a','#362b20ad',16);
        line([a-11,b+7,a+1,b-2,a+11,b+6,a+21,b+17],'#e4bb7ea3',1.35);
      }
      g.save();g.translate(96,-53);g.rotate((idle*.094+cast*.23)*low);
      blob([-1,0],[[16,-2,37,8,51,1],[59,-6,51,-19,54,-28],[68,-15,64,2,59,7],[44,18,21,11,-1,0]],G(17,-22,25,9,[[0,'#b08d5f'],[.67,'#6b6041'],[1,'#3b4433']]),'#242d25',2);
      line([18,6,34,9,50,5,58,-5],'#ceb7878c',1.2);g.restore();
      g.restore();
      wing(true);leg(52,-57+settle,64,-34,76,true,-.27);leg(-37,-62+settle,-63,-36,-67,true,.48);
      g.save();g.translate(-55+recoil,-70+settle);g.rotate((cast*.175-snap*.29+flinch*.16)*low);
      mark('crest',-7,-65);
      // Bell crest can visibly fracture without moving the creature's jaw.
      if(!crestBroken){
        const bell=[-29,-30,-26,-47,-39,-72,-29,-90,-10,-96,13,-89,22,-69,13,-50,3,-37,1,-30];
        ink(bell,G(-33,-92,13,-30,[[0,'#f4d7a0'],[.14,'#aa875a'],[.33,'#c5a570'],[.46,'#775539'],[.68,'#a87c4f'],[.82,'#69472f'],[1,'#42382a']]),'#282820',2.15);
        flecks(-39,-93,60,68,7,'#e4be808f','#60462da4',34);
        const hinge=(idle*.07+cast*.13)*low;
        line([-37,-70,-23,-66,-7,-65,12,-67,21,-70],'#dcb47eac',2.1);line([-34,-66,-21,-60,-7,-60,9,-62,19,-67],'#3e3124',2.8);
        line([-20,-85,-15,-78,-19,-71],'#dfbb84c6',1.4);line([5,-87,4,-80,10,-73],'#ead19bb6',1.08);
        oval(-9+hinge,-56,6,5,'#493b2a');oval(-9+hinge,-56,2.7,2.3,'#e4ad73');
      } else {
        ink([-28,-33,-27,-52,-34,-65,-20,-62,-16,-51,-6,-58,3,-53,12,-56,6,-35],G(-29,-63,2,-30,[[0,'#bd895a'],[.46,'#795237'],[1,'#51442e']]),'#302820',2);
        line([-34,-65,-20,-62,-16,-51,-6,-58,3,-53,12,-56],'#d7a270',1.6);
      }
      layered([-66,-10],[[-63,-31,-35,-43,-17,-43],[1,-47,16,-35,19,-21],[25,-3,7,18,-15,20],[-33,21,-64,17,-68,7],[-72,1,-70,-4,-66,-10]],-62,-41,12,23,[[0,'#ae925e'],[.21,'#8a754d'],[.49,'#5a5740'],[.81,'#343c32'],[1,'#262e24']],22,'#cbaf7c91','#292a1fb1');
      const jawDrop=snap*9*low-cast*2*low;
      blob([-65,2],[[-59,3,-45,0,-35,0],[-25,-2,-13,-1,-6,-3],[-19,13+jawDrop,-29,22+jawDrop,-52,17+jawDrop],[-60,15+jawDrop,-67,7,-65,2]],'#212b27','#212820',1.4);
      line([-62,3,-47,5,-28,3,-15,0],'#d3b27e8a',1.4);
      for(let i=0;i<5;i++){const u=-58+i*8;ink([u,4,u+5,4,u+2,10+(i%2)*2],i%2?'#af9872':'#c8ae82','#403c2d',.65);}
      ink([-42,-16,-31,-24,-15,-23,-22,-14,-37,-13],'#222922','#232a20',1.6);
      light(-30,-17,21,'#e8975d',.30+cast*.48);line([-38,-16,-29,-17,-25,-19],'#f2ac71',2.1);
      line([-53,-15,-44,-21,-34,-24],'#c7a76f92',1.43);
      g.restore();
    }
    if(snap>.05){g.save();g.globalAlpha*=bound(snap*.65)*(reduced?.68:1);slash(-78,-37,77+(snap*24),-.19,briar?'#e8e39ba3':'#edb078bc',2.1);g.restore();}
    if(flinch>.26){g.save();g.globalAlpha*=flinch*.38;light(-55,-74,34,'#ffe6b6',.92);g.restore();}
    g.restore();
    return true;
  }
  window.drawBeast=drawBeast;
})();

/* Lanterncross Moon Gate. Independent, input-free stage decoration. */
(() => {
 'use strict';
 window.drawTownPortal = function drawTownPortal(g,{x,y,size=1,time=0,near=false,reduced=false}={}) {
   if(!g||![x,y,size,time].every(Number.isFinite)||size<=0)return false;
   const PI=Math.PI, tide=reduced?.50:.50+.39*Math.sin(time*1.85), warm=near?1:.71;
   const ink=(a,c,s='#182322',w=1.45)=>{
    g.beginPath();g.moveTo(a[0],a[1]);for(let i=2;i<a.length;i+=2)g.lineTo(a[i],a[i+1]);g.closePath();
    if(c){g.fillStyle=c;g.fill();}if(s){g.strokeStyle=s;g.lineWidth=w;g.stroke();}
   };
   function curve(a,c,w=1){g.beginPath();g.moveTo(a[0],a[1]);for(let i=2;i<a.length;i+=6)g.bezierCurveTo(...a.slice(i,i+6));g.strokeStyle=c;g.lineWidth=w;g.stroke();}
   function line(a,c,w=1){g.beginPath();g.moveTo(a[0],a[1]);for(let i=2;i<a.length;i+=2)g.lineTo(a[i],a[i+1]);g.strokeStyle=c;g.lineWidth=w;g.stroke();}
   function ellipse(x,y,a,b,c,s,w){g.beginPath();g.ellipse(x,y,a,b,0,0,PI*2);if(c){g.fillStyle=c;g.fill()}if(s){g.strokeStyle=s;g.lineWidth=w;g.stroke();}}
   const gradient=(x,y,a,b,stops)=>{const c=g.createLinearGradient(x,y,a,b);stops.forEach(v=>c.addColorStop(...v));return c;};
   function pool(x,y,rx,ry,stops){
    g.save();g.translate(x,y);g.scale(rx,ry);const a=g.createRadialGradient(0,0,0,0,0,1);stops.forEach(v=>a.addColorStop(...v));g.fillStyle=a;g.fillRect(-1,-1,2,2);g.restore();
   }
   function arch(half,top,base){
    g.beginPath();g.moveTo(-half,base);g.lineTo(-half,top+half*1.30);g.bezierCurveTo(-half,top+half*.84,-half*.44,top+half*.26,0,top);
    g.bezierCurveTo(half*.44,top+half*.26,half,top+half*.84,half,top+half*1.30);g.lineTo(half,base);g.closePath();
   }
   g.save();g.translate(x,y);g.scale(size,size);g.lineJoin='round';g.lineCap='round';
   ellipse(0,2,58,11,'#191c1bc8');ellipse(0,3,51,6,'#121d1fbb');
   pool(0,3,57,15,[[0,near?'#86dab7a7':'#4e9f80a0'],[.45,'#3f806a55'],[1,'#1e423900']]);
   ink([-50,4,-48,-2,-37,-10,39,-10,52,-3,53,2,43,7,-42,7],
    gradient(-38,-7,40,5,[[0,'#7a8175'],[.38,'#586d63'],[.58,'#455850'],[1,'#333f3d']]),'#192525',2);
   line([-46,1,-36,-5,38,-5,49,0],'#a7b09c88',1.12);
   // Chipped stone ribs at the base are intentionally architectural, not another smoky hunt effect.
   arch(41,-119,-6);g.fillStyle=gradient(-44,-99,43,-47,[[0,'#718681'],[.19,'#384c48'],[.47,'#65766a'],[.73,'#394d49'],[1,'#273a3b']]);g.fill();g.strokeStyle='#122725';g.lineWidth=2.9;g.stroke();
   for(const s of [-1,1]){
    const tile=(a,b,c)=>[s*a[0],a[1],s*b[0],b[1],s*c[0],c[1]];
    for(let i=0;i<5;i++){
     const py=-12-i*10, step=i===4?37:41;
     line([s*(step-2),py,s*(step-11),py+1,s*(step-13),py+4],'#172c29bf',1.48);
     line([s*(step-4),py-4,s*(step-9),py-5],'#b8bab078',.89);
     ink(tile([step-1,py-3],[step-5,py-8],[step-5,py-3]),i%2?'#9da79865':'#1e3c3689',null);
    }
    const ribs=[[39,-66,31,-67],[34,-79,28,-81],[26,-92,20,-94],[15,-105,11,-107]];
    for(const [a,b,c,d] of ribs){line([s*a,b,s*c,d,s*(c-2),d+3],'#202f2ebd',1.3);line([s*a,b-2,s*c,d-2],'#b7b8a285',.82);}
    curve([s*39,-60,s*39,-78,s*18,-103,0,-118],s<0?'#a0ae9c89':'#a5b7aa5c',1.1);
    line([s*38,-59,s*37,-11,s*43,-7],s<0?'#abb5a16f':'#8b9e9767',1.14);
   }
   arch(30,-103,-8);
   g.fillStyle=gradient(0,-102,0,-5,[[0,'#142c30'],[.26,'#163e3d'],[.47,'#265e55'],[.77,'#153b37'],[1,'#0e282d']]);g.fill();
   g.lineWidth=2;g.strokeStyle='#142829';g.stroke();
   g.save();g.clip();
   pool(0,-47,38,58,[[0,near?'#76c8a7a4':'#5aa08992'],[.48,'#397b729a'],[1,'#12262900']]);
   pool(0,-50,19+2*tide,34,[[0,'#9cdbb65c'],[.5,'#77bca340'],[1,'#285d5900']]);
   for(let i=0;i<6;i++){
    const yo=-90+i*14,sw=reduced?3:Math.sin(time*.68+i*1.45)*5, bend=(i%2?-1:1)*(5.7+tide*2);
    curve([-29,yo+1,-10,yo+bend+sw,6,yo-bend*.75+sw,29,yo+sw*.4],
      i%2?'#76bcaa5f':'#c0ddac65',i===3?1.26:.79);
   }
   // Moving single glints give the threshold life without a pulse or screenwide bloom.
   if(!reduced)for(let i=0;i<10;i++){
    const f=(time*(.14+i%3*.028)+i*.19)%1;
    const px=(i%2?-1:1)*((i*13)%23+1)+5*Math.sin(f*PI*1.35+i);
    const py=-18-f*77;
    const glow=.22+Math.sin(PI*f)*.48;
    g.save();g.globalAlpha*=glow*warm;ellipse(px,py,i%3?.95:1.55,i%3?.85:1.3,'#cae2b3');g.restore();
   }
   g.restore();
   arch(30,-103,-8);g.strokeStyle=near?'#a0dec39e':'#82b5a686';g.lineWidth=1.08;g.stroke();
   curve([-20,-79,-9,-90,-5,-94,0,-97],'#b8d2b68b',.95);
   // Inlaid lunar keystone, dents in the lips, and asymmetrical copper bells.
   ink([-9,-112,-6,-120,0,-125,7,-120,10,-113,5,-107,-4,-107],
     gradient(-6,-123,7,-106,[[0,'#a4c1b7'],[.39,'#6b9d89'],[.67,'#325d57'],[1,'#203e3d']]),'#203634',1.6);
   g.beginPath();g.arc(-.2,-116,4.1,-.95,2.95);g.quadraticCurveTo(1,-113,1.9,-119.4);g.closePath();g.fillStyle='#c9e0b5';g.fill();
   line([-8,-112,-4,-113,-3,-110],'#c7dac17e',.86);
   for(const [side,dy] of [[-1,0],[1,3]]){
    g.save();g.translate(side*45,-50+dy);g.rotate(reduced?0:(near?.085:.042)*Math.sin(time*1.73+side));
    line([-side*10,-3,-side*4,-8,1,-8,4,-5,4,0],'#44342a',2.16);line([-side*9,-4,-side*4,-7,1,-7,4,-4],'#d0a5779d',.77);
    ellipse(4,1.6,1.9,2.4,null,'#987a55',1.1);
    ink([4,4,-.2,7,-1,13,-3,16,-1,18,9,18,11,16,9,13,8,7],
     gradient(0,7,8,17,[[0,'#d3aa74'],[.33,'#8a6847'],[.65,'#705639'],[1,'#523d31']]),'#2d2928',1.2);
    line([-2,16,10,16],'#deb17d',.87);ellipse(4,19,1.5,1.4,'#a98b62');g.restore();
   }
   if(near){line([-13,-5,0,-6,14,-5],'#c4e2b5b5',1.13);}
   g.restore();return true;
 };
})();
