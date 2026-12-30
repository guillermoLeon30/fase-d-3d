import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {DRACOLoader,DRACO_GLTF_CONFIG} from 'three/addons/loaders/DRACOLoader.js';
import modelo from './modelo.glb?url';

const $=s=>document.querySelector(s), OJO=1.65, TECHO=4, GIRO=5.243*Math.PI/180;
const SALAS=['POWER ROOM D 1','BATTERY ROOM D','IT ROOM D','DRY COOLERS','CORRIDOR 1','POWER ROOM C 1'];
const CAPAS=[['muro','Muros y puertas'],['tablero','Tableros'],['ups','UPS'],['bateria','Baterías'],['rack','Racks NVIDIA'],['clima','CRAC y CDU'],['frio','Frío (HVAC)'],['red','Switches y gateway'],['caja','Cajas TTA y clima'],['ducto','Ductos de barras'],['canaleta','Canaletas'],['fibra','Fibras'],['cobre','Cobre']];
// Vistas interiores: posición y punto al que se mira, en metros sobre los ejes del pasillo (u hacia el este, v hacia el norte)
const DENTRO={'POWER ROOM D 1':[-2,17.3,-2,9],'BATTERY ROOM D':[-2,.95,-2,5.6],'IT ROOM D':[1.3,-4.15,-2.2,-4.05],'DRY COOLERS':[-5.6,-2.9,-9.4,1.4],'CORRIDOR 1':[1.9,17.4,2.1,5],'POWER ROOM C 1':[10.4,10.6,5.4,13.2]};
const m=(x,d=2)=>x.toFixed(d).replace('.',','), alto=x=>m(x,Math.abs(x*100-Math.round(x*100))<1e-6?2:3);
const quieto=matchMedia('(prefers-reduced-motion: reduce)'), movil=matchMedia('(max-width:760px)');

const lienzo=$('#lienzo'); let render;
try{render=new THREE.WebGLRenderer({canvas:lienzo,antialias:true});}
catch(e){$('#carga').innerHTML='<p>Este navegador no puede mostrar el modelo 3D. Prueba con otro navegador o activa la aceleración por hardware.</p>';throw e;}
render.setPixelRatio(Math.min(devicePixelRatio,2)); render.localClippingEnabled=true;
render.shadowMap.enabled=true; render.shadowMap.type=THREE.PCFShadowMap; render.shadowMap.autoUpdate=false;
render.toneMapping=THREE.NoToneMapping;
const escena=new THREE.Scene(); escena.background=new THREE.Color('#dfe4e6');
const camara=new THREE.PerspectiveCamera(42,1,.08,300), mando=new OrbitControls(camara,lienzo);
mando.enableDamping=false;
escena.add(new THREE.HemisphereLight('#ffffff','#b4bdc1',2.4));
const sol=new THREE.DirectionalLight('#fff8ee',2.0); sol.castShadow=true; sol.shadow.mapSize.set(2048,2048); sol.shadow.bias=-.0006; sol.shadow.normalBias=.03; escena.add(sol,sol.target);
const corte=new THREE.Plane(new THREE.Vector3(0,-1,0),1.2);

let raiz,items=[],pisos={},sala='',modo='arriba',alturaArriba=1.2,elegido=null,pedido=false,vuelo=null;
const marco=new THREE.LineSegments(new THREE.BufferGeometry(),new THREE.LineBasicMaterial({color:'#e0007a',depthTest:false,transparent:true})); marco.renderOrder=9;
const pinta=()=>{if(!pedido){pedido=true;requestAnimationFrame(dibuja);}};
function dibuja(t){
  pedido=false;
  if(vuelo){const k=Math.min(1,(t-vuelo.t0)/vuelo.ms),s=k<.5?4*k*k*k:1-Math.pow(-2*k+2,3)/2;camara.position.lerpVectors(vuelo.p0,vuelo.p1,s);mando.target.lerpVectors(vuelo.q0,vuelo.q1,s);if(k>=1){vuelo=null;}else pinta();}
  mando.update(); render.render(escena,camara); etiquetas();
}
mando.addEventListener('change',pinta);
mando.addEventListener('start',()=>{vuelo=null;});

// --- encuadre: el panel tapa parte de la pantalla, así que se centra en lo que queda libre
const libre=()=>{const W=innerWidth,H=innerHeight;return movil.matches?{W,H,x:0,y:$('#panel').offsetHeight,w:W,h:H-$('#panel').offsetHeight-40}:{W,H,x:$('#panel').offsetWidth,y:0,w:W-$('#panel').offsetWidth,h:H};};
function ajusta(){
  const L=libre(); render.setSize(L.W,L.H,false); camara.aspect=L.W/L.H; camara.setViewOffset(L.W,L.H,-L.x/2,movil.matches?L.y/2-20:0,L.W,L.H); camara.updateProjectionMatrix();
  document.documentElement.style.setProperty('--alto-panel',$('#panel').offsetHeight+'px'); pinta();
}
function vuela(p,q,ya){
  if(ya||quieto.matches){vuelo=null;camara.position.copy(p);mando.target.copy(q);pinta();return;}
  vuelo={t0:performance.now(),ms:850,p0:camara.position.clone(),p1:p,q0:mando.target.clone(),q1:q};pinta();
}
function encuadra(caja,dir,ya,margen=1.1){
  const L=libre(),c=caja.getCenter(new THREE.Vector3()),f=dir.clone().normalize().negate(),r=new THREE.Vector3().crossVectors(f,camara.up).normalize(),a=new THREE.Vector3().crossVectors(r,f);
  const tv=Math.tan(camara.fov*Math.PI/360),ty=tv*L.h/L.H,tx=tv*L.w/L.H; let D=2; const p=new THREE.Vector3();
  for(let i=0;i<8;i++){p.set(i&1?caja.max.x:caja.min.x,i&2?caja.max.y:caja.min.y,i&4?caja.max.z:caja.min.z).sub(c);const z=p.dot(f);D=Math.max(D,Math.abs(p.dot(r))*margen/tx-z,Math.abs(p.dot(a))*margen/ty-z);}
  vuela(c.clone().addScaledVector(f,-D),c,ya);
}
const uv=(u,v,y)=>{const x0=-.1139,y0=-1.1875,x=x0+u*Math.cos(GIRO)+v*Math.sin(GIRO),yy=y0-u*Math.sin(GIRO)+v*Math.cos(GIRO);return raiz.localToWorld(new THREE.Vector3(x,y,-yy));};
const pisoDe=n=>new THREE.Box3().setFromObject(pisos[n]).min.y<-.2?-.3:0;   // el patio está 0,30 m más abajo
const cajaDe=n=>{const b=new THREE.Box3();(n?[pisos[n]]:Object.values(pisos)).forEach(o=>b.expandByObject(o));b.max.y=n?2.2:1.2;return b;};

function pon(nueva,m2=modo,ya=false){
  sala=nueva; modo=sala?m2:'arriba'; elige(null);
  const d=modo==='dentro';
  mando.enableZoom=mando.enablePan=!d; mando.rotateSpeed=d?-.35:1; mando.minPolarAngle=d?.5:0; mando.maxPolarAngle=d?2.5:Math.PI*.47; mando.minDistance=d?0:1.5; mando.maxDistance=d?1:160;
  altura(d?TECHO:alturaArriba,false);
  if(d){const [a,b,c,e]=DENTRO[sala],h=pisoDe(sala)+OJO,p=uv(a,b,h),q=uv(c,e,h-.12);vuela(p,p.clone().add(q.sub(p).setLength(.1)),ya);}
  else encuadra(cajaDe(sala),new THREE.Vector3(0,1,.55),ya);
  document.querySelectorAll('#salas button').forEach(b=>b.setAttribute('aria-current',b.dataset.s===sala));
  document.querySelectorAll('#modo button').forEach(b=>{b.setAttribute('aria-pressed',b.dataset.m===modo);if(b.dataset.m==='dentro')b.disabled=!sala;});
  $('#pista').textContent=d?'Arrastra para mirar alrededor. Haz clic en el piso, o usa las flechas, para avanzar.':(sala?'Arrastra para girar, rueda para acercar. Haz clic en un equipo para ver sus datos.':'Elige una sala o haz clic en su nombre.');
  const E=items.filter(o=>o.userData.sala===sala&&(o.userData.ancho||o.userData.nombre.startsWith('SW-'))), caja=$('#equipos'); caja.textContent=''; $('#bloque-equipos').hidden=!E.length;
  const ult=o=>+o.userData.nombre.startsWith('CAJA'); E.sort((a,b)=>ult(a)-ult(b)||a.userData.nombre.localeCompare(b.userData.nombre,'es',{numeric:true})).forEach(o=>{const b=document.createElement('button');b.type='button';b.textContent=o.userData.nombre.replace('CAJA SIN NOMBRE','Caja sin nombre');b.o=o;b.setAttribute('aria-pressed',false);b.onclick=()=>{const c=capaDe(o);if(!c.checked){c.checked=true;c.onchange();}elige(o,true);};caja.append(b);});
  history.replaceState(null,'',sala?'#'+sala.replace(/ /g,'-')+(d?'/dentro':''):location.pathname+location.search);
  document.querySelector('#salas [aria-current=true]')?.scrollIntoView({block:'nearest',inline:'center'}); ajusta();
}
const capaDe=o=>$(`#capas input[value="${o.userData.capa==='puerta'?'muro':o.userData.capa}"]`);
function altura(h,guarda=true){corte.constant=h+(h>=TECHO?.01:0);$('#corte').value=h;$('#corte-v').textContent=m(h)+' m';if(guarda&&modo==='arriba')alturaArriba=h;render.shadowMap.needsUpdate=true;pinta();}

// --- selección
function elige(o,acerca){
  elegido=o; marco.removeFromParent(); document.querySelectorAll('#equipos button').forEach(b=>b.setAttribute('aria-pressed',b.o===o)); const f=$('#ficha'); f.hidden=!o; if(!o){pinta();return;}
  const d=o.userData,b=o.cajaLocal; marco.geometry.dispose(); const g=new THREE.BoxGeometry(b.max.x-b.min.x,b.max.y-b.min.y,b.max.z-b.min.z); marco.geometry=new THREE.EdgesGeometry(g); g.dispose(); b.getCenter(marco.position); o.add(marco);
  f.querySelector('h3').textContent=d.titulo; f.querySelector('p').textContent=d.detalle?`${d.sala} · ${d.detalle}`:d.sala;
  const L=f.querySelector('dl'); L.textContent=''; const pone=(a,b)=>{const t=document.createElement('dt'),e=document.createElement('dd');t.textContent=a;e.textContent=b;L.append(t,e);};
  if(d.ancho){pone('Planta',`${m(d.ancho)} × ${m(d.fondo)} m`);pone('Alto',d.base?`de ${m(d.base)} a ${m(d.base+d.alto)} m, ${d.dato?'según el '+d.dato:'supuesto'}`:`${alto(d.alto)} m, ${d.dato?'según el '+d.dato:'supuesto'}`);}
  if(d.corriente)pone('Corriente',d.corriente);
  if(d.seccion)pone('Sección',d.seccion);
  if(d.alturas)pone('Altura',d.alturas);
  if(d.cables)pone('Cables',d.cables);
  if(d.puertos)pone('Red',d.puertos);
  if(d.breakers)pone('Breakers',d.breakers);
  if(acerca){if(movil.matches)abre(false);const B=new THREE.Box3().setFromObject(o,true);if(modo==='dentro'){modo='arriba';pon(sala,'arriba');return elige(o,true);}
    const n=new THREE.Vector3(0,0,1).applyQuaternion(o.getWorldQuaternion(new THREE.Quaternion())); encuadra(B,new THREE.Vector3(n.x+.25*n.z,.92,n.z-.25*n.x),false,1.9);}
  pinta();
}
const rayo=new THREE.Raycaster(), punto=new THREE.Vector2(); let ab=null;
const dueno=x=>{while(x&&!items.includes(x))x=x.parent;return x;};
function toca(e){
  punto.set(e.clientX/innerWidth*2-1,1-e.clientY/innerHeight*2); rayo.setFromCamera(punto,camara);
  for(const h of rayo.intersectObjects(items.filter(o=>o.visible),true)){
    const o=dueno(h.object),c=o.userData.capa; if(h.object.tapa||o.userData.mudo)continue; if((c==='muro'||c==='puerta')&&h.point.y>corte.constant)continue;
    if(c==='muro'||c==='puerta')return modo==='dentro'?null:elige(null);
    if(c==='piso'){if(modo==='dentro')camina(h.point);else elige(null);return;}
    return elige(o);
  }
  elige(null);
}
function camina(p){const q=new THREE.Vector3(p.x,p.y+OJO,p.z),d=mando.target.clone().sub(camara.position);vuela(q,q.clone().add(d));}
lienzo.addEventListener('pointerdown',e=>{ab=e.isPrimary?[e.clientX,e.clientY]:null;});
lienzo.addEventListener('pointerup',e=>{if(ab&&Math.hypot(e.clientX-ab[0],e.clientY-ab[1])<6)toca(e);ab=null;});
lienzo.addEventListener('keydown',e=>{
  if(modo!=='dentro')return; const k={ArrowUp:[1,0],w:[1,0],ArrowDown:[-1,0],s:[-1,0],ArrowLeft:[0,1],ArrowRight:[0,-1],a:[0,1],d:[0,-1]}[e.key]; if(!k)return; e.preventDefault(); vuelo=null;
  const f=mando.target.clone().sub(camara.position);
  if(k[1]){f.applyAxisAngle(camara.up,k[1]*.12);mando.target.copy(camara.position).add(f);return pinta();}
  const p=f.clone().setY(0).setLength(.35*k[0]).add(camara.position); rayo.set(p,new THREE.Vector3(0,-1,0));
  if(!rayo.intersectObjects(Object.values(pisos),true).length)return; camara.position.copy(p); mando.target.copy(p).add(f); pinta();
});
addEventListener('keydown',e=>{if(e.key==='Escape')elige(null);});
$('#cerrar').onclick=()=>elige(null);

// --- etiquetas de sala en la vista general
const eti=SALAS.map(s=>{const b=document.createElement('button');b.type='button';b.className='eti';b.textContent=s;b.onclick=()=>pon(s,'arriba');b.hidden=true;$('#etiquetas').append(b);return b;});
const pe=new THREE.Vector3();
function etiquetas(){const v=!!raiz&&!sala;eti.forEach((b,i)=>{b.hidden=!v;if(!v)return;pe.copy(movil.matches?b.anclaMovil:b.ancla).project(camara);b.style.transform=`translate(${(pe.x+1)/2*innerWidth}px,${(1-pe.y)/2*innerHeight}px) translate(-50%,-50%)`;});}

// --- controles
const abre=v=>{$('#panel').classList.toggle('abierto',v);$('#ver').setAttribute('aria-expanded',v);$('#ver').textContent=v?'Cerrar':'Capas';document.documentElement.style.setProperty('--alto-panel',$('#panel').offsetHeight+'px');};
$('#ver').onclick=()=>abre(!$('#panel').classList.contains('abierto'));
[['','Todo'],...SALAS.map(s=>[s,s])].forEach(([s,t])=>{const b=document.createElement('button');b.type='button';b.dataset.s=s;b.textContent=t;b.onclick=()=>{if(movil.matches)abre(false);pon(s);};$('#salas').append(b);});
document.querySelectorAll('#modo button').forEach(b=>b.onclick=()=>pon(sala,b.dataset.m));
CAPAS.forEach(([c,t])=>{const l=document.createElement('label'),i=document.createElement('input');i.type='checkbox';i.checked=true;i.value=c;i.onchange=()=>{items.forEach(o=>{if(o.userData.capa===c||(c==='muro'&&o.userData.capa==='puerta'))o.visible=i.checked;});if(elegido&&!elegido.visible)elige(null);document.querySelectorAll(`#clave [data-c=${c}]`).forEach(x=>{x.hidden=!i.checked;});render.shadowMap.needsUpdate=true;pinta();};l.append(i,t);$('#capas').append(l);});
$('#corte').oninput=e=>altura(+e.target.value);
addEventListener('resize',ajusta); movil.addEventListener('change',()=>{abre(false);pon(sala,modo,true);});

// --- enlace directo a una sala: #IT-ROOM-D o #IT-ROOM-D/dentro
function enlace(ya){const [h,d]=decodeURIComponent(location.hash.slice(1)).split('/'),s=SALAS.find(x=>x.replace(/ /g,'-')===h)||'';pon(s,d==='dentro'?'dentro':'arriba',ya);}

// --- modelo
const draco=new DRACOLoader().setDecoderPath(DRACO_GLTF_CONFIG);
new GLTFLoader().setDRACOLoader(draco).load(modelo,g=>{
  draco.dispose();
  raiz=g.scene; raiz.rotation.y=GIRO; raiz.updateMatrixWorld(true); escena.add(raiz); items=[...raiz.children];
  const mates=new Map(), tapa=new THREE.MeshBasicMaterial({color:'#6d7b82',side:THREE.BackSide,clippingPlanes:[corte]});
  for(const o of items){
    const c=o.userData.capa,muro=c==='muro'||c==='puerta'; if(c==='piso')pisos[o.userData.sala]=o; const M=[]; o.traverse(x=>{if(x.isMesh)M.push(x);});
    const inv=o.matrixWorld.clone().invert(),b=new THREE.Box3(); M.forEach(x=>{x.geometry.computeBoundingBox();b.union(x.geometry.boundingBox.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv,x.matrixWorld)));}); o.cajaLocal=b.expandByScalar(.02);
    for(const x of M){
      const k=x.material.name+(muro?'#':'')+(/RESPALDO/.test(o.userData.nombre)?'!':'');
      if(!mates.has(k)){const n=new THREE.MeshLambertMaterial({color:x.material.color,emissive:x.material.emissive});n.emissiveIntensity=.35;n.side=muro||c==='rotulo'?THREE.FrontSide:THREE.DoubleSide;if(muro){n.clippingPlanes=[corte];n.clipShadows=true;}if(k.endsWith('!'))n.color.set('#e07b00');mates.set(k,n);}
      x.material=mates.get(k); x.castShadow=c!=='piso'&&c!=='fibra'&&c!=='cobre'; x.receiveShadow=true;
      if(muro){const y=new THREE.Mesh(x.geometry,tapa);y.tapa=true;x.add(y);}
    }
  }
  SALAS.forEach((s,i)=>{const b=cajaDe(s),c=b.getCenter(new THREE.Vector3());if(s==='POWER ROOM C 1')c.copy(uv(8.6,12.2,0));if(s==='CORRIDOR 1')c.copy(uv(2.4,-9.2,0));eti[i].ancla=c.setY(.4);eti[i].anclaMovil=s==='CORRIDOR 1'?uv(4,-10,.4):s==='POWER ROOM C 1'?uv(17,13.5,.4):s==='DRY COOLERS'?uv(-13,11,.4):c;});
  const T=cajaDe(''),c=T.getCenter(new THREE.Vector3()),R=T.getSize(new THREE.Vector3()).length()/2+1; sol.target.position.copy(c); sol.position.copy(c).add(new THREE.Vector3(-.42,1,.38).setLength(60)); Object.assign(sol.shadow.camera,{left:-R,right:R,top:R,bottom:-R,near:20,far:100}); sol.shadow.camera.updateProjectionMatrix();
  const suelo=new THREE.Mesh(new THREE.PlaneGeometry(160,160),new THREE.ShadowMaterial({opacity:.13})); suelo.rotation.x=-Math.PI/2; suelo.position.set(c.x,-.36,c.z); suelo.receiveShadow=true; escena.add(suelo);
  ajusta(); enlace(true); $('#carga').remove(); addEventListener('hashchange',()=>enlace(false));
},undefined,e=>{console.error(e);$('#carga').innerHTML='<p>No se pudo abrir el modelo. Vuelve a cargar la página.</p>';});
