import * as THREE from 'three';
import {GLTFLoader} from './GLTFLoader.js';
import * as SkeletonUtils from './SkeletonUtils.js';

/* Đảo Ngọc 3D — asset thật CC0 KayKit (Kay Lousberg): Adventurers, Skeletons,
   Dungeon Remastered, Medieval Hexagon, Halloween Bits. Xem CREDITS.txt */
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const lerp=(a,b,t)=>a+(b-a)*t;
const rand=(a,b)=>a+Math.random()*(b-a);
const dist=(ax,az,bx,bz)=>Math.hypot(ax-bx,az-bz);
function smoothstep(a,b,x){const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);}

/* world: north=-Z. beach 46..26, village 26..4, forest 4..-30, cave -30..-52, temple -52..-82 */
const WORLD={minX:-16.2,maxX:16.2,minZ:-79,maxZ:44.5};
function groundHeight(x,z){
  // đảo nhiều tầng rõ như mẫu: bãi biển -> làng -> rừng -> hang -> đền
  let h=0;
  h+=1.7*smoothstep(25.7,25.0,z);
  h+=1.7*smoothstep(3.7,3.0,z);
  h+=1.5*smoothstep(-30.3,-31.0,z);
  h+=2.1*smoothstep(-52.3,-53.0,z);
  h+=smoothstep(12.5,16.5,Math.abs(x))*3.4; // vách hai bên đảo
  if(Math.abs(x)>4.5)h+=Math.sin(x*0.55)*Math.cos(z*0.4)*0.18*smoothstep(4.5,8,Math.abs(x));
  const stream=Math.exp(-Math.pow((z+16)/1.7,2));
  if(Math.abs(x)>2.4)h-=stream*0.9;
  return h;
}
const STAIR_Z=[25.35,3.35,-30.65,-52.65];
function tryMove(x,z,nx,nz){
  // không leo/xuống vách tầng ngoài hành lang bậc thang giữa đảo
  const dh=groundHeight(nx,nz)-groundHeight(x,z);
  const inStairs=Math.abs(nx)<2.9&&STAIR_Z.some(sz=>Math.abs(nz-sz)<2.6);
  if(Math.abs(dh)>0.42&&!inStairs){
    if(Math.abs(groundHeight(nx,z)-groundHeight(x,z))<=0.42)return[nx,z];
    if(Math.abs(groundHeight(x,nz)-groundHeight(x,z))<=0.42)return[x,nz];
    return[x,z];
  }
  return[nx,nz];
}
const zoneAt=z=>z>26?'beach':z>4?'village':z>-30?'forest':z>-52?'cave':'temple';

const canvas=document.getElementById('c');
const renderer=new THREE.WebGLRenderer({canvas,antialias:true});
renderer.setPixelRatio(Math.min(devicePixelRatio,2));
renderer.shadowMap.enabled=true;
renderer.shadowMap.type=THREE.PCFSoftShadowMap;
renderer.outputColorSpace=THREE.SRGBColorSpace;
renderer.toneMapping=THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure=1.13;
const scene=new THREE.Scene();
scene.background=new THREE.Color(0xa8d8ee);
scene.fog=new THREE.Fog(0xf0d9ac,66,165);
/* TOP-DOWN kiểu Oceanhorn: góc dốc ~45 độ, thấy mặt tiền nhà + mặt đất quanh nhân vật */
const CAM={h:17.6,back:11.2,ahead:-1.6,lookY:0.8}; // ~52 do, nhan vat nho vua, thay mat nha/vach/bac thang
const camera=new THREE.PerspectiveCamera(48,1,0.1,340);
function resize(){renderer.setSize(innerWidth,innerHeight);camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();}
addEventListener('resize',resize);resize();

scene.add(new THREE.HemisphereLight(0xfff3da,0x8a6a44,0.9));
const sun=new THREE.DirectionalLight(0xffdfae,3.05);
sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);
sun.shadow.camera.left=-27;sun.shadow.camera.right=27;sun.shadow.camera.top=27;sun.shadow.camera.bottom=-27;sun.shadow.radius=4;sun.shadow.normalBias=0.03;
sun.shadow.camera.far=100;sun.shadow.bias=-0.0006;
scene.add(sun);scene.add(sun.target);

/* terrain: texture vẽ chi tiết theo vùng (cỏ/đường đá/cát/hang/đền), nhà/cây/quái là asset thật */
const waterMats=[];
function seededRand(seed){let a=seed>>>0;return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
function makeGroundTexture(){
  const W=1024,H=2048,cv=document.createElement('canvas');cv.width=W;cv.height=H;
  const g=cv.getContext('2d'),R=seededRand(20261226);
  const X=x=>(x+27)/54*W, Y=z=>(z+96)/156*H; // canvas top=z-96 den, bottom=z60 bien
  const zones=[[46,26,'#f0d69c'],[26,4,'#7fbc55'],[4,-30,'#5da24e'],[-30,-52,'#8a7358'],[-52,-96,'#e2cd9e']];
  for(const [z1,z2,col] of zones){g.fillStyle=col;g.fillRect(0,Y(z2),W,Y(z1)-Y(z2));}
  // mảng màu loang lớn cho đỡ phẳng
  for(let i=0;i<900;i++){
    const x=-27+R()*54,z=46-R()*140,zone=zoneAt(z);
    const cols={beach:['#f8e6b2','#e8cc8d'],village:['#6fb34c','#93cc68','#7fbc55'],forest:['#4c8f42','#6db35a','#437f3e'],cave:['#77634c','#97805f','#847052'],temple:['#d8c28f','#ecd9a8']}[zone];
    g.fillStyle=cols[(R()*cols.length)|0];g.globalAlpha=0.16+R()*0.2;
    g.beginPath();g.ellipse(X(x),Y(z),18+R()*70,10+R()*40,R()*3,0,7);g.fill();
  }
  g.globalAlpha=1;
  // đường mòn uốn lượn + đá lát
  for(let z=27;z>-80;z-=0.55){
    const cx=Math.sin(z*0.35)*0.35,zone=zoneAt(z);
    g.fillStyle=zone==='cave'?'#8a7a66':zone==='temple'?'#c4ae7e':'#c9a86a';
    g.globalAlpha=0.85;g.beginPath();g.ellipse(X(cx),Y(z),X(2.7)-X(0),9,0,0,7);g.fill();
  }
  g.globalAlpha=1;
  for(let z=26;z>-79;z-=1.35){
    const cx=Math.sin(z*0.35)*0.35+(R()-0.5)*1.6;
    g.fillStyle=['#b7a888','#cabd9d','#a99a7d'][(R()*3)|0];
    g.beginPath();g.ellipse(X(cx),Y(z),8+R()*10,5+R()*6,R()*3,0,7);g.fill();
    g.strokeStyle='rgba(90,75,55,.22)';g.lineWidth=1.5;g.stroke();
  }
  // chi tiết nhỏ: cỏ, cát, sỏi, vết nứt hang, gạch đền
  for(let i=0;i<26000;i++){
    const x=-26+R()*52,z=46-R()*138,zone=zoneAt(z),px=X(x),py=Y(z);
    if(zone==='village'||zone==='forest'){
      if(Math.abs(x)<3&&R()<0.8)continue;
      g.strokeStyle=R()<0.5?'rgba(34,96,38,.55)':'rgba(150,220,110,.5)';g.lineWidth=1.6;
      g.beginPath();g.moveTo(px,py);g.lineTo(px+(R()-0.5)*5,py-3-R()*6);g.stroke();
    }else if(zone==='beach'){
      g.fillStyle=R()<0.5?'rgba(255,246,210,.7)':'rgba(190,155,95,.55)';
      g.fillRect(px,py,2.4,2.4);
    }else if(zone==='cave'){
      g.fillStyle=R()<0.5?'rgba(40,34,28,.5)':'rgba(160,145,125,.45)';
      g.beginPath();g.ellipse(px,py,2+R()*5,1.5+R()*3,R()*3,0,7);g.fill();
    }else{
      g.fillStyle='rgba(150,128,86,.4)';g.fillRect(px,py,3,2);
    }
  }
  // gạch sân đền
  g.strokeStyle='rgba(146,124,82,.26)';g.lineWidth=2;
  for(let x=-16;x<=16;x+=4){g.beginPath();g.moveTo(X(x),Y(-52));g.lineTo(X(x),Y(-82));g.stroke();}
  for(let z=-54;z>=-82;z-=4){g.beginPath();g.moveTo(X(-16),Y(z));g.lineTo(X(16),Y(z));g.stroke();}
  // vách đá hai bên đảo
  for(const sx of [-1,1])for(let i=0;i<2600;i++){
    const x=sx*(15.2+R()*11),z=46-R()*138;
    g.fillStyle=R()<0.5?'rgba(110,104,92,.65)':'rgba(150,144,128,.6)';
    g.beginPath();g.ellipse(X(x),Y(z),3+R()*9,2+R()*6,R()*3,0,7);g.fill();
  }
  const tex=new THREE.CanvasTexture(cv);
  tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=8;
  return tex;
}
function makeWaterTexture(){
  const cv=document.createElement('canvas');cv.width=cv.height=256;
  const g=cv.getContext('2d'),R=seededRand(777);
  g.fillStyle='#1b87c2';g.fillRect(0,0,256,256);
  for(let i=0;i<240;i++){
    g.strokeStyle=R()<0.6?'rgba(160,225,255,.5)':'rgba(255,255,255,.65)';
    g.lineWidth=1.5+R()*2;const y=R()*256,x=R()*256,len=14+R()*42;
    g.beginPath();g.moveTo(x,y);g.quadraticCurveTo(x+len/2,y-4-R()*5,x+len,y);g.stroke();
  }
  const tex=new THREE.CanvasTexture(cv);
  tex.wrapS=tex.wrapT=THREE.RepeatWrapping;tex.colorSpace=THREE.SRGBColorSpace;
  return tex;
}
{
  const geo=new THREE.PlaneGeometry(54,156,108,312);geo.rotateX(-Math.PI/2);
  const pos=geo.attributes.position;
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),z=pos.getZ(i)-18;pos.setZ(i,z);
    pos.setY(i,groundHeight(x,z));
  }
  geo.computeVertexNormals();
  const ground=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({map:makeGroundTexture(),color:0xffe9c4,roughness:0.96,metalness:0}));
  ground.receiveShadow=true;scene.add(ground);
  // texture that CC0 ambientCG: da lat duong, vach da, go
  const texLoader=new THREE.TextureLoader();
  const loadTex=(name,rx,ry)=>{const t=texLoader.load('assets/tex/'+name);
    t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(rx,ry);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;return t;};
  window.__tex={rock:loadTex('rock.jpg',1,1),cobble:loadTex('cobble.jpg',1,1),wood:loadTex('wood.jpg',1,1),grass:loadTex('grass.jpg',8,8)};
  // duong lat da cuoi uon theo dia hinh (ribbon bam mat dat)
  {
    const pts=[],uvs=[],idx=[];let vi=0;
    for(let z=44;z>=-79;z-=1){
      const cx=Math.sin(z*0.35)*0.35,w=2.0;
      for(const sx of [-1,1]){
        const x=cx+sx*w;pts.push(x,groundHeight(x,z)+0.07,z);uvs.push(sx<0?0:1.6,(44-z)/2.6);
      }
      if(vi>=2){const a=vi-2;idx.push(a,a+1,a+2,a+1,a+3,a+2);}
      vi+=2;
    }
    const pg=new THREE.BufferGeometry();
    pg.setAttribute('position',new THREE.Float32BufferAttribute(pts,3));
    pg.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));
    pg.setIndex(idx);pg.computeVertexNormals();
    const path=new THREE.Mesh(pg,new THREE.MeshStandardMaterial({map:window.__tex.cobble,color:0xffffff,roughness:0.95}));
    path.receiveShadow=true;scene.add(path);
  }
  // vach da dung dung o mep tang + hai ben dao (texture da nut that)
  const cliffMat=new THREE.MeshBasicMaterial({map:window.__tex.rock,color:0xe0b98a,side:THREE.DoubleSide});
  function cliffWall(x1,z1,x2,z2,topFn,botY){
    const seg=28,pts=[],uvs=[],idx=[];
    for(let i=0;i<=seg;i++){
      const t=i/seg,x=lerp(x1,x2,t),z=lerp(z1,z2,t),top=topFn(x,z);
      pts.push(x,top+0.15,z,x,botY,z);uvs.push(t*10,1,t*10,0);
      if(i<seg){const a=i*2;idx.push(a,a+1,a+2,a+1,a+3,a+2);}
    }
    const g2=new THREE.BufferGeometry();
    g2.setAttribute('position',new THREE.Float32BufferAttribute(pts,3));
    g2.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));
    g2.setIndex(idx);g2.computeVertexNormals();
    const m=new THREE.Mesh(g2,cliffMat);m.castShadow=true;m.receiveShadow=true;scene.add(m);
  }
  for(const [bz,lowH] of [[25.65,0],[3.65,1.7],[-30.35,3.4],[-52.35,4.9]]){
    cliffWall(-17,bz,17,bz,(x,z)=>Math.min(groundHeight(x,z-1.6),lowH+2.0),lowH-0.4);
  }
  cliffWall(-16.6,45,-16.6,-80,(x,z)=>groundHeight(x+0.6,z),-1.2);
  cliffWall(16.6,45,16.6,-80,(x,z)=>groundHeight(x-0.6,z),-1.2);
  cliffWall(-16.6,45.5,16.6,45.5,(x,z)=>groundHeight(x,z-0.6),-1.2);
  const seaTex=makeWaterTexture();seaTex.repeat.set(26,26);
  const seaMat=new THREE.MeshStandardMaterial({map:seaTex,color:0x9fd8f2,roughness:0.16,transparent:true,opacity:0.95});
  const sea=new THREE.Mesh(new THREE.PlaneGeometry(460,460),seaMat);
  sea.rotation.x=-Math.PI/2;sea.position.y=-0.55;scene.add(sea);waterMats.push({tex:seaTex,sx:0.006,sy:0.004});
  const stTex=makeWaterTexture();stTex.repeat.set(7,1);
  const stream=new THREE.Mesh(new THREE.PlaneGeometry(34,3.6),
    new THREE.MeshStandardMaterial({map:stTex,color:0xbfeaff,roughness:0.14,transparent:true,opacity:0.92}));
  stream.rotation.x=-Math.PI/2;stream.position.set(0,groundHeight(8,-16)+0.34,-16);scene.add(stream);
  waterMats.push({tex:stTex,sx:0.05,sy:0});
  // bọt sóng mép bãi biển
  const foam=new THREE.Mesh(new THREE.PlaneGeometry(40,2.6),
    new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:0.35,depthWrite:false}));
  foam.rotation.x=-Math.PI/2;foam.position.set(0,-0.18,46.5);scene.add(foam);
  waterMats.push({foam:true,mesh:foam});
}

/* rải chi tiết mặt đất: bụi cỏ, hoa, sỏi (instanced, nhẹ) */
function scatterDetails(){
  const R=seededRand(4242),dummy=new THREE.Object3D(),col=new THREE.Color();
  const put=(mesh,i,x,z,s,rot)=>{dummy.position.set(x,groundHeight(x,z),z);dummy.rotation.set(0,rot,0);dummy.scale.setScalar(s);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);};
  const grass=new THREE.InstancedMesh(new THREE.ConeGeometry(0.15,0.44,6),
    new THREE.MeshStandardMaterial({roughness:1}),800);
  let gi=0,guard=0;
  while(gi<800&&guard++<20000){
    const x=-15.5+R()*31,z=25-R()*57; // làng + rừng
    if(Math.abs(x-Math.sin(z*0.35)*0.35)<3.1)continue;
    if(Math.abs(z+16)<2.4)continue;
    put(grass,gi,x,z,0.7+R()*0.9,R()*6.28);
    grass.setColorAt(gi,col.setHSL(0.3+R()*0.04,0.5,0.26+R()*0.12));gi++;
  }
  grass.count=gi;grass.receiveShadow=true;scene.add(grass);
  const flowers=new THREE.InstancedMesh(new THREE.SphereGeometry(0.085,8,6),
    new THREE.MeshStandardMaterial({roughness:0.7}),170);
  let fi=0;guard=0;
  while(fi<170&&guard++<12000){
    const x=-14.5+R()*29,z=25-R()*52;
    if(Math.abs(x-Math.sin(z*0.35)*0.35)<3)continue;
    if(Math.abs(z+16)<2.4)continue;
    dummy.position.set(x,groundHeight(x,z)+0.2,z);dummy.rotation.set(0,0,0);
    dummy.scale.setScalar(0.8+R()*0.9);dummy.updateMatrix();flowers.setMatrixAt(fi,dummy.matrix);
    flowers.setColorAt(fi,col.set([0xff8fb8,0xffe08a,0xffffff,0xffb3a0][(R()*4)|0]));fi++;
  }
  flowers.count=fi;scene.add(flowers);
  const pebbles=new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.16),
    new THREE.MeshStandardMaterial({roughness:1}),220);
  for(let i=0;i<220;i++){
    const x=-16+R()*32,z=45-R()*126;
    put(pebbles,i,x,z,0.4+R()*0.9,R()*6.28);
    pebbles.setColorAt(i,col.setHSL(0.1,0.1,0.36+R()*0.16));
  }
  pebbles.castShadow=true;pebbles.receiveShadow=true;scene.add(pebbles);
}
const torchLights=[];
let motes=null,motesBase=null;
function makeMotes(){
  const N=340,posArr=new Float32Array(N*3);motesBase=new Float32Array(N*3);
  const R=seededRand(99);
  for(let i=0;i<N;i++){
    const cave=R()<0.45;
    const x=-14+R()*28,z=cave?-31-R()*20:3-R()*32;
    const y=groundHeight(x,z)+0.6+R()*2.6;
    motesBase.set([x,y,z],i*3);posArr.set([x,y,z],i*3);
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.BufferAttribute(posArr,3));
  motes=new THREE.Points(geo,new THREE.PointsMaterial({color:0xfff2b0,size:0.16,transparent:true,opacity:0.75,depthWrite:false,blending:THREE.AdditiveBlending}));
  scene.add(motes);
}

/* ================= asset loading ================= */
const loader=new GLTFLoader();
const cache={};
async function loadAsset(name){
  if(!cache[name])cache[name]=await loader.loadAsync('assets/'+name);
  return cache[name];
}
function cloneStatic(gltf){
  const o=gltf.scene.clone(true);
  o.traverse(m=>{if(m.isMesh){m.castShadow=true;m.receiveShadow=true;
    m.material=Array.isArray(m.material)?m.material.map(x=>x.clone()):m.material.clone();}});
  return o;
}
const occluders=[]; // vật cao phía camera có thể che nhân vật -> làm mờ
function setOpacity(o,v){o.traverse(m=>{if(m.isMesh){const ms=Array.isArray(m.material)?m.material:[m.material];
  for(const mt of ms){mt.transparent=v<0.999;mt.opacity=v;mt.depthWrite=v>=0.999;}}});}
const colliders=[]; // {x,z,r}
async function place(name,x,z,{scale=1,rotY=0,collide=0,yOff=0}={}){
  const gltf=await loadAsset(name);
  const o=cloneStatic(gltf);
  if(name.startsWith('building_')&&window.__redRoofTex)o.traverse(m=>{if(m.isMesh){
    const ms=Array.isArray(m.material)?m.material:[m.material];
    for(const mt of ms){if(mt.map)mt.map=window.__redRoofTex;if(mt.color)mt.color.set(0xffffff);}
  }});
  if(/trees_|tree_single/.test(name))o.traverse(m=>{if(m.isMesh){
    const ms=Array.isArray(m.material)?m.material:[m.material];
    for(const mt of ms)if(mt.color)mt.color.set(0xd8e8b0);
  }});
  if(/pillar|stairs|wall_|arch_gate/.test(name))o.traverse(m=>{if(m.isMesh){
    const ms=Array.isArray(m.material)?m.material:[m.material];
    for(const mt of ms)if(mt.color)mt.color.set(0xe6d3ac);
  }});
  o.scale.setScalar(scale);o.rotation.y=rotY;
  o.position.set(x,groundHeight(x,z)+yOff,z);
  scene.add(o);
  if(collide)colliders.push({x,z,r:collide});
  if(/building_|trees_|tree_|mountain|hills|pillar|shrine|tent/.test(name))
    occluders.push({o,x,z,r:Math.max(2.2,collide+1.2),op:1});
  return o;
}
function bboxOf(o){o.updateWorldMatrix(true,true);return new THREE.Box3().setFromObject(o);}

async function buildWorld(){
  // ---- beach: tent, crates, rocks, palms substitute = trees B
  await place('tent.gltf',-7,38,{scale:2.2,rotY:0.7,collide:2});
  await place('crate_A_big.gltf',-4.6,36.5,{scale:1.6,rotY:0.4,collide:1});
  await place('barrel.gltf',-3.6,37.4,{scale:1.6,collide:0.7});
  await place('rock_single_C.gltf',9,40,{scale:2.4,collide:1.6});
  await place('rock_single_A.gltf',-11,32,{scale:2,collide:1.4});
  await place('tree_single_B.gltf',11,33,{scale:2.6,collide:0.8});
  await place('tree_single_A.gltf',-12,42,{scale:2.6,collide:0.8});
  // ---- village houses
  await place('building_home_A_green.gltf',-9.8,19,{scale:3.7,rotY:0.12,collide:4.2});
  await place('building_home_B_green.gltf',9.8,20,{scale:3.7,rotY:-0.12,collide:4.2});
  await place('building_tavern_green.gltf',-10.2,10,{scale:3.7,rotY:0.1,collide:4.6});
  await place('building_market_green.gltf',10.2,11,{scale:3.7,rotY:-0.1,collide:4.2});
  await place('building_well_green.gltf',5.2,15.5,{scale:3,collide:1.6});
  await place('building_church_green.gltf',-10,26.5,{scale:3.4,rotY:0.08,collide:3.6});
  for(const [x,z] of [[-5,23],[5.2,23.5],[-5.4,6],[5.6,6.5]])
    await place('lantern_standing.gltf',x,z,{scale:1.7,collide:0.4});
  // fences along village path
  for(let z=24;z>=6;z-=4.6){
    await place('fence_wood_straight.gltf',-4.6,z,{scale:2.4,rotY:Math.PI/2});
    await place('fence_wood_straight.gltf',4.6,z,{scale:2.4,rotY:Math.PI/2});
  }
  // ---- forest: trees, rocks, bridge over stream
  const treeSpots=[[-8,-2],[8,-3],[-11,-8],[10,-9],[-7,-12],[7.5,-13],[-12,-19],[11,-20],[-8,-24],[8.5,-25],[-6,-28],[6.5,-29],[-13,-14],[13,-6],[-13,-26],[13,-23]];
  let ti=0;
  for(const [x,z] of treeSpots){
    const names=['trees_A_large.gltf','trees_B_large.gltf','trees_A_medium.gltf','trees_B_medium.gltf','tree_single_A.gltf'];
    await place(names[ti++%names.length],x,z,{scale:rand(2.2,3),rotY:rand(0,6.28),collide:1.1});
  }
  for(const [x,z,s] of [[-5,-6,1.8],[5.5,-20,2],[-4.8,-27,1.6],[12,-16,2.2]])
    await place('rock_single_B.gltf',x,z,{scale:s,rotY:rand(0,6),collide:1.2});
  const bridge=await place('building_bridge_A.gltf',0,-16,{scale:3.4,rotY:0});
  bridge.scale.set(4.8,3.4,3.6);
  bridge.position.y=groundHeight(0,-16)-0.15;
  // mountains/hills backdrop sides
  await place('mountain_A_grass_trees.gltf',-24,-6,{scale:3.4});
  await place('mountain_B_grass.gltf',24,-18,{scale:3.4});
  await place('hills_A_trees.gltf',-23,16,{scale:3});
  await place('hills_B.gltf',23,8,{scale:3});
  await place('mountain_A_grass_trees.gltf',-24,-44,{scale:3.6});
  await place('mountain_B_grass.gltf',24,-58,{scale:3.6});
  // ---- cave mouth: dead trees, rocks, torches, shrine, gate wall
  await place('tree_dead_large.gltf',-7,-33,{scale:2.6,collide:1});
  await place('tree_dead_medium.gltf',7.5,-34,{scale:2.6,collide:1});
  await place('rock_single_D.gltf',-11,-40,{scale:2.8,collide:1.8});
  await place('rock_single_E.gltf',11,-44,{scale:2.8,collide:1.8});
  await place('rock_single_C.gltf',-9,-49,{scale:2.4,collide:1.6});
  for(const [x,z] of [[-3.4,-36],[3.4,-36],[-3.4,-46],[3.4,-46],[-3.4,-55],[3.4,-55]]){
    const t=await place('torch_lit.gltf.glb',x,z,{scale:1.5});
    const pl=new THREE.PointLight(0xff9a3d,16,14,1.8);
    pl.position.set(x,groundHeight(x,z)+2.2,z);scene.add(pl);torchLights.push({pl,base:16,ph:Math.random()*9});
  }
  await place('shrine.gltf',8,-48,{scale:2.2,rotY:-0.6,collide:1.8});
  await place('barrel_large.gltf.glb',-6,-43,{scale:0.95,collide:0.9});
  await place('rubble_large.gltf.glb',6,-40,{scale:0.95,collide:1.4});
  // temple gate (opens after switch) — two wall segments + gated door in middle
  gateGroup=new THREE.Group();scene.add(gateGroup);
  for(const gx of [-9.5,-5.2,5.2,9.5]){
    const w=await place('wall_straight.gltf',gx,-56,{scale:2.3});
    gateGroup.attach(w);
  }
  gateDoor=await place('wall_straight_gate.gltf',0,-56,{scale:2.3});
  // ---- temple: pillars, banners, stairs, shrine altar, chest
  for(const [x,z] of [[-8.5,-62],[8.5,-62],[-8.5,-70],[8.5,-70],[-8.5,-77],[8.5,-77]])
    await place('pillar.gltf.glb',x,z,{scale:1.25,collide:1});
  for(const [x,z] of [[-5.4,-66],[5.4,-66]])
    await place('banner_red.gltf.glb',x,z,{scale:1.05});
  await place('stairs_wide.gltf.glb',0,-58.6,{scale:1.05});
  await place('shrine.gltf',0,-78.5,{scale:2.8,collide:2});
  await place('candle_lit.gltf.glb',-3,-76,{scale:1.6});
  await place('candle_lit.gltf.glb',3,-76,{scale:1.6});
  await place('sword_shield.gltf.glb',-5,-74,{scale:1.7,collide:0.8});
  // ---- bố trí dày thêm: làng sống động, rừng dày, hang/đền có điểm nhấn
  await place('crate_A_big.gltf',7.6,13.8,{scale:1.5,rotY:0.5,collide:1});
  await place('barrel.gltf',8.6,12.8,{scale:1.6,collide:0.7});
  await place('barrel.gltf',-7.4,12.6,{scale:1.6,collide:0.7});
  await place('crate_A_big.gltf',-6.6,22.5,{scale:1.4,rotY:-0.4,collide:1});
  await place('tree_single_A.gltf',-6.8,26,{scale:2.4,collide:0.8});
  await place('tree_single_B.gltf',7,27,{scale:2.4,collide:0.8});
  await place('tree_single_B.gltf',-12.5,14,{scale:2.6,collide:0.8});
  await place('tree_single_A.gltf',12.8,16,{scale:2.6,collide:0.8});
  const extraTrees=[[-13.5,-3],[13.5,-11],[-13,-22],[13,-28],[-10,-30],[10.5,-4],[-14,2],[14,-19],[-9.5,-17.5],[9.8,-22]];
  let ei=0;
  for(const [x,z] of extraTrees){
    const names=['trees_A_medium.gltf','trees_B_medium.gltf','trees_A_small.gltf','trees_B_medium.gltf','tree_single_B.gltf'];
    await place(names[ei++%names.length],x,z,{scale:rand(2.1,2.9),rotY:rand(0,6.28),collide:1});
  }
  await place('rock_single_A.gltf',-12.5,-36,{scale:2.2,collide:1.4});
  await place('rock_single_B.gltf',12.5,-49,{scale:2.2,collide:1.4});
  await place('tree_dead_medium.gltf',-10,-52,{scale:2.4,collide:1});
  await place('tree_dead_large.gltf',10.5,-53,{scale:2.4,collide:1});
  for(const [x,z] of [[-6.4,-60],[6.4,-60],[-6.4,-74],[6.4,-74]])
    await place('candle_lit.gltf.glb',x,z,{scale:1.8});
  await buildProps();
  scatterDetails();makeMotes();
}

/* prop dac trung kieu mau: chum gom, xuong rong, dua, cau tau + thuyen buom, bien go */
function canvasTex(draw,w=256,h=256){const cv=document.createElement('canvas');cv.width=w;cv.height=h;
  draw(cv.getContext('2d'),w,h);const t=new THREE.CanvasTexture(cv);t.colorSpace=THREE.SRGBColorSpace;return t;}
function makePot(x,z,s=1,band='#2a9d8f'){
  const pts=[];for(const [r,y] of [[0.01,0],[0.42,0.02],[0.55,0.3],[0.58,0.62],[0.42,0.95],[0.3,1.05],[0.34,1.18],[0.3,1.24]])
    pts.push(new THREE.Vector2(r,y));
  const tex=canvasTex((g,w,h)=>{g.fillStyle='#f3ead8';g.fillRect(0,0,w,h);
    g.fillStyle=band;g.fillRect(0,h*0.42,w,h*0.2);
    g.fillStyle='#f3ead8';for(let i=0;i<8;i++){g.beginPath();
      g.moveTo(i*w/8,h*0.62);g.lineTo(i*w/8+w/16,h*0.42);g.lineTo((i+1)*w/8,h*0.62);g.fill();}});
  const m=new THREE.Mesh(new THREE.LatheGeometry(pts,20),
    new THREE.MeshStandardMaterial({map:tex,roughness:0.55}));
  m.scale.setScalar(s);m.position.set(x,groundHeight(x,z),z);
  m.castShadow=true;m.receiveShadow=true;scene.add(m);colliders.push({x,z,r:0.55*s});
}
function makeCactus(x,z,s=1){
  const g=new THREE.Group(),mat=new THREE.MeshStandardMaterial({color:0x4e9a4e,roughness:0.8});
  const trunk=new THREE.Mesh(new THREE.CapsuleGeometry(0.34,1.7,6,12),mat);trunk.position.y=1.15;g.add(trunk);
  for(const [sx,sy] of [[-0.55,1.25],[0.55,1.55]]){
    const arm=new THREE.Mesh(new THREE.CapsuleGeometry(0.2,0.75,6,10),mat);
    arm.position.set(sx,sy,0);g.add(arm);
    const join=new THREE.Mesh(new THREE.CylinderGeometry(0.18,0.18,0.55,10),mat);
    join.rotation.z=Math.PI/2;join.position.set(sx*0.62,sy-0.42,0);g.add(join);
  }
  const flowerMat=new THREE.MeshStandardMaterial({color:0xff8fb8,roughness:0.6});
  for(const [fx,fy] of [[0,2.35],[-0.55,1.95],[0.55,2.25]]){
    const f=new THREE.Mesh(new THREE.SphereGeometry(0.16,10,8),flowerMat);
    f.position.set(fx,fy,0);f.scale.y=0.6;g.add(f);
  }
  g.traverse(m=>{if(m.isMesh){m.castShadow=true;m.receiveShadow=true;}});
  g.scale.setScalar(s);g.position.set(x,groundHeight(x,z),z);g.rotation.y=rand(0,6.28);
  scene.add(g);colliders.push({x,z,r:0.5*s});
}
function makePalm(x,z,s=1,lean=0.16){
  const g=new THREE.Group();
  const trunkMat=new THREE.MeshStandardMaterial({map:window.__tex.wood,color:0xc9a06a,roughness:1});
  let px=0,py=0;
  for(let i=0;i<5;i++){
    const seg=new THREE.Mesh(new THREE.CylinderGeometry(0.3-i*0.03,0.34-i*0.03,1.05,9),trunkMat);
    seg.position.set(px,py+0.5,0);seg.rotation.z=-lean;g.add(seg);
    px+=Math.sin(lean)*1.0;py+=Math.cos(lean)*1.0;
  }
  const leafMat=new THREE.MeshStandardMaterial({color:0x3f9e4d,roughness:0.85,side:THREE.DoubleSide});
  for(let i=0;i<8;i++){
    const leaf=new THREE.Mesh(new THREE.ConeGeometry(0.42,3.1,6),leafMat);
    const a=i/8*Math.PI*2;
    leaf.position.set(px+Math.cos(a)*1.25,py+0.55,Math.sin(a)*1.25);
    leaf.rotation.set(Math.sin(a)*1.25,0,-Math.cos(a)*1.25);
    leaf.scale.z=0.28;g.add(leaf);
  }
  for(let i=0;i<3;i++){
    const nut=new THREE.Mesh(new THREE.SphereGeometry(0.24,10,8),
      new THREE.MeshStandardMaterial({color:0x8a6238,roughness:0.9}));
    nut.position.set(px+rand(-0.3,0.3),py-0.15,rand(-0.3,0.3));g.add(nut);
  }
  g.traverse(m=>{if(m.isMesh){m.castShadow=true;m.receiveShadow=true;}});
  g.scale.setScalar(s);g.position.set(x,groundHeight(x,z),z);g.rotation.y=rand(0,6.28);
  scene.add(g);colliders.push({x,z,r:0.55*s});
}
function makeSign(x,z,rotY=0){
  const g=new THREE.Group();
  const woodMat=new THREE.MeshStandardMaterial({map:window.__tex.wood,color:0xb98a56,roughness:1});
  const post=new THREE.Mesh(new THREE.CylinderGeometry(0.09,0.11,1.7,8),woodMat);
  post.position.y=0.85;g.add(post);
  const board=new THREE.Mesh(new THREE.BoxGeometry(1.25,0.62,0.09),woodMat);
  board.position.y=1.45;g.add(board);
  g.traverse(m=>{if(m.isMesh){m.castShadow=true;m.receiveShadow=true;}});
  g.position.set(x,groundHeight(x,z),z);g.rotation.y=rotY;scene.add(g);
  colliders.push({x,z,r:0.35});
}
function makeDockBoat(){
  const woodMat=new THREE.MeshStandardMaterial({map:window.__tex.wood,color:0xffffff,roughness:0.95});
  const darkWood=new THREE.MeshStandardMaterial({map:window.__tex.wood,color:0xd8b088,roughness:1});
  // cau tau go keo ra bien phia dong nam bai bien
  const dock=new THREE.Group();
  for(let i=0;i<9;i++){
    const plank=new THREE.Mesh(new THREE.BoxGeometry(2.6,0.16,0.92),i%2?woodMat:darkWood);
    plank.position.set(0,0.55,i*0.98);dock.add(plank);
    for(const sx of [-1.15,1.15]){
      const post=new THREE.Mesh(new THREE.CylinderGeometry(0.14,0.16,1.7,9),darkWood);
      post.position.set(sx,-0.1,i*0.98);dock.add(post);
    }
  }
  dock.position.set(-9.8,0,34.2);dock.rotation.y=Math.PI/2-0.1;
  dock.traverse(m=>{if(m.isMesh){m.castShadow=true;m.receiveShadow=true;}});
  scene.add(dock);
  // thuyen buom canh cau tau
  const boat=new THREE.Group();
  const hullShape=new THREE.Shape();
  hullShape.moveTo(-2.5,0.9);hullShape.quadraticCurveTo(-2.2,0.1,-1.1,-0.25);
  hullShape.lineTo(1.5,-0.25);hullShape.quadraticCurveTo(2.6,0.15,2.9,1.15);
  hullShape.lineTo(2.2,1.05);hullShape.quadraticCurveTo(0,0.55,-1.9,0.95);hullShape.closePath();
  const hull=new THREE.Mesh(new THREE.ExtrudeGeometry(hullShape,{depth:1.7,bevelEnabled:true,bevelSize:0.22,bevelThickness:0.22,bevelSegments:2}),
    new THREE.MeshStandardMaterial({map:window.__tex.wood,color:0xe0aa68,roughness:0.85}));
  hull.position.z=-0.85;boat.add(hull);
  const deck=new THREE.Mesh(new THREE.BoxGeometry(4.3,0.14,1.55),
    new THREE.MeshStandardMaterial({map:window.__tex.wood,color:0xd8ae74,roughness:0.9}));
  deck.position.set(0.1,0.82,0);boat.add(deck);
  const mast=new THREE.Mesh(new THREE.CylinderGeometry(0.09,0.12,5.4,9),darkWood);
  mast.position.set(0.3,3.4,0);boat.add(mast);
  const sailTex=canvasTex((g,w,h)=>{g.fillStyle='#f7f1e2';g.fillRect(0,0,w,h);
    g.fillStyle='#c0392b';g.fillRect(0,0,w,h*0.16);
    g.strokeStyle='#c0392b';g.lineWidth=13;g.beginPath();g.arc(w/2,h*0.58,52,0,7);g.stroke();
    g.fillStyle='#e67e22';g.beginPath();g.arc(w/2,h*0.58,24,0,7);g.fill();
    g.strokeStyle='#2a9d8f';g.lineWidth=9;g.beginPath();g.arc(w/2,h*0.58,72,0,7);g.stroke();});
  const sailShape=new THREE.Shape();
  sailShape.moveTo(0,0);sailShape.quadraticCurveTo(1.9,0.7,2.15,2.2);
  sailShape.quadraticCurveTo(1.1,3.4,0,3.9);sailShape.closePath();
  const sail=new THREE.Mesh(new THREE.ShapeGeometry(sailShape,12),
    new THREE.MeshStandardMaterial({map:sailTex,side:THREE.DoubleSide,roughness:0.85}));
  sail.position.set(0.42,1.5,0);boat.add(sail);
  const boom=new THREE.Mesh(new THREE.CylinderGeometry(0.06,0.06,2.5,8),darkWood);
  boom.rotation.z=Math.PI/2-0.18;boom.position.set(1.45,1.62,0);boat.add(boom);
  boat.traverse(m=>{if(m.isMesh){m.castShadow=true;m.receiveShadow=true;}});
  boat.scale.setScalar(0.85);boat.position.set(-9.6,-0.3,39.2);boat.rotation.y=0.45;
  scene.add(boat);
  window.__boat=boat;
}
async function buildProps(){
  // bac thang da noi tang o hanh lang duong chinh
  const stepMat=new THREE.MeshStandardMaterial({map:window.__tex.rock,color:0xe8cfa4,roughness:1});
  const stepTopMat=new THREE.MeshStandardMaterial({map:window.__tex.cobble,color:0xf2e2c0,roughness:0.95});
  for(const bz of STAIR_Z){
    const lowH=groundHeight(0,bz+2.2),highH=groundHeight(0,bz-2.2),rise=(highH-lowH)/6;
    for(let i=0;i<6;i++){
      const step=new THREE.Mesh(new THREE.BoxGeometry(4.7,rise*(i+1)+0.12,0.66),
        [stepMat,stepMat,stepTopMat,stepMat,stepMat,stepMat]);
      step.position.set(0,lowH+(rise*(i+1)+0.12)/2-0.06,bz+1.55-i*0.6);
      step.castShadow=true;step.receiveShadow=true;scene.add(step);
    }
    for(const sx of [-2.6,2.6]){
      const cheek=new THREE.Mesh(new THREE.BoxGeometry(0.55,highH-lowH+0.5,4.1),stepMat);
      cheek.position.set(sx,lowH+(highH-lowH+0.5)/2-0.2,bz+0.1);
      cheek.castShadow=true;cheek.receiveShadow=true;scene.add(cheek);
    }
  }
  makeDockBoat();
  makePot(-3.4,39.5,1.15,'#2a9d8f');makePot(-4.4,38.6,0.9,'#d97b36');
  makePot(6.8,21.5,1.1,'#d97b36');makePot(7.7,22.4,0.85,'#2a9d8f');
  makePot(-6.9,15.8,1.05,'#2a9d8f');makePot(4.2,5.8,1,'#d97b36');
  makePot(-4.6,-33.5,1.1,'#8a4b8f');makePot(5.2,-58.5,1.15,'#2a9d8f');
  makePot(-5.2,-58.5,1.15,'#d97b36');
  makeCactus(12.5,30,1.25);makeCactus(-13,35,1.05);makeCactus(13.5,-38,1.15);
  makeCactus(-13.5,-58,1.2);makeCactus(12,-70,1);
  makePalm(-9,42.5,1.15);makePalm(13.8,36,1.05,-0.2);makePalm(-13.5,28.5,1);
  makePalm(12.5,-12,1.1);makePalm(-12.8,-18,1,-0.18);
  makeSign(3.4,27.5,0.3);makeSign(-3.4,5.5,-0.3);makeSign(3.4,-28.5,0.2);
  makeSign(-3.6,-54.5,-0.2);
}

let gateGroup=null,gateDoor=null,gateOpen=false,gateAnim=0;

/* ================= characters ================= */
function makeActor(gltf,scale=1){
  const model=SkeletonUtils.clone(gltf.scene);
  model.traverse(m=>{if(m.isMesh){m.castShadow=true;m.receiveShadow=true;m.frustumCulled=false;}});
  const group=new THREE.Group();group.add(model);group.scale.setScalar(scale);
  const blob=new THREE.Mesh(new THREE.CircleGeometry(0.62,24),
    new THREE.MeshBasicMaterial({color:0x10240f,transparent:true,opacity:0.32,depthWrite:false}));
  blob.rotation.x=-Math.PI/2;blob.position.y=0.04;group.add(blob);
  scene.add(group);
  const mixer=new THREE.AnimationMixer(model);
  const actions={};
  for(const clip of gltf.animations)actions[clip.name]=mixer.clipAction(clip);
  let current=null;
  function play(name,{fade=0.18,once=false,speed=1}={}){
    const a=actions[name]||actions['Idle'];if(!a)return null;
    if(current===a&&!once)return a;
    a.reset();a.setEffectiveTimeScale(speed);
    a.setLoop(once?THREE.LoopOnce:THREE.LoopRepeat,once?1:Infinity);
    a.clampWhenFinished=once;
    if(current&&current!==a){a.crossFadeFrom(current,fade,true);}
    a.play();current=a;return a;
  }
  return {group,model,mixer,actions,play,
    get currentName(){return current?current.getClip().name:null;}};
}

const state={
  started:false,over:false,quest:0,kills:0,coins:0,
  playerHp:100,playerMax:100,switchOn:false,bossActive:false,bossDead:false,
};
const QUESTS=[
  'Nhiệm vụ: Vào làng nói chuyện với Trưởng làng (áo choàng tím)',
  'Nhiệm vụ: Đánh bại 3 quái xương trong rừng phía bắc',
  'Nhiệm vụ: Vào hang gạt công tắc mở cổng đền',
  'Nhiệm vụ: Lên đền đánh bại Xương Vương!',
  'Đảo Ngọc đã yên bình!',
];
const $=id=>document.getElementById(id);
function setQuest(q){state.quest=q;$('quest').textContent=QUESTS[q];}
let toastTimer=0;
function toast(msg,sec=2.6){const t=$('toast');t.textContent=msg;t.style.opacity=1;toastTimer=sec;}
function addCoins(n){state.coins+=n;$('coins').textContent=state.coins;}
function updateHp(){
  $('hpBar').style.width=clamp(state.playerHp/state.playerMax*100,0,100)+'%';
  const hearts=document.querySelectorAll('#hearts .heart');
  hearts.forEach((h,i)=>{h.classList.toggle('off',state.playerHp<=(i)*25);});
}
let energy=100;
function updateEnergy(dt){
  energy=clamp(energy+dt*26,0,100);
  const el=$('energyBar');if(el)el.style.width=energy+'%';
}
const QUEST_TARGETS=[[1.8,14.2],[0,-14],[0,-50.5],[0,-73],[0,-73]];
let minimapT=0;
function drawMinimap(dt){
  minimapT-=dt;if(minimapT>0)return;minimapT=0.12;
  const cv=$('minimap');if(!cv)return;
  const g=cv.getContext('2d'),W=cv.width,H=cv.height;
  const mx=x=>(x+22)/44*W, mz=z=>(z+82)/128*H;
  g.clearRect(0,0,W,H);
  g.fillStyle='#2e7fb8';g.fillRect(0,0,W,H);
  const zones=[[46,26,'#f0d69c'],[26,4,'#7fbc55'],[4,-30,'#4c8f42'],[-30,-52,'#8a7358'],[-52,-82,'#e2cd9e']];
  for(const [z1,z2,c] of zones){g.fillStyle=c;g.fillRect(mx(-16.5),mz(z2),mx(16.5)-mx(-16.5),mz(z1)-mz(z2));}
  g.strokeStyle='rgba(255,244,214,.9)';g.lineWidth=3;g.beginPath();
  for(let z=44;z>=-79;z-=4){const x=Math.sin(z*0.35)*0.35;z===44?g.moveTo(mx(x),mz(z)):g.lineTo(mx(x),mz(z));}
  g.stroke();
  g.fillStyle='#c0392b';
  for(const e of enemies)if(!e.dead&&dist(e.x,e.z,P.x,P.z)<22){g.beginPath();g.arc(mx(e.x),mz(e.z),2.6,0,7);g.fill();}
  const [tx,tz]=QUEST_TARGETS[state.quest]||[0,0];
  g.fillStyle='#ffcf3f';g.strokeStyle='#8a5a00';g.lineWidth=1.5;
  g.beginPath();g.arc(mx(tx),mz(tz),4.5+Math.sin(performance.now()/240)*1.2,0,7);g.fill();g.stroke();
  g.save();g.translate(mx(P.x),mz(P.z));g.rotate(Math.atan2(Math.sin(P.angle),-Math.cos(P.angle)));
  g.fillStyle='#fff';g.strokeStyle='#1565c0';g.lineWidth=1.6;
  g.beginPath();g.moveTo(0,-6);g.lineTo(4.4,5);g.lineTo(0,2.6);g.lineTo(-4.4,5);g.closePath();g.fill();g.stroke();g.restore();
}

/* audio synth */
let AC=null;
function beep(freq,dur=0.12,type='square',vol=0.12,slide=0){
  try{
    AC=AC||new (window.AudioContext||window.webkitAudioContext)();
    const o=AC.createOscillator(),g=AC.createGain();
    o.type=type;o.frequency.value=freq;
    if(slide)o.frequency.exponentialRampToValueAtTime(Math.max(30,freq+slide),AC.currentTime+dur);
    g.gain.setValueAtTime(vol,AC.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001,AC.currentTime+dur);
    o.connect(g).connect(AC.destination);o.start();o.stop(AC.currentTime+dur);
  }catch(e){}
}
const sfx={
  swing:()=>beep(620,0.09,'sawtooth',0.05,-420),
  hit:()=>beep(180,0.1,'square',0.14,-90),
  hurt:()=>beep(240,0.16,'square',0.15,-140),
  coin:()=>{beep(990,0.08,'sine',0.12);setTimeout(()=>beep(1320,0.12,'sine',0.12),70);},
  die:()=>beep(320,0.4,'sawtooth',0.1,-260),
  talk:()=>beep(520,0.07,'sine',0.08,120),
  switchOn:()=>{beep(440,0.1,'square',0.1);setTimeout(()=>beep(880,0.18,'square',0.1),110);},
  win:()=>[523,659,784,1046].forEach((f,i)=>setTimeout(()=>beep(f,0.22,'triangle',0.14),i*140)),
};

/* particles */
const particles=[];
const pGeo=new THREE.BoxGeometry(0.14,0.14,0.14);
function burst(x,y,z,color,n=14,speed=3.4){
  const m=new THREE.MeshBasicMaterial({color});
  for(let i=0;i<n;i++){
    const p=new THREE.Mesh(pGeo,m);
    p.position.set(x,y,z);
    p.userData={vx:rand(-1,1)*speed,vy:rand(1.5,4.2),vz:rand(-1,1)*speed,life:rand(0.4,0.8)};
    scene.add(p);particles.push(p);
  }
}
const fxRings=[];
function slashArc(x,y,z,angle){
  const geo=new THREE.RingGeometry(1.1,2.7,28,1,-0.85,1.7);
  const m=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({color:0x9fe8ff,transparent:true,opacity:0.6,side:THREE.DoubleSide,depthWrite:false,blending:THREE.AdditiveBlending}));
  m.rotation.x=-Math.PI/2;m.rotation.z=angle-Math.PI/2;
  m.position.set(x,y+1.15,z);scene.add(m);
  fxRings.push({m,life:0.22,max:0.22,grow:1.7});
}
function shockRing(x,y,z,color=0xff9a3d,maxR=5.4){
  const m=new THREE.Mesh(new THREE.RingGeometry(0.85,1,40),
    new THREE.MeshBasicMaterial({color,transparent:true,opacity:0.8,side:THREE.DoubleSide,depthWrite:false,blending:THREE.AdditiveBlending}));
  m.rotation.x=-Math.PI/2;m.position.set(x,y+0.25,z);scene.add(m);
  fxRings.push({m,life:0.5,max:0.5,grow:maxR});
}
function updateFxRings(dt){
  for(let i=fxRings.length-1;i>=0;i--){
    const f=fxRings[i];f.life-=dt;
    if(f.life<=0){scene.remove(f.m);f.m.geometry.dispose();f.m.material.dispose();fxRings.splice(i,1);continue;}
    const t=1-f.life/f.max,s=0.4+f.grow*t;
    f.m.scale.set(s,s,s);f.m.material.opacity=0.85*(1-t);
  }
}
function updateParticles(dt){
  for(let i=particles.length-1;i>=0;i--){
    const p=particles[i],u=p.userData;u.life-=dt;
    if(u.life<=0){scene.remove(p);particles.splice(i,1);continue;}
    u.vy-=9*dt;p.position.x+=u.vx*dt;p.position.y+=u.vy*dt;p.position.z+=u.vz*dt;
    p.rotation.x+=dt*7;p.rotation.y+=dt*9;
  }
}

/* ================= player / npcs / enemies ================= */
let player=null;
const P={x:0,z:41,angle:Math.PI,speed:6.4,atkCd:0,rollT:0,rollCd:0,hurtT:0,dead:false,atkAnimT:0};
const enemies=[],npcs=[],interactables=[];

async function spawnPlayer(){
  const gltf=await loadAsset('Knight.glb');
  player=makeActor(gltf,1.06);
  player.group.position.set(P.x,groundHeight(P.x,P.z),P.z);
  player.play('Idle');
}
async function spawnNpc(file,x,z,name,lines,faceAngle=Math.PI){
  const gltf=await loadAsset(file);
  const a=makeActor(gltf,1.04);
  a.group.position.set(x,groundHeight(x,z),z);
  a.group.rotation.y=faceAngle;
  a.play('Idle');
  const npc={actor:a,x,z,name,lines,talked:false};
  npcs.push(npc);
  interactables.push({x,z,r:2.6,label:'Nói chuyện với '+name,action:()=>talkTo(npc)});
  colliders.push({x,z,r:0.7});
  return npc;
}
let dialogNpc=null,dialogIdx=0;
function talkTo(npc){
  dialogNpc=npc;dialogIdx=0;sfx.talk();
  npc.actor.play('Wave',{once:true});
  showDialog();
}
function showDialog(){
  if(!dialogNpc)return;
  $('dialog').style.display='block';
  $('dlgName').textContent=dialogNpc.name;
  $('dlgText').textContent=dialogNpc.lines[dialogIdx];
}
function advanceDialog(){
  if(!dialogNpc)return false;
  dialogIdx++;sfx.talk();
  if(dialogIdx>=dialogNpc.lines.length){
    const npc=dialogNpc;dialogNpc=null;$('dialog').style.display='none';
    if(npc.name==='Trưởng làng'&&state.quest===0){
      setQuest(1);toast('Trưởng làng nhờ diệt quái xương trong rừng!');
      addCoins(10);sfx.coin();
    }
    npc.talked=true;
  }else showDialog();
  return true;
}

const ENEMY_TYPES={
  minion:{file:'Skeleton_Minion.glb',hp:34,speed:2.6,dmg:8,scale:1.18,coins:6,name:'Xương nhỏ'},
  rogue:{file:'Skeleton_Rogue.glb',hp:46,speed:3.4,dmg:11,scale:1.22,coins:10,name:'Xương trộm'},
  warrior:{file:'Skeleton_Warrior.glb',hp:70,speed:2.7,dmg:15,scale:1.3,coins:16,name:'Xương chiến'},
  mage:{file:'Skeleton_Mage.glb',hp:52,speed:2.4,dmg:13,scale:1.22,coins:18,name:'Xương pháp sư'},
  boss:{file:'Skeleton_Warrior.glb',hp:420,speed:2.9,dmg:22,scale:2.05,coins:200,name:'Xương Vương'},
};
async function spawnEnemy(type,x,z){
  const cfg=ENEMY_TYPES[type];
  const gltf=await loadAsset(cfg.file);
  const a=makeActor(gltf,cfg.scale);
  a.group.position.set(x,groundHeight(x,z),z);
  a.play('Idle');
  // hp bar
  const bar=new THREE.Group();
  const bg=new THREE.Mesh(new THREE.PlaneGeometry(1.15,0.16),new THREE.MeshBasicMaterial({color:0x20140c,side:THREE.DoubleSide}));
  const fg=new THREE.Mesh(new THREE.PlaneGeometry(1.08,0.11),new THREE.MeshBasicMaterial({color:0x7ee06a,side:THREE.DoubleSide}));
  fg.position.z=0.01;bar.add(bg,fg);bar.position.y=2.25*cfg.scale;
  a.group.add(bar);
  const e={type,cfg,actor:a,x,z,homeX:x,homeZ:z,hp:cfg.hp,maxHp:cfg.hp,angle:rand(0,6.28),
           atkCd:rand(0.4,1.2),hurtT:0,dead:false,bar,barFg:fg,wanderT:rand(1,3),wx:x,wz:z,aggro:false,
           bossPhase:1,specialCd:4};
  enemies.push(e);
  return e;
}
async function spawnAll(){
  await spawnPlayer();
  await spawnNpc('Mage.glb',1.8,14.2,'Trưởng làng',[
    'Cháu đến đúng lúc lắm! Xương Vương chiếm đền ngọc, quái xương tràn xuống rừng rồi.',
    'Hãy đánh bại 3 con quái xương trong rừng phía bắc để mở đường vào hang.',
    'Trong hang có công tắc mở cổng đền. Cẩn thận nhé, hiệp sĩ!',
  ]);
  await spawnNpc('Rogue.glb',-3.4,17.5,'Thợ săn',[
    'Chém bằng nút CHÉM, né đòn bằng LĂN. Lăn đúng lúc thì không mất máu đâu.',
    'Rương trong rừng và hang có xu đấy, nhớ mở nhé!',
  ],2.4);
  await spawnNpc('Barbarian.glb',3.8,8.6,'Thợ rèn',[
    'Kiếm của cháu còn tốt. Đánh quái rơi xu, gom lại mua giáp sau nhé!',
  ],-2.2);
  // beach + forest + cave + temple enemies
  await spawnEnemy('minion',6,35);
  await spawnEnemy('minion',-6,-6);
  await spawnEnemy('rogue',6.5,-11);
  await spawnEnemy('minion',-5.5,-21);
  await spawnEnemy('warrior',5,-26);
  await spawnEnemy('rogue',-7,-38);
  await spawnEnemy('mage',7,-44);
  await spawnEnemy('warrior',-6,-49);
  await spawnEnemy('rogue',-8,-64);
  await spawnEnemy('mage',8,-67);
  boss=await spawnEnemy('boss',0,-73);
  boss.bar.visible=false;
  // chests
  await makeChest(-9.5,-13,30);
  await makeChest(9,-47,50);
  await makeChest(-8,30,20);
  // switch in cave
  await makeSwitch(0,-50.5);
}
let boss=null;
async function makeChest(x,z,coins){
  const gltf=await loadAsset('chest_gold.glb');
  const o=cloneStatic(gltf);o.scale.setScalar(1.05);o.rotation.y=rand(0,6.28);
  o.position.set(x,groundHeight(x,z),z);scene.add(o);
  colliders.push({x,z,r:0.9});
  const item={x,z,r:2.6,label:'Mở rương',opened:false,
    action(){ if(item.opened)return;item.opened=true;
      o.rotation.x=-0.5;addCoins(coins);sfx.coin();
      burst(x,groundHeight(x,z)+1.2,z,0xffd34d,22,3);
      toast('Mở rương! +'+coins+' xu'); }};
  interactables.push(item);
}
let switchLever=null;
async function makeSwitch(x,z){
  const base=await place('pillar.gltf.glb',x,z,{scale:0.85,collide:0.8});
  const gltf=await loadAsset('sword_shield.gltf.glb');
  switchLever=cloneStatic(gltf);switchLever.scale.setScalar(1.1);
  switchLever.position.set(x,groundHeight(x,z)+1.5,z);
  switchLever.rotation.z=0.7;scene.add(switchLever);
  const pl=new THREE.PointLight(0x66ffcc,10,10,1.8);
  pl.position.set(x,groundHeight(x,z)+2.4,z);scene.add(pl);
  interactables.push({x,z,r:2.8,label:'Gạt công tắc',action(){
    if(state.switchOn){toast('Công tắc đã gạt rồi');return;}
    if(state.quest<2){toast('Cổng đền chưa phản ứng... Diệt quái rừng trước đã!');return;}
    state.switchOn=true;gateOpen=true;sfx.switchOn();
    switchLever.rotation.z=-0.7;
    burst(x,groundHeight(x,z)+2,z,0x66ffcc,26,3.6);
    setQuest(3);toast('Cổng đền đã mở! Lên đền đánh Xương Vương!',3.4);
  }});
}

/* ================= input: joystick + buttons (multi-touch, tách ngón) ================= */
const joy={x:0,y:0,id:null};
const joyBase=$('joyBase'),joyKnob=$('joyKnob');
function joySet(dx,dy){
  const max=42,len=Math.hypot(dx,dy);
  if(len>max){dx*=max/len;dy*=max/len;}
  joyKnob.style.transform=`translate(calc(-50% + ${dx}px),calc(-50% + ${dy}px))`;
  joy.x=dx/max;joy.y=dy/max;
  if(Math.hypot(joy.x,joy.y)<0.14){joy.x=0;joy.y=0;}
}
joyBase.addEventListener('pointerdown',e=>{
  if(joy.id!==null)return;joy.id=e.pointerId;
  try{joyBase.setPointerCapture(e.pointerId);}catch(err){}
  const r=joyBase.getBoundingClientRect();
  joySet(e.clientX-(r.left+r.width/2),e.clientY-(r.top+r.height/2));
  e.preventDefault();
});
joyBase.addEventListener('pointermove',e=>{
  if(e.pointerId!==joy.id)return;
  const r=joyBase.getBoundingClientRect();
  joySet(e.clientX-(r.left+r.width/2),e.clientY-(r.top+r.height/2));
});
const joyEnd=e=>{if(e.pointerId===joy.id){joy.id=null;joySet(0,0);}};
joyBase.addEventListener('pointerup',joyEnd);
joyBase.addEventListener('pointercancel',joyEnd);

const keys={};
addEventListener('keydown',e=>{keys[e.code]=true;
  if(e.code==='KeyJ'||e.code==='Space')doAttack();
  if(e.code==='KeyK'||e.code==='ShiftLeft')doRoll();
  if(e.code==='KeyE')doInteract();
});
addEventListener('keyup',e=>keys[e.code]=false);
function bindBtn(id,fn){
  const el=$(id);
  el.addEventListener('pointerdown',e=>{e.preventDefault();fn();});
}
bindBtn('btnAtk',()=>doAttack());
bindBtn('btnRoll',()=>doRoll());
bindBtn('btnAct',()=>doInteract());

/* ================= combat ================= */
function nearestInteract(){
  let best=null,bd=1e9;
  for(const it of interactables){
    const d=dist(P.x,P.z,it.x,it.z);
    if(d<it.r&&d<bd){bd=d;best=it;}
  }
  return best;
}
function doInteract(){
  if(!state.started||state.over)return;
  if(advanceDialog())return;
  const it=nearestInteract();
  if(it)it.action();
  else toast('Không có gì để tương tác ở đây',1.4);
}
function doAttack(){
  if(!state.started||state.over||P.dead||P.atkCd>0||dialogNpc)return;
  P.atkCd=0.42;P.atkAnimT=0.42;sfx.swing();
  slashArc(P.x,groundHeight(P.x,P.z),P.z,P.angle);
  player.play(Math.random()<0.5?'1H_Melee_Attack_Chop':'1H_Melee_Attack_Slice_Diagonal',{once:true,speed:1.5});
  const fx=Math.sin(P.angle),fz=Math.cos(P.angle);
  let hitAny=false;
  for(const e of enemies){
    if(e.dead)continue;
    const d=dist(P.x,P.z,e.x,e.z);
    const reach=e.type==='boss'?4.4:2.9;
    if(d>reach)continue;
    const dot=((e.x-P.x)*fx+(e.z-P.z)*fz)/(d||1);
    if(dot<0.05&&d>1.2)continue;
    damageEnemy(e,rand(16,24),fx,fz);hitAny=true;
  }
  if(hitAny)sfx.hit();
}
function doRoll(){
  if(!state.started||state.over||P.dead||P.rollCd>0||dialogNpc)return;
  if(energy<25){toast('Hết năng lượng, chờ hồi!',1.2);return;}
  energy-=25;
  P.rollT=0.42;P.rollCd=0.75;
  player.play('Dodge_Forward',{once:true,speed:1.6});
  beep(300,0.12,'sine',0.06,200);
}
function damageEnemy(e,dmg,fx,fz){
  e.hp-=dmg;e.hurtT=0.28;e.aggro=true;
  const kb=e.type==='boss'?0.15:0.85;
  e.x+=fx*kb;e.z+=fz*kb;
  burst(e.x,groundHeight(e.x,e.z)+1.4*e.cfg.scale,e.z,0xffffff,10,2.6);
  if(e.hp<=0&&!e.dead){
    e.dead=true;e.hp=0;
    e.actor.play('Death_A',{once:true});
    e.bar.visible=false;sfx.die();
    burst(e.x,groundHeight(e.x,e.z)+1.2,e.z,0xffd34d,26,4);
    addCoins(e.cfg.coins);sfx.coin();
    toast('Hạ '+e.cfg.name+'! +'+e.cfg.coins+' xu');
    if(e.type==='boss')onBossDead();
    else if(state.quest===1&&e.z<4&&e.z>-30){
      state.kills++;
      if(state.kills>=3){setQuest(2);toast('Đủ 3 quái rừng! Vào hang gạt công tắc mở cổng đền',3.4);}
      else toast('Quái rừng: '+state.kills+'/3');
    }
    setTimeout(()=>{scene.remove(e.actor.group);},2600);
  }else{
    e.actor.play('Hit_A',{once:true,speed:1.4});
  }
  updateBossBar();
}
function hurtPlayer(dmg,fromX,fromZ){
  if(P.dead||state.over||P.rollT>0)return; // lăn = né, không mất máu
  state.playerHp-=dmg;P.hurtT=0.35;updateHp();sfx.hurt();
  burst(P.x,groundHeight(P.x,P.z)+1.4,P.z,0xff5a5a,12,2.8);
  const d=dist(P.x,P.z,fromX,fromZ)||1;
  P.x+=(P.x-fromX)/d*0.7;P.z+=(P.z-fromZ)/d*0.7;
  if(state.playerHp<=0){
    state.playerHp=0;P.dead=true;updateHp();
    player.play('Death_A',{once:true});
    setTimeout(()=>endGame(false),1100);
  }else player.play('Hit_A',{once:true,speed:1.5});
}
function updateBossBar(){
  if(!boss)return;
  $('bossBar').style.width=clamp(boss.hp/boss.maxHp*100,0,100)+'%';
}
function onBossDead(){
  state.bossDead=true;sfx.win();
  setQuest(4);
  setTimeout(()=>endGame(true),1600);
}
function endGame(win){
  if(state.over)return;state.over=true;
  $('endTitle').textContent=win?'THẮNG! 🏆':'THUA RỒI...';
  $('endText').textContent=win
    ?`Xương Vương đã ngã, đền ngọc trở về với đảo! Bạn gom được ${state.coins} xu.`
    :'Hiệp sĩ ngã xuống... Đứng dậy thử lại nhé!';
  $('endScreen').style.display='flex';
  if(win&&player)player.play('Cheer',{once:false});
}
$('againBtn').addEventListener('click',()=>location.reload());

/* ================= movement & AI ================= */
function collide(x,z,r=0.55){
  x=clamp(x,WORLD.minX,WORLD.maxX);z=clamp(z,WORLD.minZ,WORLD.maxZ);
  for(const c of colliders){
    const d=dist(x,z,c.x,c.z),min=c.r+r;
    if(d<min&&d>0.001){x=c.x+(x-c.x)/d*min;z=c.z+(z-c.z)/d*min;}
  }
  // temple gate wall at z=-56 (chặn khi chưa gạt công tắc)
  if(!gateOpen&&Math.abs(z+56)<0.9&&Math.abs(x)<11){
    z=z>-56?-55.1:-56.9;
  }
  return [x,z];
}
function updatePlayer(dt){
  P.atkCd-=dt;P.rollCd-=dt;P.hurtT-=dt;P.atkAnimT-=dt;
  if(P.rollT>0)P.rollT-=dt;
  let mx=joy.x,mz=joy.y;
  if(keys.KeyA||keys.ArrowLeft)mx-=1;
  if(keys.KeyD||keys.ArrowRight)mx+=1;
  if(keys.KeyW||keys.ArrowUp)mz-=1;
  if(keys.KeyS||keys.ArrowDown)mz+=1;
  const len=Math.hypot(mx,mz);
  const moving=len>0.14&&!dialogNpc&&!P.dead;
  if(moving){
    mx/=Math.max(1,len);mz/=Math.max(1,len);
    const targetAngle=Math.atan2(mx,mz);
    let da=targetAngle-P.angle;
    while(da>Math.PI)da-=Math.PI*2;while(da<-Math.PI)da+=Math.PI*2;
    P.angle+=da*Math.min(1,dt*14);
    const sp=P.speed*(P.rollT>0?1.85:1)*(P.atkAnimT>0?0.35:1);
    let nx=P.x+Math.sin(P.angle)*sp*dt*Math.min(1,len+0.25);
    let nz=P.z+Math.cos(P.angle)*sp*dt*Math.min(1,len+0.25);
    [nx,nz]=tryMove(P.x,P.z,nx,nz);[nx,nz]=collide(nx,nz);P.x=nx;P.z=nz;
    if(P.rollT<=0&&P.atkAnimT<=0&&P.hurtT<=0)
      player.play(len>0.75?'Running_A':'Walking_A',{speed:len>0.75?1.05:1.15});
  }else if(P.rollT>0){
    let nx=P.x+Math.sin(P.angle)*P.speed*1.7*dt;
    let nz=P.z+Math.cos(P.angle)*P.speed*1.7*dt;
    [nx,nz]=tryMove(P.x,P.z,nx,nz);[nx,nz]=collide(nx,nz);P.x=nx;P.z=nz;
  }else if(P.atkAnimT<=0&&P.hurtT<=0&&!P.dead){
    player.play('Idle');
  }
  // gate hint
  if(!gateOpen&&Math.abs(P.z+54.6)<1.2&&Math.abs(P.x)<3&&state.quest>=2&&toastTimer<=0)
    toast('Cổng đền khóa. Gạt công tắc trong hang trước!',2);
  player.group.position.set(P.x,groundHeight(P.x,P.z),P.z);
  player.group.rotation.y=P.angle;
  player.mixer.update(dt);
}
function updateEnemies(dt){
  for(const e of enemies){
    e.actor.mixer.update(dt);
    if(e.dead)continue;
    e.atkCd-=dt;e.hurtT-=dt;
    const d=dist(e.x,e.z,P.x,P.z);
    const aggroRange=e.type==='boss'?17:11;
    if(d<aggroRange&&state.started&&!P.dead)e.aggro=true;
    if(e.type==='boss'&&e.aggro&&!state.bossActive){
      state.bossActive=true;$('bossWrap').style.display='block';updateBossBar();
      toast('XƯƠNG VƯƠNG GIỮ ĐỀN xuất hiện!',3);
      beep(90,0.7,'sawtooth',0.16,60);
    }
    // hp bar face camera + width
    e.barFg.scale.x=clamp(e.hp/e.maxHp,0,1);
    e.barFg.position.x=-(1-e.barFg.scale.x)*0.54;
    e.bar.quaternion.copy(camera.quaternion);
    let moveX=0,moveZ=0,speed=0;
    if(e.aggro&&!P.dead){
      const reach=e.type==='boss'?3.4:1.9;
      e.angle=Math.atan2(P.x-e.x,P.z-e.z);
      if(d>reach){moveX=Math.sin(e.angle);moveZ=Math.cos(e.angle);speed=e.cfg.speed;
        if(e.hurtT<=0)e.actor.play('Running_A',{speed:0.95});}
      else if(e.atkCd<=0){
        e.atkCd=e.type==='boss'?1.5:1.25;
        e.actor.play(e.type==='mage'?'Spellcasting':'1H_Melee_Attack_Chop',{once:true,speed:1.25});
        const dmg=e.cfg.dmg*(e.type==='boss'&&e.hp<e.maxHp*0.4?1.45:1);
        setTimeout(()=>{if(!e.dead&&dist(e.x,e.z,P.x,P.z)<(e.type==='boss'?4.6:2.7))hurtPlayer(dmg,e.x,e.z);},e.type==='mage'?420:340);
        if(e.type==='mage')burst(P.x,groundHeight(P.x,P.z)+1.6,P.z,0xb46aff,16,2.4);
      }else if(e.hurtT<=0)e.actor.play('Idle');
      // boss special: ground slam ring
      if(e.type==='boss'){
        e.specialCd-=dt;
        if(e.specialCd<=0&&d<7){
          e.specialCd=e.hp<e.maxHp*0.4?3.2:4.6;
          e.actor.play('2H_Melee_Attack_Chop',{once:true,speed:1.1});
          setTimeout(()=>{
            if(e.dead)return;
            burst(e.x,groundHeight(e.x,e.z)+0.5,e.z,0xff9a3d,42,6);
            shockRing(e.x,groundHeight(e.x,e.z),e.z);
            beep(70,0.5,'sawtooth',0.2,-30);
            if(dist(e.x,e.z,P.x,P.z)<5.2)hurtPlayer(26,e.x,e.z);
          },520);
        }
      }
    }else{
      e.wanderT-=dt;
      if(e.wanderT<=0){e.wanderT=rand(2,4.5);e.wx=e.homeX+rand(-3.5,3.5);e.wz=e.homeZ+rand(-3.5,3.5);}
      const wd=dist(e.x,e.z,e.wx,e.wz);
      if(wd>0.5){e.angle=Math.atan2(e.wx-e.x,e.wz-e.z);moveX=Math.sin(e.angle);moveZ=Math.cos(e.angle);speed=e.cfg.speed*0.4;
        if(e.hurtT<=0)e.actor.play('Walking_A');}
      else if(e.hurtT<=0)e.actor.play('Idle');
    }
    if(speed>0&&e.hurtT<=0.12){
      let nx=e.x+moveX*speed*dt,nz=e.z+moveZ*speed*dt;
      // separation from other enemies
      for(const o of enemies){if(o!==e&&!o.dead){const dd=dist(nx,nz,o.x,o.z);if(dd<1.3&&dd>0.01){nx+=(nx-o.x)/dd*dt*2;nz+=(nz-o.z)/dd*dt*2;}}}
      [nx,nz]=tryMove(e.x,e.z,nx,nz);[nx,nz]=collide(nx,nz,0.6*e.cfg.scale);e.x=nx;e.z=nz;
    }
    e.actor.group.position.set(e.x,groundHeight(e.x,e.z),e.z);
    e.actor.group.rotation.y=e.angle;
  }
}
function updateNpcs(dt){
  for(const n of npcs){
    n.actor.mixer.update(dt);
    const d=dist(n.x,n.z,P.x,P.z);
    if(d<5){ // quay mặt về phía người chơi
      const target=Math.atan2(P.x-n.x,P.z-n.z);
      let da=target-n.actor.group.rotation.y;
      while(da>Math.PI)da-=Math.PI*2;while(da<-Math.PI)da+=Math.PI*2;
      n.actor.group.rotation.y+=da*Math.min(1,dt*5);
    }
    if(n.actor.currentName==='Wave'&&!n.actor.actions['Wave'].isRunning())n.actor.play('Idle');
  }
}

/* ================= main loop ================= */
const clock=new THREE.Clock();
let camInit=false;
function animate(){
  requestAnimationFrame(animate);
  const dt=Math.min(clock.getDelta(),0.05);
  if(toastTimer>0){toastTimer-=dt;if(toastTimer<=0)$('toast').style.opacity=0;}
  if(gateOpen&&gateAnim<1&&gateDoor){
    gateAnim=Math.min(1,gateAnim+dt*0.5);
    gateDoor.position.y=groundHeight(0,-56)-gateAnim*3.4;
  }
  if(state.started&&player){
    updatePlayer(dt);updateEnemies(dt);updateNpcs(dt);updateEnergy(dt);drawMinimap(dt);
    if(window.__boat)window.__boat.position.y=-0.35+Math.sin(performance.now()/900)*0.09;
    // camera nghiêng cố định đi theo, không xoay tự do, không quán tính
    const tx=P.x,ty=groundHeight(P.x,P.z),tz=P.z;
    const cx=tx,cy=ty+CAM.h,cz=tz+CAM.back;
    if(!camInit){camera.position.set(cx,cy,cz);camInit=true;}
    else{
      const k=1-Math.pow(0.0001,dt); // bám nhanh, dừng là dừng
      camera.position.x=lerp(camera.position.x,cx,k);
      camera.position.y=lerp(camera.position.y,cy,k);
      camera.position.z=lerp(camera.position.z,cz,k);
    }
    camera.lookAt(tx,ty+CAM.lookY,tz+CAM.ahead);
    for(const oc of occluders){
      const dz=oc.z-P.z,dx=Math.abs(oc.x-P.x);
      const blocking=dz>0.5&&dz<10&&dx<oc.r;
      const target=blocking?0.22:1;
      if(Math.abs(oc.op-target)>0.01){oc.op+=(target-oc.op)*Math.min(1,dt*10);setOpacity(oc.o,oc.op);}
    }
    sun.position.set(tx+18,ty+30,tz+12);sun.target.position.set(tx,ty,tz);
    // cave/temple mood
    const zone=zoneAt(P.z);
    const targetBg=zone==='cave'?new THREE.Color(0x46536a):zone==='temple'?new THREE.Color(0xa9d2ec):new THREE.Color(0x9fd8ef);
    scene.background.lerp(targetBg,dt*2);scene.fog.color.copy(scene.background);
  }
  updateParticles(dt);updateFxRings(dt);
  const tNow=performance.now()/1000;
  for(const w of waterMats){
    if(w.tex){w.tex.offset.x=(tNow*w.sx)%1;w.tex.offset.y=(tNow*w.sy)%1;}
    if(w.foam){w.mesh.material.opacity=0.26+Math.sin(tNow*1.6)*0.12;w.mesh.position.z=46.5+Math.sin(tNow*0.9)*0.5;}
  }
  for(const t of torchLights)t.pl.intensity=t.base*(0.88+Math.sin(tNow*11+t.ph)*0.08+Math.sin(tNow*23+t.ph*2)*0.06);
  if(motes){
    const arr=motes.geometry.attributes.position.array;
    for(let i=0;i<arr.length;i+=3){
      arr[i]=motesBase[i]+Math.sin(tNow*0.7+i)*0.5;
      arr[i+1]=motesBase[i+1]+Math.sin(tNow*1.3+i*0.7)*0.35;
      arr[i+2]=motesBase[i+2]+Math.cos(tNow*0.5+i)*0.5;
    }
    motes.geometry.attributes.position.needsUpdate=true;
  }
  renderer.render(scene,camera);
}

/* ================= boot ================= */
const params=new URLSearchParams(location.search);
async function boot(){
  $('startBtn').textContent='ĐANG TẢI...';
  const allAssets=['tent.gltf','crate_A_big.gltf','barrel.gltf','rock_single_A.gltf','rock_single_B.gltf','rock_single_C.gltf','rock_single_D.gltf','rock_single_E.gltf','tree_single_A.gltf','tree_single_B.gltf','building_home_A_green.gltf','building_home_B_green.gltf','building_tavern_green.gltf','building_market_green.gltf','building_well_green.gltf','building_church_green.gltf','lantern_standing.gltf','fence_wood_straight.gltf','trees_A_large.gltf','trees_B_large.gltf','trees_A_medium.gltf','trees_B_medium.gltf','trees_A_small.gltf','building_bridge_A.gltf','mountain_A_grass_trees.gltf','mountain_B_grass.gltf','hills_A_trees.gltf','hills_B.gltf','tree_dead_large.gltf','tree_dead_medium.gltf','torch_lit.gltf.glb','shrine.gltf','barrel_large.gltf.glb','rubble_large.gltf.glb','wall_straight.gltf','wall_straight_gate.gltf','pillar.gltf.glb','banner_red.gltf.glb','stairs_wide.gltf.glb','candle_lit.gltf.glb','sword_shield.gltf.glb','Knight.glb','Mage.glb','Rogue.glb','Barbarian.glb','Skeleton_Minion.glb','Skeleton_Rogue.glb','Skeleton_Warrior.glb','Skeleton_Mage.glb','chest_gold.glb'];
  await Promise.all(allAssets.map(n=>loadAsset(n)));
  await new Promise(res=>{
    const img=new Image();
    img.onload=()=>{const cv=document.createElement('canvas');cv.width=img.width;cv.height=img.height;
      const g=cv.getContext('2d');g.drawImage(img,0,0);
      const d=g.getImageData(0,0,cv.width,cv.height),px=d.data;
      for(let i=0;i<px.length;i+=4){const r=px[i],gr=px[i+1],b=px[i+2];
        if(gr>r+18&&gr>b+10){px[i]=Math.min(255,gr*1.25);px[i+1]=r*0.75+40;px[i+2]=b*0.8;}}
      g.putImageData(d,0,0);
      const t=new THREE.CanvasTexture(cv);t.colorSpace=THREE.SRGBColorSpace;t.flipY=false;
      window.__redRoofTex=t;res();};
    img.onerror=()=>res();
    img.src='assets/hexagons_medieval.png';
  });
  await buildWorld();
  await spawnAll();
  setQuest(0);updateHp();
  camera.position.set(P.x,groundHeight(P.x,P.z)+CAM.h,P.z+CAM.back);
  camera.lookAt(P.x,groundHeight(P.x,P.z)+CAM.lookY,P.z+CAM.ahead);
  animate();
  $('startBtn').textContent='CHƠI';
  window.__ready=true;
  if(params.has('shot')||params.has('test'))startGame();
  if(params.has('shot'))setupShot(params.get('shot'));
  if(params.has('test'))runAutotest();
}
function startGame(){
  if(state.started)return;
  state.started=true;
  $('startScreen').style.display='none';
  toast('Đi lên phía bắc vào làng nhé!',2.6);
}
$('startBtn').addEventListener('click',()=>{if(window.__ready)startGame();});
boot().catch(err=>{
  console.error(err);
  $('startBtn').textContent='LỖI TẢI GAME';
  toast('Lỗi tải: '+err.message,8);
});

/* hooks cho test/chụp ảnh từ chính bản game */
function teleport(x,z){P.x=x;P.z=z;camInit=false;
  if(player){player.group.position.set(x,groundHeight(x,z),z);}}
function setupShot(name){
  if(name==='beach'){teleport(0,33.5);P.angle=Math.PI+0.3;}
  else if(name==='village'){teleport(0,17);P.angle=Math.PI;}
  else if(name==='bridge'){teleport(0,-9.5);P.angle=Math.PI;
    const e=enemies.find(e=>!e.dead&&e.z<-14&&e.z>-24);
    if(e){e.x=1.8;e.z=-19;e.aggro=true;}}
  else if(name==='forest'){teleport(0,-8);P.angle=Math.PI;
    const e=enemies.find(e=>!e.dead&&e.z<-4&&e.z>-14);
    if(e){e.x=1.6;e.z=-11;e.aggro=true;}
    setTimeout(()=>doAttack(),350);}
  else if(name==='cave'){teleport(0,-42);P.angle=Math.PI;}
  else if(name==='boss'){teleport(0,-67.5);P.angle=Math.PI;setQuest(3);
    if(boss){boss.aggro=true;}}
}
window.__game={state,P,joy,enemies,npcs,teleport,doAttack,doRoll,doInteract,damageEnemy,hurtPlayer,
  groundHeight,setQuest,startGame,setupShot,get boss(){return boss;},get player(){return player;}};

async function runAutotest(){
  const R=[];const ok=(name,cond)=>R.push((cond?'PASS':'FAIL')+' '+name);
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  try{
    ok('assets loaded: player+npcs+enemies',!!player&&npcs.length===3&&enemies.length===11);
    ok('player anim clips',!!(player.actions['Idle']&&player.actions['Running_A']&&player.actions['1H_Melee_Attack_Chop']&&player.actions['Dodge_Forward']));
    // movement via joystick state
    const z0=P.z;joy.x=0;joy.y=-1;for(let i=0;i<180;i++)updatePlayer(1/60);joy.x=0;joy.y=0;
    ok('joystick move north',P.z<z0-1.5);
    // talk to elder -> quest 1
    teleport(1.8,16);doInteract();await wait(120);
    ok('dialog opens',!!dialogNpc);
    for(let i=0;i<4&&dialogNpc;i++){doInteract();await wait(60);}
    ok('quest advances to forest',state.quest===1);
    // combat: hit forest enemy
    const e=enemies.find(e=>e.z<-4&&e.z>-14&&!e.dead);
    teleport(e.x,e.z+2);P.angle=Math.PI;const hp0=e.hp;
    P.atkCd=0;doAttack();await wait(120);
    ok('attack damages enemy',e.hp<hp0);
    // roll i-frames
    const php=state.playerHp;P.rollCd=0;doRoll();hurtPlayer(20,e.x,e.z);
    ok('roll dodges damage',state.playerHp===php);
    for(let i=0;i<180&&P.rollT>0;i++)updatePlayer(1/60);
    hurtPlayer(10,e.x,e.z);
    ok('enemy hit damages player',state.playerHp===php-10);
    // kill 3 forest enemies -> quest 2
    for(const fe of enemies.filter(e=>e.z<4&&e.z>-30&&!e.dead).slice(0,3))damageEnemy(fe,9999,0,-1);
    await wait(150);
    ok('kill 3 forest -> quest cave',state.quest===2);
    // chest
    const coins0=state.coins;
    const chest=interactables.find(i=>i.label==='Mở rương'&&!i.opened);
    teleport(chest.x,chest.z+1.5);doInteract();await wait(100);
    ok('chest gives coins',state.coins>coins0);
    // switch opens gate -> quest 3
    teleport(0,-48.8);doInteract();await wait(150);
    ok('switch opens gate + quest boss',state.switchOn&&gateOpen&&state.quest===3);
    // boss fight
    teleport(0,-69);for(let i=0;i<180&&!state.bossActive;i++)updateEnemies(1/60);
    ok('boss activates + bar shows',state.bossActive&&$('bossWrap').style.display==='block');
    damageEnemy(boss,99999,0,-1);await wait(200);
    ok('boss dies -> quest done',state.bossDead&&state.quest===4);
    await wait(1900);
    ok('win screen shows',state.over&&$('endScreen').style.display==='flex');
  }catch(err){R.push('FAIL exception '+err.message);}
  window.__testResults=R;const d=document.createElement('div');d.id='testResults';d.textContent=R.join(' | ');document.body.appendChild(d);
  console.log('AUTOTEST\n'+R.join('\n'));
}
