import * as THREE from "./vendor/three.module.min.js";

export const G=6.67430e-20;
export const scale=1000;
export const timeScale=850;
export const timeStep=12;
export const masses=[5.97e24,3.2e24];
export const radii=[6371,4650];
const initialSeparation=42000;
const difference=new THREE.Vector3();

export function initialState(){
  const total=masses[0]+masses[1],a=masses[1]/total,b=masses[0]/total;
  return {
    positions:[new THREE.Vector3(-initialSeparation*a,0,0),new THREE.Vector3(initialSeparation*b,0,0)],
    velocities:[new THREE.Vector3(1.8*a,-.45*a,0),new THREE.Vector3(-1.8*b,.45*b,0)],
    time:0,contact:false
  };
}
export function advance(state,dt){
  if(state.contact)return;
  difference.subVectors(state.positions[1],state.positions[0]);
  const distance=difference.length();
  if(distance<=radii[0]+radii[1]){state.contact=true;return;}
  difference.multiplyScalar(1/distance);
  state.velocities[0].addScaledVector(difference,G*masses[1]/(distance*distance)*dt);
  state.velocities[1].addScaledVector(difference,-G*masses[0]/(distance*distance)*dt);
  for(let i=0;i<2;i++)state.positions[i].addScaledVector(state.velocities[i],dt);
  state.time+=dt;
  state.contact=state.positions[0].distanceTo(state.positions[1])<=radii[0]+radii[1];
}
export function forecast(state){
  const model={positions:state.positions.map(p=>p.clone()),velocities:state.velocities.map(v=>v.clone()),time:state.time,contact:state.contact};
  const paths=[[],[]],start=model.time;
  while(!model.contact&&model.time-start<50000){
    if(Math.round((model.time-start)/timeStep)%12===0){
      for(let i=0;i<2;i++)paths[i].push(model.positions[i].clone().divideScalar(scale));
    }
    advance(model,timeStep);
  }
  for(let i=0;i<2;i++)paths[i].push(model.positions[i].clone().divideScalar(scale));
  return {paths,contactTime:model.contact?model.time:null};
}
const format=new Intl.NumberFormat("en-US",{maximumFractionDigits:0});
function scientific(value){
  const exponent=Math.floor(Math.log10(value));
  return (value/10**exponent).toFixed(2)+" × 10"+String(exponent).split("").map(n=>"⁰¹²³⁴⁵⁶⁷⁸⁹"[Number(n)]).join("");
}
export function updateReadouts(model,prediction){
  const distance=model.positions[0].distanceTo(model.positions[1]);
  const force=G*masses[0]*masses[1]/(distance*distance)*1000;
  const speed=model.velocities[0].distanceTo(model.velocities[1]);
  const remaining=prediction.contactTime===null?null:Math.max(0,prediction.contactTime-model.time);
  document.getElementById("sim-distance").textContent=format.format(distance)+" km";
  document.getElementById("sim-force").textContent=scientific(force)+" N";
  document.getElementById("sim-speed").textContent=speed.toFixed(2)+" km/s";
  document.getElementById("sim-time").textContent=remaining===null?"No contact forecast":Math.ceil(remaining/60)+" min";
  document.getElementById("sim-status").textContent=model.contact?"Contact detected":"Gravitational approach";
  return {distance,force,speed};
}
export function createSimulation(onImpact,onReset){
  let model=initialState(),prediction=forecast(model),accumulator=0,wait=0,forecastTimer=0,paused=false;
  function reset(){
    model=initialState();prediction=forecast(model);accumulator=0;wait=0;forecastTimer=0;
    onReset?.();return model;
  }
  function tick(delta){
    const dt=Math.min(delta,.5);
    if(!paused){
      if(model.contact){
        wait+=dt;
        if(wait>4.5)reset();
      }else{
        accumulator+=dt*timeScale;
        while(accumulator>=timeStep&&!model.contact){
          advance(model,timeStep);accumulator-=timeStep;
          if(model.contact){prediction=forecast(model);onImpact?.(model);break;}
        }
        forecastTimer+=dt;
        if(forecastTimer>.35){prediction=forecast(model);forecastTimer=0;}
      }
    }
    const metrics=updateReadouts(model,prediction);
    return {model,prediction,metrics,impactAge:wait,paused};
  }
  const pause=document.getElementById("sim-pause"),replay=document.getElementById("sim-replay");
  const toggle=()=>{paused=!paused;pause.textContent=paused?"Resume":"Pause";pause.setAttribute("aria-pressed",String(paused));};
  const restart=()=>{reset();paused=false;pause.textContent="Pause";pause.setAttribute("aria-pressed","false");};
  pause.addEventListener("click",toggle);replay.addEventListener("click",restart);
  return {tick,reset,dispose(){pause.removeEventListener("click",toggle);replay.removeEventListener("click",restart);}};
}

