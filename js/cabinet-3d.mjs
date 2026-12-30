import * as THREE from "./vendor/three.module.min.js";
import * as CANNON from "./vendor/cannon-es.js";
import { RoundedBoxGeometry } from "./vendor/RoundedBoxGeometry.js";

const FIXED_STEP = 1 / 60;
const BALL = 1;
const CUBE = 2;
const FRAME = 4;
const SUPPORT = 8;
const CLAW = 16;
const clamp = THREE.MathUtils.clamp;
const palette = [0x455c53, 0x52675e, 0x697a76, 0x455754, 0x5f6d61, 0x596b73];
const labelColor = {cargo:"#e69858", backoffice:"#80b893", uninorte:"#de7e78", profile:"#b1a1d1"};

function random(seed) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}

function surfaceTexture(renderer, brushed) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext("2d");
  const pixels = ctx.createImageData(256, 256);
  const noise = random(brushed ? 107 : 437);
  for (let y = 0; y < 256; y++) {
    const band = noise() * 22;
    for (let x = 0; x < 256; x++) {
      const offset = (y * 256 + x) * 4;
      const value = 159 + (brushed ? band + noise() * 14 : noise() * 72);
      pixels.data.set([value, value, value, 255], offset);
    }
  }
  ctx.putImageData(pixels, 0, 0);
  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(brushed ? 2 : 3, brushed ? 1 : 3);
  map.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  return map;
}

function lightbox(renderer) {
  const enclosure = new THREE.Scene();
  enclosure.background = new THREE.Color(0x838d88);
  const panels = [
    [0xfff4df, 3.3, 0, 4, 3, 8, 3],
    [0xd5f1ed, 2, -5, 3, 1, 2, 7],
    [0xb4d6d1, 1.4, 5, 1, -2, 3, 6],
  ];
  for (const [color, strength, x, y, z, width, height] of panels) {
    const material = new THREE.MeshBasicMaterial({
      color:new THREE.Color(color).multiplyScalar(strength), side:THREE.DoubleSide
    });
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
    panel.position.set(x, y, z);
    panel.lookAt(0, 0, 0);
    enclosure.add(panel);
  }
  const generator = new THREE.PMREMGenerator(renderer);
  const target = generator.fromScene(enclosure, .08);
  generator.dispose();
  enclosure.traverse(node => {node.geometry?.dispose(); node.material?.dispose();});
  return target;
}

function faceTexture(link, logo) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext("2d");
  const base = labelColor[link.id];
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 512, 512);
  const rng = random(203);
  for (let index = 0; index < 32000; index++) {
    ctx.fillStyle = rng() > .5 ? "#fff2d20b" : "#141d220c";
    ctx.fillRect(rng()*512, rng()*512, 1+rng()*2, 1+rng()*2);
  }
  ctx.strokeStyle = "#fff5dd45";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(23, 23, 466, 466, 40);
  ctx.stroke();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#192421";
  if (logo?.naturalWidth) {
    const ratio = Math.min(366 / logo.naturalWidth, 150 / logo.naturalHeight);
    const width = logo.naturalWidth * ratio;
    const height = logo.naturalHeight * ratio;
    const y = link.id === "cargo" ? 256 : 208;
    ctx.fillStyle = "#fffaf0";
    ctx.beginPath();
    ctx.roundRect(238-width/2, y-height/2-17, width+36, height+34, 18);
    ctx.fill();
    ctx.drawImage(logo, 256-width/2, y-height/2, width, height);
    if (link.id !== "cargo") {
      ctx.fillStyle = "#192421";
      ctx.font = "700 36px Geist, sans-serif";
      ctx.fillText(link.dataset.title, 256, 350, 409);
    }
  } else {
    const lines = link.querySelector("strong")?.innerHTML.split(/<br\s*\/?\s*>/i) ?? [link.dataset.title];
    ctx.font = "800 66px Bricolage, sans-serif";
    lines.forEach((line, index) => ctx.fillText(line, 256, 256+(index-(lines.length-1)/2)*69, 410));
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

export async function createCabinet(chamber, links, { lost } = {}) {
  const canvas = document.createElement("canvas");
  canvas.className = "cabinet-canvas";
  canvas.setAttribute("aria-hidden", "true");
  const renderer = new THREE.WebGLRenderer({canvas, antialias:true, alpha:false, powerPreference:"low-power"});
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.01;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  const roomColor = new THREE.Color(0x22332e);
  scene.background = roomColor;
  scene.fog = new THREE.Fog(roomColor, 14, 37);
  const reflection = lightbox(renderer);
  scene.environment = reflection.texture;
  scene.environmentIntensity = .48;
  scene.add(new THREE.HemisphereLight(0xd6f3ea, 0x30343a, .82));

  const key = new THREE.SpotLight(0xfff0db, 220, 32, 1.00, .77, 1.30);
  key.position.set(-2.5, 8.1, 3.8);
  key.target.position.set(.2, 1, -.65);
  key.castShadow = true;
  key.shadow.mapSize.set(1536,1536);
  key.shadow.camera.near = .5;
  key.shadow.camera.far = 18;
  key.shadow.bias = -.0003;
  key.shadow.normalBias = .023;
  scene.add(key, key.target);
  const rim = new THREE.DirectionalLight(0xb6e4de, .83);
  rim.position.set(5, 3, -5);
  scene.add(rim);
  const fill = new THREE.PointLight(0xcee2d5, 16, 13, 1.7);
  fill.position.set(0, 3, 3.8);
  scene.add(fill);

  const camera = new THREE.PerspectiveCamera(37, 1, .1, 50);
  const plasticBump = surfaceTexture(renderer, false);
  const steelGrain = surfaceTexture(renderer, true);
  const imported = await Promise.all(links.map(async link => {
    const img = link.querySelector(".cube-logo");
    try { await img?.decode(); } catch { /* The readable project name remains on the cube. */ }
    return img;
  }));
  await Promise.allSettled([
    document.fonts.load("800 66px Bricolage"),
    document.fonts.load("700 36px Geist")
  ]);
  const decals = links.map((link,index) => faceTexture(link, imported[index]));
  const wallMaterial = new THREE.MeshStandardMaterial({color:0x354943, roughness:.63, metalness:.25,
    roughnessMap:steelGrain, bumpMap:steelGrain, bumpScale:.022, envMapIntensity:.56});
  const groundMaterial = new THREE.MeshStandardMaterial({color:0x263f38, roughness:.86, metalness:.18,
    bumpMap:plasticBump, bumpScale:.035});
  const metal = new THREE.MeshStandardMaterial({color:0xc5ccc1, metalness:.94, roughness:.24,
    bumpMap:steelGrain, bumpScale:.018, envMapIntensity:1.37});
  const blackMetal = new THREE.MeshStandardMaterial({color:0x34433d, metalness:.78, roughness:.38});
  const rubber = new THREE.MeshStandardMaterial({color:0x171f1c, roughness:.84});
  const rig = new THREE.Group();
  scene.add(rig);
  function mesh(geometry, material, parent, x = 0, y = 0, z = 0) {
    const part = new THREE.Mesh(geometry,material);
    part.position.set(x,y,z);
    part.castShadow = part.receiveShadow = true;
    parent.add(part);
    return part;
  }
  mesh(new THREE.CylinderGeometry(.22,.235,.45,24),metal,rig,0,.10);
  mesh(new THREE.CylinderGeometry(.238,.238,.055,24),blackMetal,rig,0,-.055);
  mesh(new THREE.CylinderGeometry(.255,.244,.073,24),metal,rig,0,-.128);
  mesh(new THREE.CylinderGeometry(.103,.117,.16,18),blackMetal,rig,0,.38);
  const jaws = [];
  const prongPoints = [
    new THREE.Vector3(.12,0,0), new THREE.Vector3(.39,-.23,0),
    new THREE.Vector3(.53,-.55,0), new THREE.Vector3(.40,-.78,0)
  ];
  const prongCurve = new THREE.CatmullRomCurve3(prongPoints);
  const jawGeometry = new THREE.TubeGeometry(prongCurve, 15, .043, 7, false);
  for (let index = 0; index < 3; index++) {
    const pivot = new THREE.Group();
    pivot.rotation.y = index * Math.PI * 2 / 3 + .24;
    pivot.position.y = -.16;
    const knuckle = new THREE.Group();
    pivot.add(knuckle);
    mesh(jawGeometry,metal,knuckle);
    mesh(new THREE.SphereGeometry(.062,10,8),rubber,knuckle,.40,-.78);
    mesh(new THREE.SphereGeometry(.073,12,8),metal,knuckle,.125,0);
    rig.add(pivot);
    jaws.push(knuckle);
  }
  const cable = mesh(new THREE.CylinderGeometry(.022,.022,1,10),metal,scene);
  cable.receiveShadow = false;
  const beamUp = new THREE.Vector3(0,1,0);
  const start = new THREE.Vector3(), end = new THREE.Vector3(), cableDirection = new THREE.Vector3();
  const guideForce = new CANNON.Vec3();
  const guideOrigin = new CANNON.Vec3();
  const temp = new THREE.Vector3();
  const ray = new THREE.Raycaster();
  const plane = new THREE.Plane(beamUp, -1.25);
  const aimWorld = new THREE.Vector3();
  const gripRing = new THREE.Mesh(new THREE.RingGeometry(.22,.242,48), new THREE.MeshBasicMaterial({
    color:0xbce6be, side:THREE.DoubleSide, transparent:true, opacity:.67, depthWrite:false
  }));
  gripRing.rotation.x = -Math.PI / 2;
  scene.add(gripRing);
  const dummy = new THREE.Object3D();
  const bounds = new THREE.Box3();
  const responsive = { compact: null, width: 0, height: 0 };
  let roomGroup, world, cableJoint, trolley, clawBody, ballMesh, halfWidth, farZ, nearZ;
  let ballBodies = [], cubes = [];
  let selected = null;
  let pose = {x:.5,y:.54};
  let task, joint, handle = 0, last = 0, activeUntil = 0, dead = false;
  let opening = .32;

  function body(shape, mass, group, mask, position) {
    const entity = new CANNON.Body({
      mass, shape, position:new CANNON.Vec3(...position),
      collisionFilterGroup:group, collisionFilterMask:mask,
      linearDamping:group === CUBE ? .46 : .16, angularDamping:group === CUBE ? .7 : .30,
      allowSleep:true, sleepSpeedLimit:.17, sleepTimeLimit:.65
    });
    world.addBody(entity);
    return entity;
  }

  function box(sizes, position, material, filters = FRAME) {
    const shape = new CANNON.Box(new CANNON.Vec3(...sizes.map(size=>size/2)));
    body(shape,0,filters,filters === SUPPORT ? CUBE : CUBE|BALL|CLAW,position);
    if (material) {
      const part = mesh(new THREE.BoxGeometry(...sizes),material,roomGroup,...position);
      part.castShadow = false;
    }
  }

  function worldX(unit, depth) {
    const effectiveDistance = camera.position.z - depth + 1.05;
    return (unit-.5) * 2 * effectiveDistance * Math.tan(THREE.MathUtils.degToRad(camera.fov/2)) * camera.aspect;
  }

  function layout() {
    if (roomGroup) {
      scene.remove(roomGroup);
      const geometries = new Set();
      roomGroup.traverse(node=>{if (node.geometry) geometries.add(node.geometry);});
      geometries.forEach(geometry=>geometry.dispose());
      cubes.forEach(cube=>cube.materials.forEach(material=>material.dispose()));
      ballMesh.material.dispose();
      ballMesh.dispose();
    }
    roomGroup = new THREE.Group();
    scene.add(roomGroup);
    world = new CANNON.World({gravity:new CANNON.Vec3(0,-9.82,0), allowSleep:true});
    world.broadphase = new CANNON.SAPBroadphase(world);
    world.defaultContactMaterial.friction = .52;
    world.defaultContactMaterial.restitution = .19;
    world.solver.iterations = 12;
    const compact = responsive.compact;
    halfWidth = Math.max(compact ? 2.4 : 4.3, worldX(.99,-3.5)+.4);
    farZ = -4.3;
    nearZ = 3.9;
    box([halfWidth*2,.55,8.7],[0,-.31,-.17],groundMaterial);
    box([halfWidth*2,11,.32],[0,5.4,farZ],wallMaterial);
    box([.30,11,8.7],[-halfWidth,5.4,-.17],wallMaterial);
    box([.30,11,8.7],[halfWidth,5.4,-.17],wallMaterial);
    box([halfWidth*2,3,.25],[0,1,nearZ],null);
    box([halfWidth*2,.3,8.1],[0,.62,-.10],null,SUPPORT);
    for (const side of [-1,1]) {
      mesh(new THREE.BoxGeometry(.085,9,.13),blackMetal,roomGroup,side*(halfWidth-.17),4.5,farZ+.22).castShadow=false;
    }

    const rng = random(751);
    const radius = compact ? .31 : .38;
    const columns = compact ? 10 : 17;
    const rows = compact ? 7 : 6;
    const ballMaterial = new THREE.MeshPhysicalMaterial({color:0xabbbb0,roughness:.5,metalness:.035,
      clearcoat:.28,clearcoatRoughness:.46,bumpMap:plasticBump,bumpScale:.009,envMapIntensity:.5});
    ballMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1,16,11),ballMaterial,columns*rows);
    ballMesh.castShadow = ballMesh.receiveShadow = true;
    ballMesh.frustumCulled = false;
    roomGroup.add(ballMesh);
    ballBodies = [];
    for (let row=0;row<rows;row++) {
      for (let col=0;col<columns;col++) {
        const r = radius*(.72+rng()*.55);
        const span = Math.min(halfWidth*1.9,columns*.71);
        const x = ((col+.32+rng()*.39)/columns-.5)*span;
        const z = -3.65 + row*(7.1/rows)+rng()*.38;
        const y = r+.10+rng()*.48+(row % 3===0 ? .25 : 0);
        const ball = body(new CANNON.Sphere(r),.19,BALL,BALL|CUBE|CLAW|FRAME,[x,y,z]);
        ballMesh.setColorAt(ballBodies.length,new THREE.Color(palette[Math.floor(rng()*palette.length)]));
        ballBodies.push({ball,r});
      }
    }

    const positions = compact ? [[.24,-2.75],[.76,-2.75],[.24,1.82],[.76,1.82]]
      : [[.18,-.85],[.39,1.05],[.61,-.67],[.81,.98]];
    const size = compact ? clamp(worldX(.78,1.8),.62,1.25) : 1.72;
    const geometry = new RoundedBoxGeometry(size,size,size,3,size*.085);
    cubes = links.map((link,index) => {
      const [unit,z] = positions[index];
      const base = labelColor[link.id];
      const shine = {roughness:.39,metalness:.055,clearcoat:.61,clearcoatRoughness:.3,
        bumpMap:plasticBump,bumpScale:.015,envMapIntensity:.69};
      const colored = new THREE.MeshPhysicalMaterial({color:base,...shine});
      const front = new THREE.MeshPhysicalMaterial({color:0xffffff,map:decals[index],...shine,clearcoat:.28});
      const object = mesh(geometry,[colored,colored,colored,colored,front,colored],roomGroup);
      const half = size/2;
      const cubeBody = body(new CANNON.Box(new CANNON.Vec3(half,half,half)),
        3.3,CUBE,FRAME|SUPPORT|CUBE|BALL,[worldX(unit,z),.80+half+.15,z]);
      cubeBody.quaternion.setFromEuler(0,[.26,-.33,.36,-.31][index],0);
      return {link, object, cubeBody, size, front, materials:[colored,front]};
    });

    trolley = body(new CANNON.Sphere(.01),0,0,0,[0,8.8,0]);
    trolley.type = CANNON.Body.KINEMATIC;
    clawBody = body(new CANNON.Sphere(.28),.82,CLAW,BALL,[0,5,0]);
    clawBody.addShape(new CANNON.Sphere(.17),new CANNON.Vec3(0,-.62,0));
    clawBody.linearDamping = .58;
    clawBody.angularDamping = .92;
    clawBody.allowSleep = false;
    cableJoint = new CANNON.DistanceConstraint(trolley,clawBody,3.5,1e5);
    world.addConstraint(cableJoint);
    for (let index=0;index<100;index++) world.step(FIXED_STEP);
  }

  function resize() {
    const width = chamber.clientWidth;
    const height = chamber.clientHeight;
    if (!width || !height || (width===responsive.width && height===responsive.height)) return;
    const compact = width/height < 1;
    const rebuild = compact !== responsive.compact || !world;
    if (rebuild && task) cancel();
    responsive.compact = compact;
    responsive.width = width;
    responsive.height = height;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1,compact ? 1.4 : 1.55));
    renderer.setSize(width,height,false);
    camera.aspect = width/height;
    camera.position.set(0,compact ? 7.8 : 6.3,compact ? 12.7 : 13.5);
    camera.lookAt(0,compact ? 3.30 : 3.32,-.4);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    if (rebuild) layout();
    wake(2200);
  }

  function updateAim() {
    ray.setFromCamera({x:pose.x*2-1,y:1-pose.y*2},camera);
    ray.ray.intersectPlane(plane,aimWorld);
    aimWorld.x = clamp(aimWorld.x,-halfWidth+.35,halfWidth-.35);
    aimWorld.z = clamp(aimWorld.z,farZ+.3,nearZ-.35);
    const hovered = cubes.find(cube=>cube.link.id===selected);
    gripRing.position.set(aimWorld.x,.78,aimWorld.z);
    gripRing.visible = !task && !hovered && pose.y > .51;
  }

  function drive(dt) {
    updateAim();
    const picked = task?.cube;
    let goalX = picked ? picked.cubeBody.position.x : aimWorld.x;
    let goalZ = picked ? picked.cubeBody.position.z : aimWorld.z;
    let length = 3.08 + pose.y*.52;
    let jawAngle = .24;
    if (task) {
      task.elapsed += dt;
      const elapsed = task.elapsed;
      if (elapsed > .16 && task.closedAt === undefined) {
        const palm = picked ? picked.cubeBody.position.y + picked.size*.5 + .57 : 1.21;
        length = trolley.position.y - palm;
        const gap = Math.hypot(clawBody.position.x-goalX,clawBody.position.z-goalZ);
        const heightError = Math.abs(clawBody.position.y-palm);
        const inReach = gap < (picked ? picked.size*.55 : .52) && heightError < .48;
        if (elapsed >= .67 && (inReach || elapsed >= 1.55)) {
          task.closedAt = elapsed;
          task.phase("closed");
          if (picked && gap < picked.size*.85 && heightError < .90) {
            joint = [-1,1].map(side => {
              const grip = side * Math.min(.27,picked.size*.22);
              const hinge = new CANNON.PointToPointConstraint(clawBody,new CANNON.Vec3(grip,-.68,0),
                picked.cubeBody,new CANNON.Vec3(grip,picked.size*.48,0),1500);
              hinge.collideConnected = false;
              world.addConstraint(hinge);
              return hinge;
            });
            picked.cubeBody.wakeUp();
          }
        }
      }
      if (task.closedAt !== undefined) {
        const liftTime = elapsed-task.closedAt;
        jawAngle = -.27;
        goalX = task.pickX;
        goalZ = task.pickZ;
        length = liftTime < .13 ? cableJoint.distance : 3.36;
        if (liftTime >= .13 && !task.lifting) {
          task.lifting = true;
          task.phase("lift");
        }
        if (liftTime >= .73) {
          const complete = task.finish;
          const held = Boolean(joint);
          if (!held) cancel(false);
          else task = null;
          complete(held);
        }
      }
    } else if (joint) {
      goalX=trolley.position.x;
      goalZ=trolley.position.z;
      length=3.36;
      jawAngle=-.27;
    }
    const blend = 1-Math.exp(-dt*14);
    const nextX = clamp(goalX,-halfWidth+.3,halfWidth-.3);
    trolley.position.x += (nextX-trolley.position.x)*blend;
    trolley.position.z += (goalZ-trolley.position.z)*blend;
    guideForce.set(
      18*(trolley.position.x-clawBody.position.x)-5.8*clawBody.velocity.x, 0,
      18*(trolley.position.z-clawBody.position.z)-5.8*clawBody.velocity.z
    );
    clawBody.applyForce(guideForce,guideOrigin);
    cableJoint.distance += (length-cableJoint.distance)*(1-Math.exp(-dt*12));
    opening += (jawAngle-opening)*blend;
    jaws.forEach(jaw=>{jaw.rotation.z=opening;});
  }

  function projectLink(cube) {
    bounds.setFromObject(cube.object);
    let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
    for (const x of [bounds.min.x,bounds.max.x]) {
      for (const y of [bounds.min.y,bounds.max.y]) {
        for (const z of [bounds.min.z,bounds.max.z]) {
          temp.set(x,y,z).project(camera);
          left=Math.min(left,temp.x); right=Math.max(right,temp.x);
          top=Math.min(top,-temp.y); bottom=Math.max(bottom,-temp.y);
        }
      }
    }
    const width = responsive.width/2, height = responsive.height/2;
    cube.link.style.setProperty("--hit-left", Math.round((left+1)*width+5)+"px");
    cube.link.style.setProperty("--hit-top", Math.round((top+1)*height+5)+"px");
    cube.link.style.setProperty("--hit-width", Math.max(44,Math.round((right-left)*width-10))+"px");
    cube.link.style.setProperty("--hit-height", Math.max(44,Math.round((bottom-top)*height-10))+"px");
  }

  function frame(time) {
    handle = 0;
    if (dead || document.hidden) return;
    const dt = Math.min(.075,Math.max(.001,last ? (time-last)/1000 : FIXED_STEP));
    last = time;
    drive(dt);
    world.step(FIXED_STEP,dt,5);
    for (let index=0;index<ballBodies.length;index++) {
      const {ball,r}=ballBodies[index];
      dummy.position.copy(ball.position);
      dummy.quaternion.copy(ball.quaternion);
      dummy.scale.setScalar(r);
      dummy.updateMatrix();
      ballMesh.setMatrixAt(index,dummy.matrix);
    }
    ballMesh.instanceMatrix.needsUpdate = true;
    cubes.forEach(cube=>{
      cube.object.position.copy(cube.cubeBody.position);
      cube.object.quaternion.copy(cube.cubeBody.quaternion);
      cube.front.emissive.set(cube.link.id===selected ? 0x548260 : 0x000000);
      cube.front.emissiveIntensity = .19;
      if (!task && !joint) projectLink(cube);
    });
    rig.position.copy(clawBody.position);
    rig.quaternion.copy(clawBody.quaternion);
    start.copy(trolley.position);
    end.set(0,.42,0).applyQuaternion(rig.quaternion).add(rig.position);
    cableDirection.subVectors(start,end);
    cable.position.addVectors(start,end).multiplyScalar(.5);
    cable.scale.y=cableDirection.length();
    cable.quaternion.setFromUnitVectors(beamUp,cableDirection.normalize());
    renderer.render(scene,camera);
    if (task || time < activeUntil) handle = requestAnimationFrame(frame);
    else last = 0;
  }

  function wake(duration=950) {
    if (dead || document.hidden) return;
    activeUntil=Math.max(activeUntil,performance.now()+duration);
    if (!handle) handle=requestAnimationFrame(frame);
  }

  function cancel(resolve=true) {
    if (joint) {
      joint.forEach(hinge=>world.removeConstraint(hinge));
      joint = null;
    }
    const previous = task;
    task = null;
    if (resolve) previous?.finish(false);
    wake();
  }

  chamber.prepend(canvas);
  resize();
  await renderer.compileAsync(scene,camera);
  const sizeObserver = new ResizeObserver(resize);
  sizeObserver.observe(chamber);
  canvas.addEventListener("webglcontextlost",event=>{
    event.preventDefault();
    dead=true;
    cancel();
    sizeObserver.disconnect();
    canvas.remove();
    lost?.();
  });
  document.addEventListener("visibilitychange",()=>{
    if (document.hidden) last = 0;
    else wake(500);
  });
  return {
    aim(point, id) {pose=point;selected=id;wake();},
    pick(id, phase) {
      cancel();
      const cube=cubes.find(item=>item.link.id===id);
      phase("lower");
      return new Promise(finish=>{
        task={cube,phase,finish,elapsed:0,
          pickX:cube?.cubeBody.position.x??aimWorld.x,pickZ:cube?.cubeBody.position.z??aimWorld.z};
        wake(1500);
      });
    },
    cancel,
  };
}
