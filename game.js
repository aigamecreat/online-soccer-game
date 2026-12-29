import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js";
const socket = io();
const lobby = document.getElementById("lobby");
const err = document.getElementById("lobbyError");
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x8fc5d2);
scene.fog = new THREE.Fog(0x8fc5d2, 45, 100);
const camera = new THREE.PerspectiveCamera(58, innerWidth/innerHeight, .1, 180);
camera.position.set(0, 25, 34);
const renderer = new THREE.WebGLRenderer({antialias:true});
renderer.setSize(innerWidth,innerHeight); renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.body.appendChild(renderer.domElement);
scene.add(new THREE.HemisphereLight(0xffffff,0x42634c,2));
const sun = new THREE.DirectionalLight(0xffffff,2.1); sun.position.set(-15,30,10); sun.castShadow=true; scene.add(sun);
function mat(color,roughness=.8){return new THREE.MeshStandardMaterial({color,roughness});}
const grass=mat(0x25864c), lineMat=mat(0xffffff), dark=mat(0x183b2b);
const ground=new THREE.Mesh(new THREE.PlaneGeometry(24,36),grass);ground.rotation.x=-Math.PI/2;ground.receiveShadow=true;scene.add(ground);
function line(x,z,w,h){const m=new THREE.Mesh(new THREE.BoxGeometry(w,.025,h),lineMat);m.position.set(x,.025,z);scene.add(m);}
line(0,0,24,.12);line(0,-18,24,.12);line(0,18,24,.12);line(-12,0,.12,36);line(12,0,.12,36);
const circle=new THREE.Mesh(new THREE.RingGeometry(3.0,3.08,64),lineMat);circle.rotation.x=-Math.PI/2;circle.position.y=.04;scene.add(circle);
const box=new THREE.Mesh(new THREE.RingGeometry(4.5,4.58,4),lineMat);box.rotation.x=-Math.PI/2;box.rotation.z=Math.PI/4;box.scale.set(1.25,1,1);box.position.set(0,.04,-14);scene.add(box);
function goal(z){const g=new THREE.Group();const post=mat(0xffffff);for(const x of [-3.3,3.3]){const p=new THREE.Mesh(new THREE.BoxGeometry(.16,2.3,.16),post);p.position.set(x,1.15,z);g.add(p);}const bar=new THREE.Mesh(new THREE.BoxGeometry(6.6,.16,.16),post);bar.position.set(0,2.3,z);g.add(bar);const net=new THREE.Mesh(new THREE.BoxGeometry(6.5,2.2,.08),new THREE.MeshBasicMaterial({color:0xffffff,wireframe:true,transparent:true,opacity:.22}));net.position.set(0,1.1,z);g.add(net);scene.add(g);}
goal(-18);goal(18);
const ball=new THREE.Mesh(new THREE.SphereGeometry(.42,24,16),mat(0xffffff,.35));ball.castShadow=true;scene.add(ball);
const ballMark=new THREE.Mesh(new THREE.CircleGeometry(.42,24),new THREE.MeshBasicMaterial({color:0x10251a,transparent:true,opacity:.3}));ballMark.rotation.x=-Math.PI/2;ballMark.position.y=.025;scene.add(ballMark);
const players=new Map();let myId=null,myTeam=0,latest=null;
function makePlayer(team,name){const group=new THREE.Group();const shirt=mat(team===0?0x1689e8:0xe83b43,.55), skin=mat(0xd9a27b), shorts=mat(0x17202a), sock=mat(0xf1f1f1);
const torso=new THREE.Mesh(new THREE.CapsuleGeometry(.48,.65,5,10),shirt);torso.position.y=1.35;torso.castShadow=true;group.add(torso);
const head=new THREE.Mesh(new THREE.SphereGeometry(.27,16,12),skin);head.position.y=2.12;group.add(head);
for(const x of [-.23,.23]){const leg=new THREE.Mesh(new THREE.BoxGeometry(.2,.78,.24),shorts);leg.position.set(x,.55,0);leg.castShadow=true;group.add(leg);const foot=new THREE.Mesh(new THREE.BoxGeometry(.22,.13,.42),sock);foot.position.set(x,.14,.1);group.add(foot);}
const label=document.createElement("canvas");label.width=256;label.height=64;const ctx=label.getContext("2d");ctx.fillStyle="#ffffff";ctx.font="bold 30px Arial";ctx.textAlign="center";ctx.fillText(name,128,42);const tex=new THREE.CanvasTexture(label);const sprite=new THREE.Sprite(new THREE.SpriteMaterial({map:tex,transparent:true}));sprite.scale.set(2.6,.65,1);sprite.position.y=2.8;group.add(sprite);
scene.add(group);return group;}
socket.on("joined",d=>{myId=d.you;myTeam=d.team;lobby.style.display="none";document.getElementById("roomLabel").textContent="ROOM "+d.code;});
socket.on("joinError",m=>err.textContent=m);
socket.on("notice",m=>{const n=document.getElementById("notice");n.textContent=m;setTimeout(()=>{if(n.textContent===m)n.textContent="";},2200);});
socket.on("state",s=>{latest=s;document.getElementById("score").textContent=`${s.score[0]} - ${s.score[1]}`;const mine=s.players.find(p=>p.id===myId);const other=s.players.find(p=>p.id!==myId);document.getElementById("status").textContent=other?`対戦中：${mine?.name||"YOU"} vs ${other.name}`:"相手の参加を待っています...";
document.getElementById("waiting").style.display=other?"none":"block";
for(const p of s.players){if(!players.has(p.id))players.set(p.id,makePlayer(p.team,p.name));const obj=players.get(p.id);obj.position.set(p.x,0,p.z);obj.rotation.y=p.yaw;}
for(const [id,obj] of players)if(!s.players.some(p=>p.id===id)){scene.remove(obj);players.delete(id);}
ball.position.set(s.ball.x,.45,s.ball.z);ballMark.position.set(s.ball.x,.026,s.ball.z);
});
document.getElementById("joinBtn").onclick=()=>{err.textContent="";socket.emit("joinRoom",{code:document.getElementById("roomCode").value,name:document.getElementById("playerName").value});};
const keys={};addEventListener("keydown",e=>{keys[e.code]=true;if(["Space","ArrowUp","ArrowDown","ArrowLeft","ArrowRight"].includes(e.code))e.preventDefault();});
addEventListener("keyup",e=>keys[e.code]=false);
let kickTimer=0,passTimer=0;
function sendInput(){if(!myId)return;const now=performance.now();const kick=keys.Space&&now-kickTimer>350;const pass=keys.KeyE&&now-passTimer>350;if(kick)kickTimer=now;if(pass)passTimer=now;
socket.emit("input",{up:keys.KeyW||keys.ArrowUp,down:keys.KeyS||keys.ArrowDown,left:keys.KeyA||keys.ArrowLeft,right:keys.KeyD||keys.ArrowRight,sprint:keys.ShiftLeft||keys.ShiftRight,kick,pass});}
let last=0;function animate(t){requestAnimationFrame(animate);if(t-last>28){sendInput();last=t;}
const me=latest?.players.find(p=>p.id===myId);if(me){const target=new THREE.Vector3(me.x,0,me.z+ (myTeam===0?7:-7));const desired=new THREE.Vector3(me.x,22,me.z+(myTeam===0?30:-30));camera.position.lerp(desired,.055);camera.lookAt(target);}
ball.rotation.x+=.025;ball.rotation.z+=.018;renderer.render(scene,camera);}
requestAnimationFrame(animate);
addEventListener("resize",()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);});