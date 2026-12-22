import { THREE, createUniverse, createRenderer } from "./scene.js";
import { createShowcase } from "./showcase.js";
import { loadTextures } from "./materials.js";
import { createFallback } from "./fallback.js";

const config={demoUrl:""};
const id=name=>document.getElementById(name);
const keys=new Set();
const pointer=new THREE.Vector2();
const position=new THREE.Vector3(0,0,26),velocity=new THREE.Vector3();
const forward=new THREE.Vector3(),right=new THREE.Vector3(),up=new THREE.Vector3(0,1,0);
const acceleration=new THREE.Vector3(),offset=new THREE.Vector3();
const cameraGoal=new THREE.Vector3(),lookGoal=new THREE.Vector3(),projected=new THREE.Vector3();
const dialogue=id("panel-backdrop"),hud=id("hud"),result=id("result");
const reduced=matchMedia("(prefers-reduced-motion: reduce)").matches;
let world,showcase,renderer,textures,mode="menu",yaw=0,pitch=0,elapsed=0,previous=0,accumulator=0,frames=0;
let transitionTime=0,transitionStart,transitionLook,launchCamera,launchDirection,flightStart,touch=null,worldLoading=false,frameHandle=0,switching=false;
const curtain=id("transition-curtain");

function closePanel(){
  id("engine-video").pause();
  dialogue.hidden=true;
  dialogue.querySelectorAll(".panel").forEach(panel=>panel.hidden=true);
}
function openPanel(name){
  closePanel();dialogue.hidden=false;id(name).hidden=false;
  id(name).querySelector(".close").focus();
  if(name==="video")id("engine-video").play().catch(()=>{});
}
document.querySelectorAll("[data-panel]").forEach(button=>button.addEventListener("click",()=>openPanel(button.dataset.panel)));
document.querySelectorAll(".close").forEach(button=>button.addEventListener("click",closePanel));
dialogue.addEventListener("click",event=>{if(event.target===dialogue)closePanel();});
if(config.demoUrl){
  id("tour-start").hidden=true;
  const video=document.createElement("video");video.src=config.demoUrl;video.controls=true;video.playsInline=true;
  id("demo-video").replaceChildren(video);
}
const waitlistPhone=id("waitlist-phone");
waitlistPhone.addEventListener("input",()=>waitlistPhone.setCustomValidity(""));
id("waitlist-form").addEventListener("submit",event=>{
  const digits=waitlistPhone.value.replace(/\D/g,"");
  if(digits.length<7||digits.length>15){
    event.preventDefault();
    waitlistPhone.setCustomValidity("Enter a valid phone number with 7 to 15 digits.");
    waitlistPhone.reportValidity();
  }
});
id("math-toggle").addEventListener("click",()=>{
  const button=id("math-toggle"),content=id("math-content"),collapsed=!content.hidden;
  content.hidden=collapsed;button.setAttribute("aria-expanded",String(!collapsed));
  button.setAttribute("aria-label",collapsed?"Expand gravity panel":"Collapse gravity panel");
  button.textContent=collapsed?"+":"−";button.closest(".math-panel").classList.toggle("collapsed",collapsed);
});
id("zoom-in").addEventListener("click",()=>showcase?.zoom(.78));
id("zoom-out").addEventListener("click",()=>showcase?.zoom(1.28));
id("reset-view").addEventListener("click",()=>showcase?.reset());
id("retry-webgl").addEventListener("click",()=>location.reload());
function showCompatibility(message,retry=false){
  id("compatibility-message").textContent=message;id("compatibility").hidden=false;id("retry-webgl").hidden=!retry;
}
function direction(){
  forward.set(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch)).normalize();
  right.crossVectors(forward,up).normalize();
}
function reset(){
  keys.clear();position.set(0,0,26);velocity.set(0,0,-2);yaw=0;pitch=Math.atan2(1,87);accumulator=0;frames=0;direction();
  world.ship.position.copy(position);world.ship.rotation.set(0,0,0);
  world.ship.visible=true;world.trajectory.visible=true;world.lines.forEach(line=>line.visible=true);
  id("mission-status").textContent="Locate the stranded vessel";id("flight-warning").textContent="";result.hidden=true;
}
function launch(){
  if(mode!=="menu"||!showcase)return;
  if(!world){loadWorld(launch);return;}
  closePanel();reset();mode="launch";transitionTime=0;
  launchCamera=showcase.camera.clone();
  transitionStart=launchCamera.position.clone();
  launchDirection=new THREE.Vector3();launchCamera.getWorldDirection(launchDirection);
  flightStart=transitionStart.clone().addScaledVector(launchDirection,18);
  for(const body of world.bodies){
    const separation=flightStart.clone().sub(body.position);
    if(separation.length()<body.radius+4){
      if(separation.lengthSq()<.001)separation.set(0,0,1);
      flightStart.copy(body.position).add(separation.setLength(body.radius+4));
    }
  }
  transitionLook=flightStart.clone().addScaledVector(launchDirection,40);
  document.body.classList.add("in-game");
}
function exit(){
  if(!world)return;
  mode="menu";keys.clear();hud.hidden=true;result.hidden=true;id("tour").hidden=true;curtain.style.opacity=0;
  world.ship.visible=false;world.trajectory.visible=false;world.lines.forEach(line=>line.visible=false);
  document.body.classList.remove("in-game");
  if(document.pointerLockElement)document.exitPointerLock();
}
function restart(){
  if(!world)return;
  reset();mode="game";hud.hidden=false;chase(1,true);
}
id("play").addEventListener("click",launch);
function startTour(){if(mode!=="menu"||!showcase)return;if(!world){loadWorld(startTour);return;}closePanel();mode="tour";transitionTime=0;document.body.classList.add("in-game");id("tour").hidden=false;}
id("tour-start").addEventListener("click",startTour);
id("tour-exit").addEventListener("click",exit);
document.querySelectorAll(".panel-play").forEach(button=>button.addEventListener("click",launch));
id("exit-game").addEventListener("click",exit);
id("result-menu").addEventListener("click",exit);
id("home-link").addEventListener("click",event=>{event.preventDefault();closePanel();if(mode!=="menu")exit();});
id("restart").addEventListener("click",restart);id("try-again").addEventListener("click",restart);
const flightKeys=new Set(["KeyW","KeyA","KeyS","KeyD","Space"]);
window.addEventListener("keydown",event=>{
  if(event.code==="Escape"){
    if(!dialogue.hidden)closePanel();else if((mode==="game"&&!document.pointerLockElement)||mode==="tour")exit();
    return;
  }
  if(mode==="menu"&&event.code==="KeyR"&&!["INPUT","TEXTAREA"].includes(document.activeElement?.tagName)){showcase?.reset();return;} if(mode!=="game")return; if(event.code==="KeyR"){restart();return;}
  if(flightKeys.has(event.code)){event.preventDefault();keys.add(event.code);}
});
window.addEventListener("keyup",event=>keys.delete(event.code));
window.addEventListener("blur",()=>keys.clear());
document.addEventListener("visibilitychange",()=>{if(document.hidden)keys.clear();});
document.querySelectorAll("[data-key]").forEach(button=>{
  button.addEventListener("pointerdown",event=>{event.preventDefault();button.setPointerCapture(event.pointerId);keys.add(button.dataset.key);});
  for(const type of ["pointerup","pointercancel","lostpointercapture"])button.addEventListener(type,()=>keys.delete(button.dataset.key));
});
window.addEventListener("pointermove",event=>{
  pointer.set(event.clientX/innerWidth*2-1,event.clientY/innerHeight*2-1);
  if(mode!=="game")return;
  if(event.pointerType==="touch"){
    if(!touch||touch.id!==event.pointerId)return;
    yaw+=(event.clientX-touch.x)*.004;pitch-=(event.clientY-touch.y)*.004;
    touch.x=event.clientX;touch.y=event.clientY;
  }else{
    yaw+=event.movementX*.0025;pitch-=event.movementY*.0025;
  }
  pitch=THREE.MathUtils.clamp(pitch,-1.35,1.35);
});
function gravityAt(point,out){
  out.set(0,0,0);
  for(const body of world.bodies){
    offset.subVectors(body.position,point);
    const distanceSquared=Math.max(offset.lengthSq(),body.radius*body.radius*.7);
    out.addScaledVector(offset.normalize(),body.mu/distanceSquared);
  }
  return out;
}
function collision(point,future=0){
  for(const body of world.bodies)if(point.distanceToSquared(body.position)<(body.radius+1.1)**2)return "Planetary impact";
  for(const asteroid of world.asteroids){ const angle=asteroid.angle+future*asteroid.speed; const dx=point.x-(23+Math.cos(angle)*asteroid.r),dy=point.y-asteroid.height,dz=point.z-(-70+Math.sin(angle)*asteroid.r); if(dx*dx+dy*dy+dz*dz<(asteroid.radius+1.05)**2)return "Asteroid collision"; }
  return null;
}
function finish(success,reason){
  mode="result";keys.clear();world.trajectory.visible=false;
  id("mission-status").textContent=success?"Rescue complete":"Spacecraft lost";
  id("result-title").textContent=success?"Rescue complete":"Mission failed";
  id("result-detail").textContent=success?"You reached the stranded vessel. All crew members are safe.":reason+". Restart the mission to try again.";
  result.hidden=false;if(document.pointerLockElement)document.exitPointerLock();
}
const shipOrientation=new THREE.Quaternion(),shipAxis=new THREE.Vector3(0,0,-1);
function physics(dt){
  direction();gravityAt(position,acceleration);
  if(keys.has("KeyW"))acceleration.addScaledVector(forward,11);
  if(keys.has("KeyS"))acceleration.addScaledVector(forward,-11);
  if(keys.has("KeyA"))acceleration.addScaledVector(right,-9);
  if(keys.has("KeyD"))acceleration.addScaledVector(right,9);
  if(keys.has("Space"))acceleration.addScaledVector(forward,20);
  velocity.addScaledVector(acceleration,dt).multiplyScalar(Math.exp(-.085*dt));
  if(velocity.length()>48)velocity.setLength(48);
  position.addScaledVector(velocity,dt);
  const impact=collision(position);
  if(impact){finish(false,impact);return;}
  if(position.distanceTo(world.target.position)<4.3){finish(true);return;}
  if(position.length()>600){finish(false,"Lost beyond the rescue sector");return;}
  world.ship.position.copy(position);
  shipOrientation.setFromUnitVectors(shipAxis,forward);
  world.ship.quaternion.slerp(shipOrientation,Math.min(1,dt*12));
}
const predictionPosition=new THREE.Vector3(),predictionVelocity=new THREE.Vector3(),predictionGravity=new THREE.Vector3();
function predict(){
  predictionPosition.copy(position);predictionVelocity.copy(velocity);
  const positions=world.trajectory.geometry.attributes.position;
  let hit=false,count=0;
  for(let i=0;i<positions.count;i++){
    positions.setXYZ(i,predictionPosition.x,predictionPosition.y,predictionPosition.z);count++;
    if(i>1&&collision(predictionPosition,i*.13)){hit=true;break;}
    gravityAt(predictionPosition,predictionGravity);
    predictionVelocity.addScaledVector(predictionGravity,.13).multiplyScalar(Math.exp(-.085*.13));
    predictionPosition.addScaledVector(predictionVelocity,.13);
  }
  positions.needsUpdate=true;world.trajectory.geometry.setDrawRange(0,count);
  world.trajectory.material.color.set(hit?0xe8a078:0x83c1df);
  id("flight-warning").textContent=hit?"PREDICTED COLLISION — ADJUST COURSE":"";
}
function chaseGoals(){
  direction();cameraGoal.copy(position).addScaledVector(forward,-8).addScaledVector(up,3.2);
  lookGoal.copy(position).addScaledVector(forward,20);
}
function chase(dt,snap=false){
  chaseGoals();world.camera.position.lerp(cameraGoal,snap?1:1-Math.exp(-dt*8));world.camera.lookAt(lookGoal);
}
const targetDirection=new THREE.Vector3(),cameraDirection=new THREE.Vector3();
function updateHUD(){
  id("velocity").innerHTML=velocity.length().toFixed(1)+" <span>m/s</span>";
  const distance=position.distanceTo(world.target.position);
  id("distance").innerHTML=Math.round(distance)+" <span>m</span>";
  id("mission-status").textContent=distance<15?"Approach the stranded vessel":"Locate the stranded vessel";
  projected.copy(world.target.position).project(world.camera);
  targetDirection.subVectors(world.target.position,world.camera.position);world.camera.getWorldDirection(cameraDirection);
  const behind=targetDirection.dot(cameraDirection)<0;
  if(behind){projected.x=-projected.x;projected.y=-projected.y;}
  const marker=id("target-marker");
  marker.style.left=THREE.MathUtils.clamp((projected.x*.5+.5)*innerWidth,35,innerWidth-35)+"px";
  marker.style.top=THREE.MathUtils.clamp((-projected.y*.5+.5)*innerHeight,85,innerHeight-115)+"px";
  marker.querySelector("small").textContent=behind?"TURN TO RESCUE":"RESCUE · "+Math.round(distance)+" m";
}
function updateUniverse(dt){
  for(const body of world.bodies){body.mesh.rotation.y+=dt*.025;if(body.clouds)body.clouds.rotation.y+=dt*.033;}
  const angle=elapsed*.021+.6;
  world.moon.position.set(43+Math.cos(angle)*38,12+Math.sin(angle)*4,-74+Math.sin(angle)*38);
  for(const [index,asteroid] of world.asteroids.entries()){ asteroid.angle+=dt*asteroid.speed;
    asteroid.mesh.position.set(23+Math.cos(asteroid.angle)*asteroid.r,asteroid.height,-70+Math.sin(asteroid.angle)*asteroid.r);
    asteroid.mesh.rotation.x+=dt*.08;asteroid.mesh.rotation.y+=dt*.13;asteroid.mesh.updateMatrix();world.asteroidField.setMatrixAt(index,asteroid.mesh.matrix);
  }
  world.asteroidField.instanceMatrix.needsUpdate=true;world.target.rotation.y+=dt*.12;
}
const transitionTarget=new THREE.Vector3();
function schedule(){frameHandle=requestAnimationFrame(animate);}
function animate(time){
  if(switching)return;
  const realDelta=previous?(time-previous)/1000:0,dt=Math.min(.1,realDelta);
  previous=time;elapsed+=dt;
  if(mode==="menu"){
    showcase.update(realDelta,pointer,reduced);renderer.render(showcase.scene,showcase.camera);schedule();return;
  }
  updateUniverse(dt);
  const camera=world.camera;
  if(mode==="tour"){
    transitionTime+=realDelta;
    const t=Math.min(1,transitionTime/18),angle=t*1.15-.75;
    cameraGoal.set(43+Math.sin(angle)*110,12+Math.sin(t*Math.PI)*19,-74+Math.cos(angle)*110);
    camera.position.lerp(cameraGoal,1-Math.exp(-dt*1.2));camera.lookAt(43,-7,-74);
    if(t===1)exit();
  }else if(mode==="launch"){
    transitionTime+=realDelta;
    const t=Math.min(1,transitionTime/(reduced?.25:2.9));
    if(t<.30){
      const phase=t/.30;
      launchCamera.position.copy(transitionStart).addScaledVector(launchDirection,18*phase**3);
      launchCamera.fov=showcase.camera.fov+phase*13;launchCamera.updateProjectionMatrix();
      curtain.style.opacity=THREE.MathUtils.smoothstep(phase,0,.78);
      renderer.render(showcase.scene,launchCamera);schedule();return;
    }
    const phase=(t-.30)/.70,ease=phase*phase*(3-2*phase);
    chaseGoals();camera.position.copy(flightStart).lerp(cameraGoal,ease);
    transitionTarget.copy(transitionLook).lerp(lookGoal,ease);camera.lookAt(transitionTarget);
    camera.fov=57+Math.sin(phase*Math.PI)*15;camera.updateProjectionMatrix();
    curtain.style.opacity=1-THREE.MathUtils.smoothstep(phase,0,.42);
    if(t===1){camera.fov=57;camera.updateProjectionMatrix();mode="game";hud.hidden=false;renderer.domElement.focus();curtain.style.opacity=0;}
  }else if(mode==="game"){
    accumulator+=dt;
    while(accumulator>=1/120&&mode==="game"){physics(1/120);accumulator-=1/120;}
    if(mode==="game"){chase(dt);updateHUD();if(++frames%5===0)predict();}
  }
  if(renderer.isFallback)renderer.renderWorld(world,camera);else renderer.render(world.scene,camera);schedule();
}
function loadWorld(callback){
  if(worldLoading)return;
  worldLoading=true;
  id("loading").hidden=false;
  id("loading").textContent="Preparing flight…";
  requestAnimationFrame(()=>setTimeout(async()=>{ try{ if(!textures)textures=await loadTextures(); world=createUniverse(id("universe"),renderer,textures);
      world.camera.position.set(-16,10,53);world.camera.lookAt(17,0,-64);
      id("loading").hidden=true;callback();
    }catch(error){
      console.error(error);id("loading").textContent="The flight engine could not initialize. Please retry.";
    }finally{worldLoading=false;}
  },40));
}
function bindCanvas(){
  const canvas=renderer.domElement;canvas.tabIndex=0;
  const orbitPointers=new Map();
  canvas.addEventListener("contextmenu",event=>{if(mode==="menu")event.preventDefault();});
  canvas.addEventListener("dblclick",event=>{if(mode==="menu")showcase.focus(event.clientX,event.clientY);});
  canvas.addEventListener("wheel",event=>{
    if(mode!=="menu")return;
    event.preventDefault();
    const units=event.deltaMode===1?16:event.deltaMode===2?innerHeight:1;
    showcase.zoom(Math.exp(THREE.MathUtils.clamp(event.deltaY*units,-300,300)*.0018),event.clientX,event.clientY);
  },{passive:false});
  canvas.addEventListener("pointermove",event=>{
    if(mode!=="menu"||!orbitPointers.has(event.pointerId))return;
    const previousPoint=orbitPointers.get(event.pointerId);
    const other=[...orbitPointers.entries()].find(([id])=>id!==event.pointerId)?.[1];
    if(other){
      const previousDistance=Math.hypot(previousPoint.x-other.x,previousPoint.y-other.y);
      const nextDistance=Math.hypot(event.clientX-other.x,event.clientY-other.y);
      if(previousDistance>0&&nextDistance>0)showcase.zoom(previousDistance/nextDistance);
      showcase.pan((event.clientX-previousPoint.x)*.45,(event.clientY-previousPoint.y)*.45);
    }else if(previousPoint.button===2)showcase.pan(event.clientX-previousPoint.x,event.clientY-previousPoint.y);
    else showcase.orbit(event.clientX-previousPoint.x,event.clientY-previousPoint.y);
    orbitPointers.set(event.pointerId,{x:event.clientX,y:event.clientY,button:previousPoint.button});
  });
  canvas.addEventListener("pointerdown",event=>{
    if(mode==="menu"){
      if(event.button!==0&&event.button!==2&&event.pointerType!=="touch")return;
      if(!orbitPointers.size)showcase.setDragging(true);
      orbitPointers.set(event.pointerId,{x:event.clientX,y:event.clientY,button:event.button});
      canvas.setPointerCapture(event.pointerId);canvas.classList.add("orbit-dragging");
      return;
    }
    if(mode!=="game")return;
    if(event.pointerType==="touch"){touch={id:event.pointerId,x:event.clientX,y:event.clientY};canvas.setPointerCapture(event.pointerId);}
    else if(canvas.requestPointerLock&&!document.pointerLockElement){
      const promise=canvas.requestPointerLock();if(promise?.catch)promise.catch(()=>{});
    }
  });
  for(const type of ["pointerup","pointercancel","lostpointercapture"])canvas.addEventListener(type,event=>{
    touch=null;orbitPointers.delete(event.pointerId);
    if(!orbitPointers.size){showcase.setDragging(false);canvas.classList.remove("orbit-dragging");}
  });
  if(!renderer.isFallback)canvas.addEventListener("webglcontextlost",event=>{event.preventDefault();startFallback("The WebGL context was lost.");});
}
function begin(){
  bindCanvas();showcase.update(0,pointer,reduced);renderer.render(showcase.scene,showcase.camera);
  document.body.classList.add("scene-ready");id("loading").hidden=true;previous=0;switching=false;schedule();
}
async function startFallback(reason){
  if(switching)return;
  switching=true;cancelAnimationFrame(frameHandle);
  if(showcase)showcase.dispose?.();
  if(renderer&&!renderer.isFallback)renderer.dispose();
  mode="menu";world=null;keys.clear();hud.hidden=true;result.hidden=true;id("tour").hidden=true;
  document.body.classList.remove("in-game","scene-ready");curtain.style.opacity=0;
  showCompatibility(reason+" Compatibility mode supports the live simulation and Play Beta with simplified graphics. Enable browser graphics acceleration and retry for full visual quality.",true);
  try{
    const compatible=await createFallback(id("universe"));renderer=compatible.renderer;showcase=compatible.showcase;
    begin();
  }catch(error){
    console.error(error);id("loading").hidden=true;
    showCompatibility("WebGL 2 and the interactive fallback could not initialize. The static preview is available. Enable graphics acceleration and retry.",true);
  }
}
async function initialize(){
  try{
    renderer=createRenderer(id("universe"));
    textures=await loadTextures();
    const maxAnisotropy=renderer.capabilities.getMaxAnisotropy();
    for(const texture of Object.values(textures))texture.anisotropy=Math.min(texture.anisotropy,maxAnisotropy);
    showcase=createShowcase(textures,renderer.isSoftwareRenderer);
    if(renderer.isSoftwareRenderer)showCompatibility("Software WebGL rendering · reduced graphics quality. Enable hardware acceleration for the best performance.");
    begin();
  }catch(error){
    console.error(error);await startFallback("WebGL 2 could not initialize.");
  }
}
window.addEventListener("resize",()=>{
  if(!renderer||!showcase)return;
  if(world){world.camera.aspect=innerWidth/innerHeight;world.camera.updateProjectionMatrix();}
  showcase.camera.aspect=innerWidth/innerHeight;showcase.camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);
});
requestAnimationFrame(()=>initialize());

