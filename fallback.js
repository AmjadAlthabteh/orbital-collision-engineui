import * as THREE from "./vendor/three.module.min.js";
import {textureUrls} from "./materials.js";
import {createSimulation,scale,radii} from "./physics.js";
import {createCameraRig} from "./camera.js";
import earth from "./assets/fallback-earth.webp";
import mars from "./assets/fallback-mars.webp";
import saturn from "./assets/fallback-saturn.webp";
import moon from "./assets/fallback-moon.webp";

async function loadImage(url){
  const image=new Image();image.src=url;await image.decode();return image;
}
export async function createFallback(container){
  const [sky,...images]=await Promise.all([textureUrls.milkyWay,earth,mars,saturn,moon].map(loadImage));
  const canvas=document.createElement("canvas"),context=canvas.getContext("2d");
  canvas.tabIndex=0;canvas.setAttribute("aria-label","Interactive compatibility simulation");
  container.replaceChildren(canvas);
  const camera=new THREE.PerspectiveCamera(44,innerWidth/innerHeight,.06,2600);
  const bodies=[
    {position:new THREE.Vector3(),radius:radii[0]/scale},
    {position:new THREE.Vector3(),radius:radii[1]/scale},
    {position:new THREE.Vector3(42,23,-83),radius:8},
    {position:new THREE.Vector3(-43,16,-55),radius:3.7}
  ];
  const rig=createCameraRig(camera,bodies);
  const simulation=createSimulation();
  const projected=new THREE.Vector3(),view=new THREE.Vector3();
  const labels=[document.getElementById("planet-a"),document.getElementById("planet-b")];
  let width=innerWidth,height=innerHeight,ratio=Math.min(devicePixelRatio,1.45),frame,activeCamera=camera;
  function setSize(w,h){
    width=w;height=h;ratio=Math.min(devicePixelRatio,1.45);
    canvas.width=width*ratio;canvas.height=height*ratio;
    canvas.style.width=width+"px";canvas.style.height=height+"px";
    context.setTransform(ratio,0,0,ratio,0,0);
  }
  setSize(width,height);
  function project(point){
    view.copy(point).applyMatrix4(activeCamera.matrixWorldInverse);
    projected.copy(point).project(activeCamera);
    return {x:(projected.x*.5+.5)*width,y:(1-(projected.y*.5+.5))*height,depth:-view.z};
  }
  function drawPath(points,color){
    context.strokeStyle=color;context.lineWidth=1;context.setLineDash([5,6]);context.beginPath();
    let started=false;
    for(const point of points){
      const p=project(point);
      if(p.depth<=.1){started=false;continue;}
      if(started)context.lineTo(p.x,p.y);else{context.moveTo(p.x,p.y);started=true;}
    }
    context.stroke();context.setLineDash([]);
  }
  function drawSky(viewCamera){
    activeCamera=viewCamera;activeCamera.updateMatrixWorld();
    context.fillStyle="#03060b";context.fillRect(0,0,width,height);
    const skyWidth=width*1.35,skyHeight=height*1.35;
    context.globalAlpha=.6;
    context.drawImage(sky,-width*.175-Math.sin(activeCamera.rotation.y)*width*.10,-height*.175+Math.sin(activeCamera.rotation.x)*height*.09,skyWidth,skyHeight);
    context.globalAlpha=1;
  }
  function focalLength(){return height/(2*Math.tan(activeCamera.fov*Math.PI/360));}
  function drawPlanet(p,imageIndex,ringed=false){
    const radius=p.body.radius*focalLength()/p.depth;
    if(!Number.isFinite(radius)||radius<=0)return;
    if(ringed){
      context.save();context.translate(p.x,p.y);context.rotate(-.23);
      context.strokeStyle="#b8a58a65";context.lineWidth=radius*.32;context.beginPath();context.ellipse(0,0,radius*1.6,radius*.54,0,0,Math.PI*2);context.stroke();context.restore();
    }
    context.drawImage(images[imageIndex],p.x-radius,p.y-radius,radius*2,radius*2);
    return radius;
  }
  function render(_scene,viewCamera=camera){
    if(!frame)return;
    drawSky(viewCamera);
    drawPath(frame.prediction.paths[0],"#91bfd9a0");drawPath(frame.prediction.paths[1],"#d5a47ca0");
    const visible=bodies.map((body,index)=>({...project(body.position),body,index})).filter(p=>p.depth>.08).sort((a,b)=>b.depth-a.depth);
    for(const p of visible){
      const radius=drawPlanet(p,p.index,p.index===2);
      if(p.index<2){
        labels[p.index].style.left=p.x/width*100+"%";labels[p.index].style.top=(p.y-radius-8)/height*100+"%";
        labels[p.index].style.visibility=p.x>50&&p.x<width-50&&p.y-radius>40?"visible":"hidden";
      }
    }
    if(frame.model.contact){
      const contact=bodies[0].position.clone().lerp(bodies[1].position,radii[0]/(radii[0]+radii[1]));
      const p=project(contact);
      if(p.depth>0){
        const radius=(1+frame.impactAge*4)*focalLength()/p.depth;
        context.strokeStyle="rgba(255,205,155,"+Math.exp(-frame.impactAge)+")";
        context.lineWidth=2;context.beginPath();context.arc(p.x,p.y,radius,0,Math.PI*2);context.stroke();
      }
    }
  }
  const point=new THREE.Vector3();
  function drawGeometryPath(line,color){
    const data=line.geometry.attributes.position;
    if(!data||!line.visible)return;
    const count=Math.min(data.count,line.geometry.drawRange.count);
    const points=[];
    for(let i=0;i<count;i++)points.push(new THREE.Vector3().fromBufferAttribute(data,i));
    drawPath(points,color);
  }
  function drawCraft(craft,p,color,size){
    const radius=Math.max(5,Math.min(105,size*focalLength()/p.depth));
    const nose=project(point.set(0,0,-1.5).applyQuaternion(craft.quaternion).add(craft.position));
    const angle=Math.atan2(nose.y-p.y,nose.x-p.x)+Math.PI/2;
    context.save();context.translate(p.x,p.y);context.rotate(angle);
    context.fillStyle=color;context.strokeStyle="#d7e4ec";context.lineWidth=Math.max(.6,radius*.022);
    context.beginPath();context.moveTo(0,-radius);context.lineTo(radius*.36,radius*.40);context.lineTo(radius*.92,radius*.63);context.lineTo(radius*.42,radius*.88);context.lineTo(0,radius*.56);context.lineTo(-radius*.42,radius*.88);context.lineTo(-radius*.92,radius*.63);context.lineTo(-radius*.36,radius*.40);context.closePath();context.fill();context.stroke();
    context.fillStyle="#6bb4db";context.beginPath();context.ellipse(0,-radius*.17,radius*.13,radius*.26,0,0,Math.PI*2);context.fill();
    context.fillStyle="#9edcff";context.fillRect(-radius*.57,radius*.62,radius*.13,radius*.15);context.fillRect(radius*.44,radius*.62,radius*.13,radius*.15);
    context.restore();
  }
  function renderWorld(world,viewCamera){
    drawSky(viewCamera);
    for(const orbit of world.lines)drawGeometryPath(orbit,"#6588a45e");
    drawGeometryPath(world.trajectory,world.trajectory.material.color.getStyle());
    const imageIndices=[2,0,3,1];
    const objects=[];
    for(let i=0;i<world.bodies.length;i++){
      const body=world.bodies[i],p=project(body.position);
      if(p.depth>.1)objects.push({...p,body,index:i,kind:"planet"});
    }
    for(const asteroid of world.asteroids){
      const p=project(asteroid.mesh.position);
      if(p.depth>.1)objects.push({...p,body:asteroid,kind:"asteroid"});
    }
    for(const [craft,color,size] of [[world.target,"#a9826a",1.7],[world.ship,"#b8c4cc",1.45]]){
      if(!craft.visible)continue;
      const p=project(craft.position);if(p.depth>.1)objects.push({...p,craft,color,size,kind:"craft"});
    }
    objects.sort((a,b)=>b.depth-a.depth);
    for(const p of objects){
      if(p.kind==="planet"){drawPlanet(p,imageIndices[p.index],p.index===0);continue;}
      if(p.kind==="craft"){drawCraft(p.craft,p,p.color,p.size);continue;}
      const radius=p.body.radius*focalLength()/p.depth;
      if(radius<.65||p.x<-radius||p.x>width+radius||p.y<-radius||p.y>height+radius)continue;
      const fill=context.createRadialGradient(p.x-radius*.33,p.y-radius*.38,.01,p.x,p.y,radius);
      fill.addColorStop(0,"#9b9388");fill.addColorStop(.57,"#59544d");fill.addColorStop(1,"#1a1918");
      context.fillStyle=fill;context.beginPath();context.ellipse(p.x,p.y,radius,radius*.77,.25,0,Math.PI*2);context.fill();
    }
  }
  function update(delta,pointer,reduced){
    frame=simulation.tick(delta);
    bodies[0].position.copy(frame.model.positions[0]).divideScalar(scale);
    bodies[1].position.copy(frame.model.positions[1]).divideScalar(scale);
    rig.update(delta,pointer,reduced);
  }
  const showcase={...rig,camera,update,dispose:simulation.dispose};
  return {showcase,renderer:{domElement:canvas,render,renderWorld,setSize,isFallback:true}};
}


