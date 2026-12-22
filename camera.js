import * as THREE from "./vendor/three.module.min.js";

export function createCameraRig(camera,bodies){
  const defaultCenter=new THREE.Vector3(5,-4,0);
  const center=defaultCenter.clone(),desiredCenter=center.clone(),panOffset=new THREE.Vector3();
  const right=new THREE.Vector3(),up=new THREE.Vector3(),move=new THREE.Vector3(),offset=new THREE.Vector3();
  const panVelocity=new THREE.Vector3(),angularVelocity=new THREE.Vector2();
  const raycaster=new THREE.Raycaster(),cursor=new THREE.Vector2(),sphere=new THREE.Sphere(),hit=new THREE.Vector3();
  let yaw=-.075,pitch=.24,actualYaw=yaw,actualPitch=pitch,zoomFactor=1,distance=66,focused=-1,dragging=false;
  const baseDistance=()=>Math.max(66,66*.9/camera.aspect);
  camera.position.set(0,15,66);camera.lookAt(center);camera.updateMatrixWorld();
  function pick(x,y){
    if(!Number.isFinite(x)||!Number.isFinite(y))return -1;
    cursor.set(x/innerWidth*2-1,-y/innerHeight*2+1);raycaster.setFromCamera(cursor,camera);
    let closest=Infinity,index=-1;
    for(let i=0;i<bodies.length;i++){
      sphere.set(bodies[i].position,bodies[i].radius);
      if(raycaster.ray.intersectSphere(sphere,hit)){
        const d=hit.distanceToSquared(camera.position);
        if(d<closest){closest=d;index=i;}
      }
    }
    return index;
  }
  function orbit(dx,dy){
    const changeX=-dx*.006,changeY=dy*.006;
    yaw+=changeX;pitch=THREE.MathUtils.clamp(pitch+changeY,-1.35,1.35);
    angularVelocity.set(changeX,changeY).multiplyScalar(35);
  }
  function pan(dx,dy){
    right.setFromMatrixColumn(camera.matrixWorld,0);
    up.setFromMatrixColumn(camera.matrixWorld,1);
    const units=2*distance*Math.tan(THREE.MathUtils.degToRad(camera.fov*.5))/Math.max(1,innerHeight);
    move.copy(right).multiplyScalar(-dx*units).addScaledVector(up,dy*units);
    panOffset.add(move).clampLength(0,260);panVelocity.copy(move).multiplyScalar(35);
  }
  function zoom(factor,x,y){
    if(factor<1){
      const target=pick(x,y);
      if(target>=0&&focused!==target){focused=target;panOffset.set(0,0,0);}
    }
    zoomFactor=THREE.MathUtils.clamp(zoomFactor*factor,focused>=0?.045:.28,4);
    if(factor>1&&zoomFactor>=1.3){focused=-1;panOffset.set(0,0,0);}
  }
  function focus(x,y){
    const target=pick(x,y);
    if(target<0)return;
    focused=target;panOffset.set(0,0,0);
    zoomFactor=THREE.MathUtils.clamp(bodies[target].radius*4.1/baseDistance(),.14,.9);
  }
  function reset(){
    yaw=-.075;pitch=.24;zoomFactor=1;focused=-1;
    panOffset.set(0,0,0);panVelocity.set(0,0,0);angularVelocity.set(0,0);
  }
  function setDragging(value){
    dragging=value;
    if(value){angularVelocity.set(0,0);panVelocity.set(0,0,0);}
  }
  function avoidSurfaces(position){
    for(let pass=0;pass<3;pass++){
      for(const body of bodies){
        offset.subVectors(position,body.position);
        const minimum=body.radius+.65;
        if(offset.lengthSq()<minimum*minimum){
          if(offset.lengthSq()<1e-7)offset.set(0,0,1);
          position.copy(body.position).add(offset.setLength(minimum));
        }
      }
    }
  }
  function update(delta,pointer,reduced){
    const dt=Math.min(.1,delta),smoothing=delta===0?1:1-Math.exp(-dt*5);
    if(!dragging){
      yaw+=angularVelocity.x*dt;pitch=THREE.MathUtils.clamp(pitch+angularVelocity.y*dt,-1.35,1.35);
      panOffset.addScaledVector(panVelocity,dt).clampLength(0,260);
      const damping=Math.exp(-dt*8);angularVelocity.multiplyScalar(damping);panVelocity.multiplyScalar(damping);
    }
    const x=reduced?0:pointer.x,y=reduced?0:pointer.y;
    if(focused>=0)desiredCenter.copy(bodies[focused].position);else desiredCenter.copy(defaultCenter);
    desiredCenter.add(panOffset);center.lerp(desiredCenter,smoothing);
    actualYaw=THREE.MathUtils.lerp(actualYaw,yaw+x*.13,smoothing);
    actualPitch=THREE.MathUtils.lerp(actualPitch,THREE.MathUtils.clamp(pitch-y*.09,-1.38,1.38),smoothing);
    const minimum=focused>=0?bodies[focused].radius+.8:18;
    distance=THREE.MathUtils.lerp(distance,Math.max(minimum,baseDistance()*zoomFactor),smoothing);
    camera.position.set(Math.sin(actualYaw)*Math.cos(actualPitch)*distance,Math.sin(actualPitch)*distance,Math.cos(actualYaw)*Math.cos(actualPitch)*distance).add(center);
    avoidSurfaces(camera.position);camera.lookAt(center);camera.updateMatrixWorld();
  }
  return {orbit,pan,zoom,focus,reset,setDragging,update};
}
