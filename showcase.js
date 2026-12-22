import * as THREE from "./vendor/three.module.min.js";
import {ringGeometry} from "./scene.js";
import {makeCelestialBody,makeSky,addSun} from "./materials.js";
import {createSimulation,scale,radii,masses,G,timeScale} from "./physics.js";
import {createCameraRig} from "./camera.js";

function line(color,opacity,dashed=false){
  const geometry=new THREE.BufferGeometry();
  const material=dashed?new THREE.LineDashedMaterial({color,transparent:true,opacity,dashSize:.45,gapSize:.32}):new THREE.LineBasicMaterial({color,transparent:true,opacity});
  const object=new THREE.Line(geometry,material);object.frustumCulled=false;return object;
}
function updateLine(object,points){
  const positions=object.geometry.attributes.position;
  if(!positions||positions.count!==points.length){object.geometry.dispose();object.geometry=new THREE.BufferGeometry().setFromPoints(points);}else{for(let i=0;i<points.length;i++)positions.setXYZ(i,points[i].x,points[i].y,points[i].z);positions.needsUpdate=true;}
  if(object.material.isLineDashedMaterial)object.computeLineDistances();
}
function impactEffects(scene){
  const fragmentCount=96,dustCount=420;
  const fragments=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.22,1),new THREE.MeshStandardMaterial({color:0x887063,roughness:.95}),fragmentCount);
  fragments.instanceMatrix.setUsage(THREE.DynamicDrawUsage);fragments.frustumCulled=false;fragments.visible=false;scene.add(fragments);
  const geometry=new THREE.BufferGeometry(),positions=new Float32Array(dustCount*3),colors=new Float32Array(dustCount*3);
  geometry.setAttribute("position",new THREE.BufferAttribute(positions,3));geometry.setAttribute("color",new THREE.BufferAttribute(colors,3));
  const dust=new THREE.Points(geometry,new THREE.PointsMaterial({size:.11,vertexColors:true,transparent:true,opacity:.7,depthWrite:false,blending:THREE.AdditiveBlending}));
  dust.frustumCulled=false;dust.visible=false;scene.add(dust);
  const flash=new THREE.PointLight(0xffd4a9,0,24,2);scene.add(flash);
  const wave=new THREE.Mesh(new THREE.RingGeometry(.97,1,96),new THREE.MeshBasicMaterial({color:0xffd5ad,transparent:true,opacity:0,side:THREE.DoubleSide,depthWrite:false}));
  wave.visible=false;scene.add(wave);
  const particles=[],origin=new THREE.Vector3(),normal=new THREE.Vector3(),tangent=new THREE.Vector3(),bitangent=new THREE.Vector3(),gravity=new THREE.Vector3();
  const dummy=new THREE.Object3D(),rotationAxis=new THREE.Vector3(0,0,1);
  let active=false,impactSpeed=0,seed=903;
  const random=()=>{seed=seed*16807%2147483647;return seed/2147483647;};
  function start(model){
    normal.subVectors(model.positions[1],model.positions[0]).normalize();
    origin.copy(model.positions[0]).addScaledVector(normal,radii[0]).divideScalar(scale);
    tangent.crossVectors(normal,Math.abs(normal.y)>.9?rotationAxis:new THREE.Vector3(0,1,0)).normalize();
    bitangent.crossVectors(normal,tangent);
    impactSpeed=model.velocities[0].distanceTo(model.velocities[1])*timeScale/scale;
    particles.length=0;
    for(let i=0;i<fragmentCount+dustCount;i++){
      const angle=random()*Math.PI*2;
      const velocity=tangent.clone().multiplyScalar(Math.cos(angle)).addScaledVector(bitangent,Math.sin(angle)).addScaledVector(normal,(random()-.5)*.5);
      velocity.multiplyScalar(impactSpeed*(.23+random()*.78));
      const size=.35+random()*1.2,color=new THREE.Color().setRGB(.65+random()*.3,.39+random()*.38,.20+random()*.3);
      particles.push({position:origin.clone(),velocity,size,rotation:random()*6,spin:(random()-.5)*4});
      if(i<fragmentCount)fragments.setColorAt(i,color);else colors.set([color.r,color.g,color.b],(i-fragmentCount)*3);
    }
    geometry.attributes.color.needsUpdate=true;if(fragments.instanceColor)fragments.instanceColor.needsUpdate=true;
    flash.position.copy(origin);wave.position.copy(origin);wave.quaternion.setFromUnitVectors(rotationAxis,normal);
    flash.intensity=90+impactSpeed*12;active=true;fragments.visible=dust.visible=wave.visible=true;
  }
  function reset(){active=false;fragments.visible=dust.visible=wave.visible=false;flash.intensity=0;}
  function update(dt,age,model,paused){
    if(!active)return;
    if(!paused){
      const step=Math.min(dt,.05);
      for(let i=0;i<particles.length;i++){
        const particle=particles[i];
        // Ballistic ejecta are initialized from the calculated contact speed;
        // their subsequent motion responds to both planetary gravity sources.
        for(let p=0;p<2;p++){
          gravity.copy(model.positions[p]).divideScalar(scale).sub(particle.position);
          const distance=Math.max(radii[p]/scale,gravity.length());
          particle.velocity.addScaledVector(gravity.normalize(),G*masses[p]*timeScale*timeScale/(scale**3*distance*distance)*step);
        }
        particle.position.addScaledVector(particle.velocity,step);
        particle.rotation+=particle.spin*step;
        if(i<fragmentCount){
          dummy.position.copy(particle.position);dummy.rotation.set(particle.rotation*.6,particle.rotation,particle.rotation*.3);
          dummy.scale.setScalar(particle.size);dummy.updateMatrix();fragments.setMatrixAt(i,dummy.matrix);
        }else positions.set([particle.position.x,particle.position.y,particle.position.z],(i-fragmentCount)*3);
      }
      fragments.instanceMatrix.needsUpdate=true;geometry.attributes.position.needsUpdate=true;
    }
    flash.intensity=(90+impactSpeed*12)*Math.exp(-age*11);
    wave.scale.setScalar(.8+age*impactSpeed*.76);wave.material.opacity=.42*Math.exp(-age*1.1);
    dust.material.opacity=.68*Math.exp(-age*.42);
  }
  return {start,reset,update};
}
export function createShowcase(textures,software=false){
  const scene=new THREE.Scene();scene.background=new THREE.Color(0x020306);
  const camera=new THREE.PerspectiveCamera(44,innerWidth/innerHeight,.06,2600);
  scene.add(makeSky(textures));addSun(scene,!software);
  const colors=[0x91bfd9,0xd5a47c];
  const planets=[makeCelestialBody(textures,"earth",radii[0]/scale,software?64:112),makeCelestialBody(textures,"mars",radii[1]/scale,software?64:112)];
  planets.forEach(body=>scene.add(body.group));
  const saturn=makeCelestialBody(textures,"saturn",8,64);saturn.group.position.set(42,23,-83);scene.add(saturn.group);
  const rings=new THREE.Mesh(ringGeometry(8,1.36,1.94),new THREE.MeshStandardMaterial({map:textures.rings,transparent:true,side:THREE.DoubleSide,depthWrite:false,roughness:1}));
  rings.rotation.set(1.23,.22,-.18);rings.receiveShadow=true;saturn.group.add(rings);
  const moon=makeCelestialBody(textures,"moon",3.7,48);moon.group.position.set(-43,16,-55);scene.add(moon.group);
  const bodies=[...planets,saturn,moon].map(body=>({position:body.group.position,radius:body.radius}));
  const rig=createCameraRig(camera,bodies);
  const predicted=colors.map(color=>line(color,.60,true));
  const history=colors.map(color=>line(color,.36));
  predicted.concat(history).forEach(path=>scene.add(path));
  const trails=[[],[]],gapLine=line(0x93aab8,.37,true);scene.add(gapLine);
  const arrows=colors.map(color=>new THREE.ArrowHelper(new THREE.Vector3(1,0,0),new THREE.Vector3(),3,color,.65,.29));
  arrows.forEach(arrow=>scene.add(arrow));
  const effects=impactEffects(scene);
  const simulation=createSimulation(effects.start,()=>{effects.reset();trails.forEach(trail=>trail.length=0);lastPrediction=null;});
  let spin=0,lastPrediction=null,trailTimer=0;
  const labels=[document.getElementById("planet-a"),document.getElementById("planet-b")];
  const direction=new THREE.Vector3(),first=new THREE.Vector3(),second=new THREE.Vector3(),projected=new THREE.Vector3();
  function update(delta,pointer,reduced){
    const {model,prediction,metrics,impactAge,paused}=simulation.tick(delta);
    if(!paused){spin+=Math.min(delta,.1)*.075;trailTimer+=delta;}
    for(let i=0;i<2;i++){
      const body=planets[i];body.group.position.copy(model.positions[i]).divideScalar(scale);
      body.surface.rotation.y=spin*(i===0?1:-1.2);
      if(body.clouds)body.clouds.rotation.y=spin*1.34;
      if(trailTimer>.16&&!model.contact){trails[i].push(body.group.position.clone());if(trails[i].length>100)trails[i].shift();updateLine(history[i],trails[i]);}
      if(prediction!==lastPrediction)updateLine(predicted[i],prediction.paths[i]);
    }
    if(trailTimer>.16)trailTimer=0;
    if(prediction!==lastPrediction)lastPrediction=prediction;
    saturn.surface.rotation.y=spin*.45;moon.surface.rotation.y=spin*.25;
    direction.subVectors(planets[1].group.position,planets[0].group.position).normalize();
    first.copy(planets[0].group.position).addScaledVector(direction,radii[0]/scale);
    second.copy(planets[1].group.position).addScaledVector(direction,-radii[1]/scale);
    updateLine(gapLine,[first,second]);
    const length=Math.min(first.distanceTo(second)*.38,2.2+Math.min(metrics.force/1e23*.3,4));
    arrows[0].position.copy(first);arrows[0].setDirection(direction);
    arrows[1].position.copy(second);arrows[1].setDirection(direction.clone().negate());
    for(const arrow of arrows){arrow.visible=length>.35&&!model.contact;arrow.setLength(Math.max(.1,length),Math.min(.65,length*.38),Math.min(.29,length*.18));}
    effects.update(delta,impactAge,model,paused);
    rig.update(delta,pointer,reduced);
    for(let i=0;i<2;i++){
      projected.copy(planets[i].group.position);projected.y+=radii[i]/scale+1.5;projected.project(camera);
      labels[i].style.left=(projected.x*.5+.5)*100+"%";labels[i].style.top=(-projected.y*.5+.5)*100+"%";
      labels[i].style.visibility=projected.z<1&&Math.abs(projected.x)<.92&&Math.abs(projected.y)<.94?"visible":"hidden";
    }
  }
  return {...rig,scene,camera,update,dispose:simulation.dispose};
}


