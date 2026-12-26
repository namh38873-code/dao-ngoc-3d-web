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
  let h=0;
  h+=1.3*smoothstep(26,21,z);
  h+=1.3*smoothstep(4,-1,z);
  h+=1.1*smoothstep(-30,-35,z);
  h+=1.8*smoothstep(-52,-58,z);
  h+=smoothstep(11,17,Math.abs(x))*2.6;
  if(Math.abs(x)>4.5)h+=Math.sin(x*0.55)*Math.cos(z*0.4)*0.22*smoothstep(4.5,8,Math.abs(x));
  const stream=Math.exp(-Math.pow((z+16)/1.7,2));
  if(Math.abs(x)>2.4)h-=stream*0.85;
  return h;
}
const zoneAt=z=>z>26?'beach':z>4?'village':z>-30?'forest':z>-52?'cave':'temple';

const canvas=document.getElementById('c');
const renderer=new THREE.WebGLRenderer({canvas,antialias:true});
renderer.setPixelRatio(Math.min(devicePixelRatio,2));
renderer.shadowMap.enabled=true;
renderer.shadowMap.type=THREE.PCFSoftShadowMap;
renderer.outputColorSpace=THREE.SRGBColorSpace;
renderer.toneMapping=THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure=1.12;
const scene=new THREE.Scene();
scene.background=new THREE.Color(0x8fd3f4);
scene.fog=new THREE.Fog(0x8fd3f4,58,135);
const camera=new THREE.PerspectiveCamera(52,1,0.1,320);
function resize(){renderer.setSize(innerWidth,innerHeight);camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();}
addEventListener('resize',resize);resize();

scene.add(new THREE.HemisphereLight(0xd8f2ff,0x5d7a4a,1.05));
const sun=new THREE.DirectionalLight(0xfff2d8,2.3);
sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);
sun.shadow.camera.left=-30;sun.shadow.camera.right=30;sun.shadow.camera.top=30;sun.shadow.camera.bottom=-30;
sun.shadow.camera.far=100;sun.shadow.bias=-0.0006;
scene.add(sun);scene.add(sun.target);

/* terrain (địa hình code, nhà/cây/quái là asset thật) */
{
  const geo=new THREE.PlaneGeometry(54,156,108,312);geo.rotateX(-Math.PI/2);
  const pos=geo.attributes.position,colors=new Float32Array(pos.count*3),tmp=new THREE.Color();
  const cSand=new THREE.Color(0xf2d492),cGrass=new THREE.Color(0x6fbc52),cForest=new THREE.Color(0x43924a),
        cCave=new THREE.Color(0x71665c),cTemple=new THREE.Color(0xd8c9a3),cRock=new THREE.Color(0x8a8578),cPath=new THREE.Color(0xc9a86a);
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),z=pos.getZ(i)-18;pos.setZ(i,z);
    pos.setY(i,groundHeight(x,z));
    const zone=zoneAt(z);
    tmp.copy(zone==='beach'?cSand:zone==='village'?cGrass:zone==='forest'?cForest:zone==='cave'?cCave:cTemple);
    if(Math.abs(x)<2.6+Math.sin(z*0.35)*0.35&&zone!=='beach')tmp.lerp(cPath,0.75);
    if(Math.abs(x)>15.5)tmp.lerp(cRock,0.7);
    const n=0.95+Math.abs(Math.sin(x*12.9+z*7.7)*43758.5%1)*0.08;
    colors[i*3]=tmp.r*n;colors[i*3+1]=tmp.g*n;colors[i*3+2]=tmp.b*n;
  }
  geo.setAttribute('color',new THREE.BufferAttribute(colors,3));geo.computeVertexNormals();
  const ground=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({vertexColors:true,roughness:1}));
  ground.receiveShadow=true;scene.add(ground);
  const sea=new THREE.Mesh(new THREE.PlaneGeometry(420,420),new THREE.MeshStandardMaterial({color:0x1f8fc4,roughness:0.22,transparent:true,opacity:0.93}));
  sea.rotation.x=-Math.PI/2;sea.position.y=-0.55;scene.add(sea);
  const stream=new THREE.Mesh(new THREE.PlaneGeometry(34,3.6),new THREE.MeshStandardMaterial({color:0x35b6e8,roughness:0.18,transparent:true,opacity:0.9}));
  stream.rotation.x=-Math.PI/2;stream.position.set(0,groundHeight(8,-16)+0.34,-16);scene.add(stream);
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
  o.traverse(m=>{if(m.isMesh){m.castShadow=true;m.receiveShadow=true;}});
  return o;
}
const colliders=[]; // {x,z,r}
async function place(name,x,z,{scale=1,rotY=0,collide=0,yOff=0}={}){
  const gltf=await loadAsset(name);
  const o=cloneStatic(gltf);
  o.scale.setScalar(scale);o.rotation.y=rotY;
  o.position.set(x,groundHeight(x,z)+yOff,z);
  scene.add(o);
  if(collide)colliders.push({x,z,r:collide});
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
  await place('building_home_A_green.gltf',-9.8,19,{scale:3.7,rotY:Math.PI/2,collide:4.2});
  await place('building_home_B_green.gltf',9.8,20,{scale:3.7,rotY:-Math.PI/2,collide:4.2});
  await place('building_tavern_green.gltf',-10.2,10,{scale:3.7,rotY:Math.PI/2,collide:4.6});
  await place('building_market_green.gltf',10.2,11,{scale:3.7,rotY:-Math.PI/2,collide:4.2});
  await place('building_well_green.gltf',5.2,15.5,{scale:3,collide:1.6});
  await place('building_church_green.gltf',-10,26.5,{scale:3.4,rotY:Math.PI/2,collide:3.6});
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
    const pl=new THREE.PointLight(0xff9a3d,14,13,1.8);
    pl.position.set(x,groundHeight(x,z)+2.2,z);scene.add(pl);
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
}
let gateGroup=null,gateDoor=null,gateOpen=false,gateAnim=0;

/* ================= characters ================= */
function makeActor(gltf,scale=1){
  const model=SkeletonUtils.clone(gltf.scene);
  model.traverse(m=>{if(m.isMesh){m.castShadow=true;m.receiveShadow=true;m.frustumCulled=false;}});
  const group=new THREE.Group();group.add(model);group.scale.setScalar(scale);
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
function updateHp(){$('hpBar').style.width=clamp(state.playerHp/state.playerMax*100,0,100)+'%';}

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
  player=makeActor(gltf,1.05);
  player.group.position.set(P.x,groundHeight(P.x,P.z),P.z);
  player.play('Idle');
}
async function spawnNpc(file,x,z,name,lines,faceAngle=Math.PI){
  const gltf=await loadAsset(file);
  const a=makeActor(gltf,1.05);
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
  minion:{file:'Skeleton_Minion.glb',hp:34,speed:2.6,dmg:8,scale:1.02,coins:6,name:'Xương nhỏ'},
  rogue:{file:'Skeleton_Rogue.glb',hp:46,speed:3.4,dmg:11,scale:1.05,coins:10,name:'Xương trộm'},
  warrior:{file:'Skeleton_Warrior.glb',hp:70,speed:2.7,dmg:15,scale:1.12,coins:16,name:'Xương chiến'},
  mage:{file:'Skeleton_Mage.glb',hp:52,speed:2.4,dmg:13,scale:1.05,coins:18,name:'Xương pháp sư'},
  boss:{file:'Skeleton_Warrior.glb',hp:420,speed:2.9,dmg:22,scale:2.15,coins:200,name:'Xương Vương'},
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
    [nx,nz]=collide(nx,nz);P.x=nx;P.z=nz;
    if(P.rollT<=0&&P.atkAnimT<=0&&P.hurtT<=0)
      player.play(len>0.75?'Running_A':'Walking_A',{speed:len>0.75?1.05:1.15});
  }else if(P.rollT>0){
    let nx=P.x+Math.sin(P.angle)*P.speed*1.7*dt;
    let nz=P.z+Math.cos(P.angle)*P.speed*1.7*dt;
    [nx,nz]=collide(nx,nz);P.x=nx;P.z=nz;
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
      [nx,nz]=collide(nx,nz,0.6*e.cfg.scale);e.x=nx;e.z=nz;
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
    updatePlayer(dt);updateEnemies(dt);updateNpcs(dt);
    // camera nghiêng cố định đi theo, không xoay tự do, không quán tính
    const tx=P.x,ty=groundHeight(P.x,P.z),tz=P.z;
    const cx=tx,cy=ty+10.8,cz=tz+13.8;
    if(!camInit){camera.position.set(cx,cy,cz);camInit=true;}
    else{
      const k=1-Math.pow(0.0001,dt); // bám nhanh, dừng là dừng
      camera.position.x=lerp(camera.position.x,cx,k);
      camera.position.y=lerp(camera.position.y,cy,k);
      camera.position.z=lerp(camera.position.z,cz,k);
    }
    camera.lookAt(tx,ty+1.1,tz-3.2);
    sun.position.set(tx+18,ty+30,tz+12);sun.target.position.set(tx,ty,tz);
    // cave/temple mood
    const zone=zoneAt(P.z);
    const targetBg=zone==='cave'?new THREE.Color(0x2c3542):zone==='temple'?new THREE.Color(0x9fc7e8):new THREE.Color(0x8fd3f4);
    scene.background.lerp(targetBg,dt*2);scene.fog.color.copy(scene.background);
  }
  updateParticles(dt);
  renderer.render(scene,camera);
}

/* ================= boot ================= */
const params=new URLSearchParams(location.search);
async function boot(){
  $('startBtn').textContent='ĐANG TẢI...';
  const allAssets=['tent.gltf','crate_A_big.gltf','barrel.gltf','rock_single_A.gltf','rock_single_B.gltf','rock_single_C.gltf','rock_single_D.gltf','rock_single_E.gltf','tree_single_A.gltf','tree_single_B.gltf','building_home_A_green.gltf','building_home_B_green.gltf','building_tavern_green.gltf','building_market_green.gltf','building_well_green.gltf','building_church_green.gltf','lantern_standing.gltf','fence_wood_straight.gltf','trees_A_large.gltf','trees_B_large.gltf','trees_A_medium.gltf','trees_B_medium.gltf','building_bridge_A.gltf','mountain_A_grass_trees.gltf','mountain_B_grass.gltf','hills_A_trees.gltf','hills_B.gltf','tree_dead_large.gltf','tree_dead_medium.gltf','torch_lit.gltf.glb','shrine.gltf','barrel_large.gltf.glb','rubble_large.gltf.glb','wall_straight.gltf','wall_straight_gate.gltf','pillar.gltf.glb','banner_red.gltf.glb','stairs_wide.gltf.glb','candle_lit.gltf.glb','sword_shield.gltf.glb','Knight.glb','Mage.glb','Rogue.glb','Barbarian.glb','Skeleton_Minion.glb','Skeleton_Rogue.glb','Skeleton_Warrior.glb','Skeleton_Mage.glb','chest_gold.glb'];
  await Promise.all(allAssets.map(n=>loadAsset(n)));
  await buildWorld();
  await spawnAll();
  setQuest(0);updateHp();
  camera.position.set(P.x,groundHeight(P.x,P.z)+10.8,P.z+13.8);
  camera.lookAt(P.x,groundHeight(P.x,P.z)+1.2,P.z-2.5);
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
  if(name==='village'){teleport(0,17);P.angle=Math.PI;}
  else if(name==='forest'){teleport(0,-8);P.angle=Math.PI;
    const e=enemies.find(e=>!e.dead&&e.z<-4&&e.z>-14);
    if(e){e.x=1.6;e.z=-11;e.aggro=true;}
    setTimeout(()=>doAttack(),350);}
  else if(name==='cave'){teleport(0,-42);P.angle=Math.PI;}
  else if(name==='boss'){teleport(0,-66);P.angle=Math.PI;setQuest(3);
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
    const z0=P.z;joy.x=0;joy.y=-1;for(let i=0;i<60&&P.z>=z0-1.5;i++)await wait(250);joy.x=0;joy.y=0;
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
    for(let i=0;i<60&&P.rollT>0;i++)await wait(250);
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
    teleport(0,-69);await wait(900);
    ok('boss activates + bar shows',state.bossActive&&$('bossWrap').style.display==='block');
    damageEnemy(boss,99999,0,-1);await wait(200);
    ok('boss dies -> quest done',state.bossDead&&state.quest===4);
    await wait(1900);
    ok('win screen shows',state.over&&$('endScreen').style.display==='flex');
  }catch(err){R.push('FAIL exception '+err.message);}
  window.__testResults=R;const d=document.createElement('div');d.id='testResults';d.textContent=R.join(' | ');document.body.appendChild(d);
  console.log('AUTOTEST\n'+R.join('\n'));
}
