import * as THREE from "./vendor/three.module.min.js";
import earth from "./assets/earth.webp";
import mars from "./assets/mars.webp";
import clouds from "./assets/clouds.webp";
import earthNormal from "./assets/earth-normal.webp";
import earthRoughness from "./assets/earth-roughness.webp";
import marsNormal from "./assets/mars-normal.webp";
import moon from "./assets/moon.webp";
import saturn from "./assets/saturn.webp";
import rings from "./assets/saturn-ring.webp";
import milkyWay from "./assets/milky-way.webp";

export const textureUrls={earth,mars,clouds,earthNormal,earthRoughness,marsNormal,moon,saturn,rings,milkyWay};
export const sunDirection=new THREE.Vector3(-.62,.44,.65).normalize();
let texturePromise;
export function loadTextures(){
  if(!texturePromise){
    const loader=new THREE.TextureLoader();
    const colorMaps=new Set(["earth","mars","moon","saturn","rings","milkyWay"]);
    texturePromise=Promise.all(Object.entries(textureUrls).map(async ([name,url])=>{
      const map=await loader.loadAsync(url);
      map.colorSpace=colorMaps.has(name)?THREE.SRGBColorSpace:THREE.NoColorSpace;
      map.wrapS=THREE.RepeatWrapping;
      map.anisotropy=8;
      return [name,map];
    })).then(entries=>Object.fromEntries(entries));
  }
  return texturePromise;
}
export function makeCelestialBody(textures,type,radius,segments=80){
  const group=new THREE.Group();
  const normalMap=type==="earth"?textures.earthNormal:type==="mars"?textures.marsNormal:null;
  const material=new THREE.MeshStandardMaterial({
    map:textures[type],normalMap,normalScale:new THREE.Vector2(type==="mars"?.8:.55,type==="mars"?.8:.55),
    roughnessMap:type==="earth"?textures.earthRoughness:null,
    roughness:type==="earth"?.8:.94,metalness:0
  });
  const surface=new THREE.Mesh(new THREE.SphereGeometry(radius,segments,Math.round(segments*.65)),material);
  surface.castShadow=true;surface.receiveShadow=true;group.add(surface);
  surface.rotation.z=type==="earth"?.14:.05;
  let clouds=null;
  if(type==="earth"){
    clouds=new THREE.Mesh(new THREE.SphereGeometry(radius*1.008,segments,Math.round(segments*.65)),new THREE.MeshStandardMaterial({
      color:0xe2e8ef,alphaMap:textures.clouds,transparent:true,opacity:.83,depthWrite:false,roughness:1
    }));
    clouds.receiveShadow=true;group.add(clouds);
  }
  if(type!=="moon"){
    const tint=type==="earth"?0x77b8ed:type==="mars"?0xd5a47f:0xc8b990;
    const rim=new THREE.Mesh(new THREE.SphereGeometry(radius*(type==="earth"?1.026:1.012),64,40),new THREE.ShaderMaterial({
      uniforms:{tint:{value:new THREE.Color(tint)},sun:{value:sunDirection},strength:{value:type==="earth"?.82:type==="mars"?.25:.16}},
      vertexShader:"varying vec3 n;varying vec3 p;void main(){vec4 w=modelMatrix*vec4(position,1.);p=w.xyz;n=normalize(mat3(modelMatrix)*normal);gl_Position=projectionMatrix*viewMatrix*w;}",
      fragmentShader:"uniform vec3 tint;uniform vec3 sun;uniform float strength;varying vec3 n;varying vec3 p;void main(){vec3 N=normalize(n);vec3 V=normalize(cameraPosition-p);float rim=pow(1.-max(0.,dot(N,V)),3.8);float day=smoothstep(-.24,.57,dot(N,sun));float scatter=pow(1.-max(0.,dot(N,V)),1.7)*day*.12;gl_FragColor=vec4(tint,(rim*day+scatter)*strength);}",
      transparent:true,depthWrite:false,side:THREE.FrontSide
    }));
    group.add(rim);
  }
  return {group,surface,clouds,radius};
}
export function makeSky(textures){
  const group=new THREE.Group();
  const sky=new THREE.Mesh(new THREE.SphereGeometry(1800,48,32),new THREE.MeshBasicMaterial({
    map:textures.milkyWay,color:0xa8b2c1,side:THREE.BackSide,depthWrite:false,toneMapped:false
  }));
  sky.rotation.set(.28,.58,-.17);group.add(sky);
  let seed=487;
  const random=()=>{seed=seed*16807%2147483647;return seed/2147483647;};
  const count=7000,positions=new Float32Array(count*3),colors=new Float32Array(count*3),sizes=new Float32Array(count);
  for(let i=0;i<count;i++){
    const z=random()*2-1,angle=random()*Math.PI*2,r=Math.sqrt(1-z*z),distance=650+random()*800;
    positions.set([Math.cos(angle)*r*distance,z*distance,Math.sin(angle)*r*distance],i*3);
    const bright=.22+Math.pow(random(),4)*.7,warm=random();
    colors.set([bright*(.86+warm*.14),bright*.92,bright*(1-warm*.14)],i*3);
    sizes[i]=.65+Math.pow(random(),5)*1.5;
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute("position",new THREE.BufferAttribute(positions,3));
  geometry.setAttribute("starColor",new THREE.BufferAttribute(colors,3));
  geometry.setAttribute("starSize",new THREE.BufferAttribute(sizes,1));
  group.add(new THREE.Points(geometry,new THREE.ShaderMaterial({
    uniforms:{pixelRatio:{value:Math.min(devicePixelRatio,1.5)}},
    vertexShader:"attribute vec3 starColor;attribute float starSize;varying vec3 c;uniform float pixelRatio;void main(){c=starColor;gl_PointSize=starSize*pixelRatio;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
    fragmentShader:"varying vec3 c;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(c,1.-smoothstep(.08,.5,d));}",
    transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false
  })));
  return group;
}
export function addSun(scene,shadows=false){
  scene.add(new THREE.HemisphereLight(0xa9bdd1,0x111319,.17));
  const sun=new THREE.DirectionalLight(0xfff3e0,3.25);
  sun.position.copy(sunDirection).multiplyScalar(150);
  if(shadows){
    sun.castShadow=true;
    sun.shadow.mapSize.set(1536,1536);
    Object.assign(sun.shadow.camera,{left:-40,right:40,top:40,bottom:-40,near:1,far:260});
    sun.shadow.normalBias=.035;sun.shadow.bias=-.00015;
  }
  scene.add(sun);return sun;
}
