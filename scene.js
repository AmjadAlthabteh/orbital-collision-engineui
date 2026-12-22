import * as THREE from "./vendor/three.module.min.js";
import {makeCelestialBody,makeSky,addSun,sunDirection} from "./materials.js";

export { THREE };
let seed = 10943;
function random() {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
}
function hash(x, y, z) {
  let value = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1446648777);
  value=Math.imul(value ^ (value >>> 13),1274126177);
  return ((value ^ (value >>> 16)) >>> 0) / 4294967295;
}
function noise(x,y,z) {
  const i=Math.floor(x),j=Math.floor(y),k=Math.floor(z);
  let a=x-i,b=y-j,c=z-k;
  a=a*a*(3-2*a);b=b*b*(3-2*b);c=c*c*(3-2*c);
  const lerp=(l,r,t)=>l+(r-l)*t;
  return lerp(lerp(lerp(hash(i,j,k),hash(i+1,j,k),a),lerp(hash(i,j+1,k),hash(i+1,j+1,k),a),b),
    lerp(lerp(hash(i,j,k+1),hash(i+1,j,k+1),a),lerp(hash(i,j+1,k+1),hash(i+1,j+1,k+1),a),b),c);
}
export function ringGeometry(radius,inner,outer) {
  const geo=new THREE.RingGeometry(radius*inner,radius*outer,192,32);
  const positions=geo.attributes.position;
  const uvs=geo.attributes.uv;
  for(let i=0;i<positions.count;i++){
    const x=positions.getX(i),y=positions.getY(i);
    const distance=Math.sqrt(x*x+y*y);
    uvs.setXY(i,(distance-radius*inner)/(radius*(outer-inner)),.5);
  }
  return geo;
}
function planet(scene,textures,position,radius,type,mu,rings=false){
  const body=makeCelestialBody(textures,type,radius);
  body.group.position.set(...position);scene.add(body.group);
  if(rings){
    const ring=new THREE.Mesh(ringGeometry(radius,1.3,2.15),new THREE.MeshStandardMaterial({
      map:textures.rings,transparent:true,side:THREE.DoubleSide,depthWrite:false,roughness:1
    }));
    ring.rotation.set(Math.PI*.68,-.23,0);ring.receiveShadow=true;body.group.add(ring);
  }
  return {...body,mesh:body.surface,mu,position:body.group.position};
}
function shipModel(color=0xc8d3da) {
  const ship=new THREE.Group();
  const metal=new THREE.MeshStandardMaterial({color,metalness:.65,roughness:.45});
  const dark=new THREE.MeshStandardMaterial({color:0x27323a,metalness:.5,roughness:.5});
  const cockpit=new THREE.MeshStandardMaterial({color:0x2c6b89,metalness:.65,roughness:.15,emissive:0x0b2434});
  function part(geometry,material,x,y,z){
    const mesh=new THREE.Mesh(geometry,material);mesh.position.set(x,y,z);ship.add(mesh);return mesh;
  }
  const hull=part(new THREE.CylinderGeometry(.22,.43,2.1,6),metal,0,0,0);hull.rotation.x=-Math.PI/2;
  const nose=part(new THREE.ConeGeometry(.22,.65,6),metal,0,0,-1.37);nose.rotation.x=-Math.PI/2;
  part(new THREE.BoxGeometry(.42,.24,.64),cockpit,0,.24,-.42);
  for(const side of [-1,1]){
    const wing=part(new THREE.BoxGeometry(.95,.09,.78),metal,side*.66,-.05,.13);wing.rotation.y=side*.22;
    const engine=part(new THREE.CylinderGeometry(.16,.22,.96,8),dark,side*.54,0,.65);engine.rotation.x=Math.PI/2;
    part(new THREE.SphereGeometry(.14,12,8),new THREE.MeshBasicMaterial({color:0x83c9e9}),side*.54,0,1.15);
  }
  return ship;
}
function orbitLine(scene,center,radius,tilt=0){
  const points=[];
  for(let i=0;i<=160;i++){
    const a=i/160*Math.PI*2;
    points.push(new THREE.Vector3(center.x+Math.cos(a)*radius,center.y+Math.sin(a)*radius*Math.sin(tilt),center.z+Math.sin(a)*radius*Math.cos(tilt)));
  }
  const line=new THREE.Line(new THREE.BufferGeometry().setFromPoints(points),new THREE.LineBasicMaterial({color:0x547187,transparent:true,opacity:.24}));
  scene.add(line);return line;
}
export function createRenderer(container){
  // WebGL 2 is required by the bundled Three.js version. A second attempt avoids
  // high-performance and multisampling preferences that some drivers reject.
  let renderer,context;
  for(const options of [
    {antialias:true,powerPreference:"high-performance"},
    {antialias:false,powerPreference:"default"}
  ]){
    const canvas=document.createElement("canvas");
    try{
      context=canvas.getContext("webgl2",{...options,alpha:false,failIfMajorPerformanceCaveat:false});
      if(!context)continue;
      renderer=new THREE.WebGLRenderer({canvas,context,...options});
      break;
    }catch(error){console.warn("WebGL 2 initialization attempt failed",error);}
  }
  if(!renderer)throw new Error("WebGL 2 context unavailable");
  const debug=context.getExtension("WEBGL_debug_renderer_info");
  const rendererName=debug?context.getParameter(debug.UNMASKED_RENDERER_WEBGL):"";
  renderer.isSoftwareRenderer=/swiftshader|llvmpipe|software|microsoft basic render/i.test(rendererName);
  renderer.setPixelRatio(Math.min(devicePixelRatio,renderer.isSoftwareRenderer?.75:1.5));
  renderer.setSize(innerWidth,innerHeight);
  renderer.outputColorSpace=THREE.SRGBColorSpace;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.03;
  renderer.shadowMap.enabled=!renderer.isSoftwareRenderer;
  renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  container.appendChild(renderer.domElement);
  return renderer;
}
export function createUniverse(container,renderer,textures){
  const scene=new THREE.Scene();
  const camera=new THREE.PerspectiveCamera(57,innerWidth/innerHeight,.08,2600);
  scene.add(makeSky(textures));addSun(scene);
  const sun=new THREE.Mesh(new THREE.SphereGeometry(12,32,24),new THREE.MeshBasicMaterial({color:0xffecd0,toneMapped:false}));
  sun.position.copy(sunDirection).multiplyScalar(600);scene.add(sun);
  const giant=planet(scene,textures,[43,-7,-74],29,"saturn",2500,true);
  const blue=planet(scene,textures,[-79,5,-130],19,"earth",1050);
  const moon=planet(scene,textures,[18,17,-36],5.1,"moon",95);
  const farMoon=planet(scene,textures,[-31,-20,-95],6.5,"mars",140);
  const bodies=[giant,blue,moon,farMoon];
  const lines=[orbitLine(scene,new THREE.Vector3(43,12,-74),38,.105)]; lines.forEach(line=>line.visible=false);
  const asteroidGeometry=new THREE.IcosahedronGeometry(1,2);
  const p=asteroidGeometry.attributes.position;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    const factor=.75+noise(x*3+12,y*3,z*3)*.43+noise(x*19,y*19,z*19)*.13;
    p.setXYZ(i,x*factor,y*factor,z*factor);
  }
  asteroidGeometry.computeVertexNormals();
  const material=new THREE.MeshStandardMaterial({color:0x9b9187,map:moon.mesh.material.map,roughness:1,flatShading:false});
  const asteroids=[];
  const asteroidField=new THREE.InstancedMesh(asteroidGeometry,material,115);asteroidField.instanceMatrix.setUsage(THREE.DynamicDrawUsage);asteroidField.frustumCulled=false;scene.add(asteroidField);
  for(let i=0;i<115;i++){
    const angle=random()*Math.PI*2,r=37+random()*62;
    const size=.3+Math.pow(random(),2)*2.5;
    const mesh=new THREE.Object3D();
    let height=-8+(random()-.5)*23; if(Math.abs(height)<8)height=height<0?-8-height*.15:8+height*.15; mesh.position.set(23+Math.cos(angle)*r,height,-70+Math.sin(angle)*r);
    mesh.scale.setScalar(size);mesh.rotation.set(random()*6,random()*6,random()*6);
    mesh.updateMatrix();asteroidField.setMatrixAt(i,mesh.matrix);asteroids.push({mesh,radius:size*1.12,angle,r,height:mesh.position.y,speed:.008+random()*.009});
  }
  const ship=shipModel();scene.add(ship);ship.visible=false;
  const target=shipModel(0xbb8d65);target.scale.setScalar(1.45);target.position.set(0,1,-61);target.rotation.z=.38;scene.add(target);
  const marker=new THREE.PointLight(0x91e4be,12,8);target.add(marker);
  const pathGeometry=new THREE.BufferGeometry();
  pathGeometry.setAttribute("position",new THREE.BufferAttribute(new Float32Array(128*3),3));
  const trajectory=new THREE.Line(pathGeometry,new THREE.LineBasicMaterial({color:0x83c1df,transparent:true,opacity:.75}));
  trajectory.frustumCulled=false;trajectory.visible=false;scene.add(trajectory);
  return {scene,camera,renderer,bodies,asteroids,asteroidField,ship,target,trajectory,lines,giant,moon,farMoon};
}










