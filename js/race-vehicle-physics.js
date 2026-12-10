/* OpenCraft v3 — offline, fixed-step arcade vehicle dynamics.
   Mass/inertia impulses + yaw OBB contacts, circular wheel support, suspension and airborne motion.
   Deliberately not a full 6-DOF rigid-body/soft tire engine; no external dependencies. */
window.VehiclePhysics={create:function(THREE,api){
'use strict';
const bodies=new Map(),events=[],STEP=1/120,GRAVITY=23;let accumulator=0,driver=null,clock=0,dirty=false,lastSave=0;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const scratchBox=new THREE.Box3(),terrain=api.terrain,bodyList=[],EMPTY_INPUT=Object.freeze({});let fleetVersion=-1,stepsRun=0,blockChecks=0,blockCacheHits=0,columnsQueried=0,topReads=0,meshWrites=0;
function config(item){const monster=item.model&&!item.model.entry.legacyCar,PR=item.model&&item.model.entry.profile;if(PR)return {monster:true,mass:PR.mass,inertia:PR.mass*((item.hw*2)**2+(item.hl*2)**2)/12,radius:PR.radius,track:PR.track,axle:PR.axle,step:PR.step,maxSpeed:175/3.6,grip:PR.grip,accel:PR.accel,raceAccel:PR.raceAccel};return {monster,mass:monster?3600:1050,inertia:(monster?3600:1050)*((item.hw*2)**2+(item.hl*2)**2)/12,radius:monster?1.18:.42,track:monster?1.55:1.03,axle:monster?1.55:1.46,step:monster?1.05:.56,maxSpeed:175/3.6,grip:monster?5.8:8.0};}
function sync(){const version=api.fleetVersion?api.fleetVersion():-1;if(version!==fleetVersion){const items=api.bodies(),seen=new Set();for(let i=0;i<items.length;i++){const item=items[i],key=item.mesh.uuid;seen.add(key);let b=bodies.get(key);const p=item.mesh.position;if(!b){b={...item,...config(item),key,x:p.x,y:p.y,z:p.z,h:item.mesh.rotation.y,vx:0,vy:0,vz:0,wy:0,pitch:item.mesh.rotation.x||0,roll:item.mesh.rotation.z||0,pv:0,rv:0,grounded:true,contacts:4,spin:0,sleep:0,hitTime:-9,last:[p.x,p.y,p.z,item.mesh.rotation.y],wheelTargets:[],suspension:0,_dirty:true};bodies.set(key,b);}else{b.model=item.model;b.mesh=item.mesh;}}for(const [key]of bodies)if(!seen.has(key))bodies.delete(key);bodyList.length=0;for(const b of bodies.values())bodyList.push(b);fleetVersion=version;}
 for(let i=0;i<bodyList.length;i++){const b=bodyList[i],p=b.mesh.position,h=b.mesh.rotation.y;if(Math.abs(p.x-b.last[0])+Math.abs(p.y-b.last[1])+Math.abs(p.z-b.last[2])>.02||Math.abs(wrap(h-b.last[3]))>.01){b.x=p.x;b.y=p.y;b.z=p.z;b.h=h;b.vx=b.vy=b.vz=b.wy=b.pv=b.rv=0;b.pitch=b.mesh.rotation.x||0;b.roll=b.mesh.rotation.z||0;b.sleep=0;b._dirty=true;}}
}

function top(x,z,y){topReads++;return terrain.top(x,z,y);}

function wheelSupport(x,z,b){const R=b.radius,maxY=b.y+b.step+.10;let height=-50;
 for(let cz=Math.floor(z-R);cz<=Math.floor(z+R);cz++)for(let cx=Math.floor(x-R);cx<=Math.floor(x+R);cx++){
  const dx=Math.max(cx-x,0,x-(cx+1)),dz=Math.max(cz-z,0,z-(cz+1)),d2=dx*dx+dz*dz;if(d2>R*R)continue;
  const h=top(cx+.5,cz+.5,maxY);if(h>maxY+.04||h<0||h>70)continue;const target=h+Math.sqrt(Math.max(0,R*R-d2))-R;height=Math.max(height,target);
 }return height;
}
function terrainPose(b,x=b.x,z=b.z,h=b.h){const c=Math.cos(h),s=Math.sin(h),pose=b._pose||(b._pose={y:0,pitch:0,roll:0,heights:[0,0,0,0],contacts:0}),a=pose.heights;let min=999,n=0,k=0;for(let end=0;end<2;end++){const longitudinal=end?b.axle:-b.axle;for(let side=0;side<2;side++){const lateral=side?b.track:-b.track,value=wheelSupport(x+lateral*c+longitudinal*s,z-lateral*s+longitudinal*c,b);a[k++]=value;if(value>-40){n++;if(value<min)min=value;}}}if(!n){pose.y=-40;pose.pitch=pose.roll=pose.contacts=0;return pose;}const a0=a[0]>-40?a[0]:min-2,a1=a[1]>-40?a[1]:min-2,a2=a[2]>-40?a[2]:min-2,a3=a[3]>-40?a[3]:min-2,front=(a0+a1)*.5,back=(a2+a3)*.5,left=(a0+a2)*.5,right=(a1+a3)*.5;pose.pitch=clamp(Math.atan2(front-back,b.axle*2),-.52,.52);pose.roll=clamp(Math.atan2(right-left,b.track*2),-.4,.4);pose.y=(front+back)*.5+b.radius*(1-Math.cos(pose.pitch)*Math.cos(pose.roll));pose.contacts=n;return pose;}

function overlapAxis(a,b,pad=0){const ac=Math.cos(a.h),as=Math.sin(a.h),bc=Math.cos(b.h),bs=Math.sin(b.h),dx=b.x-a.x,dz=b.z-a.z;let depth=Infinity,nx=0,nz=0;
 for(let axis=0;axis<4;axis++){const ux=axis===0?ac:axis===1?as:axis===2?bc:bs,uz=axis===0?-as:axis===1?ac:axis===2?-bs:bc;const ra=a.hw*Math.abs(ux*ac-uz*as)+a.hl*Math.abs(ux*as+uz*ac),rb=b.hw*Math.abs(ux*bc-uz*bs)+b.hl*Math.abs(ux*bs+uz*bc),project=dx*ux+dz*uz,d=ra+rb+pad-Math.abs(project);if(d<=0)return null;if(d<depth){depth=d;const sign=project>=0?1:-1;nx=ux*sign;nz=uz*sign;}}
 return {depth,nx,nz};}
function rememberBlock(b,x,z,h,y,value){b._blockX=x;b._blockZ=z;b._blockH=h;b._blockY=y;b._blockTerrain=terrain.version;b._blockFurniture=api.fleetVersion?api.fleetVersion():0;b._blockResult=value;return value;}
function blocked(b,x,z,h=b.h,y=b.y){blockChecks++;const fv=api.fleetVersion?api.fleetVersion():0;if(b._blockX===x&&b._blockZ===z&&b._blockH===h&&b._blockY===y&&b._blockTerrain===terrain.version&&b._blockFurniture===fv){blockCacheHits++;return b._blockResult;}
 if(x-b.hw<1||z-b.hl<1||x+b.hw>api.width-1||z+b.hl>api.depth-1)return rememberBlock(b,x,z,h,y,true);
 const c=Math.cos(h),s=Math.sin(h),ac=Math.abs(c),as=Math.abs(s),ex=Math.abs(b.hw*c)+Math.abs(b.hl*s),ez=Math.abs(b.hw*s)+Math.abs(b.hl*c);
 scratchBox.min.set(x-ex,y+.12,z-ez);scratchBox.max.set(x+ex,y+b.height,z+ez);if(!api.furnitureFree(scratchBox,b.model?b.model.id:null))return rememberBlock(b,x,z,h,y,true);
 const hw=b.hw-.04,hl=b.hl-.04,support=.5*(ac+as),maxStep=y+b.step+.025,maxY=y+b.height+.1,baseMin=y+.08;
 for(let zz=Math.floor(z-ez);zz<=Math.floor(z+ez);zz++)for(let xx=Math.floor(x-ex);xx<=Math.floor(x+ex);xx++){const dx=xx+.5-x,dz=zz+.5-z;if(Math.abs(dx*c-dz*s)>=hw+support||Math.abs(dx*s+dz*c)>=hl+support||Math.abs(dx)>=Math.abs(hw*c)+Math.abs(hl*s)+.5||Math.abs(dz)>=Math.abs(hw*s)+Math.abs(hl*c)+.5)continue;columnsQueried++;if(terrain.blockedColumn(xx,zz,maxStep,maxY,baseMin))return rememberBlock(b,x,z,h,y,true);}
 return rememberBlock(b,x,z,h,y,false);}

function limitVelocity(b){const speed=Math.hypot(b.vx,b.vz);if(speed>175/3.6){b.vx*=(175/3.6)/speed;b.vz*=(175/3.6)/speed}b.vy=clamp(b.vy,-38,11);b.wy=clamp(b.wy,-2.8,2.8);}
function integrate(b,dt,input){const oldX=b.x,oldZ=b.z,driven=b.key===driver;const demand=driven&&(Math.abs(input.forward||0)+Math.abs(input.steer||0)>.001||input.brake),active=demand||Math.hypot(b.vx,b.vz,b.vy,b.wy)>.035||!b.grounded||b.sleep<1.2;if(!active)return;b._dirty=true;
 let fx=-Math.sin(b.h),fz=-Math.cos(b.h),rightX=Math.cos(b.h),rightZ=-Math.sin(b.h),forward=b.vx*fx+b.vz*fz,lateral=b.vx*rightX+b.vz*rightZ;
 const steer=driven?clamp(input.steer||0,-1,1):0,gas=driven?clamp(input.forward||0,-1,1):0,brake=driven&&input.brake,traction=b.grounded?1:.045;
 if(driven){let accel=gas*(b.raceAccel||(b.monster?16:18));if(gas*forward<-.1)accel=gas*25;forward+=accel*dt*traction;if(brake){const d=55*dt*traction;forward-=Math.sign(forward)*Math.min(Math.abs(forward),d)}
  const desired=-steer*forward/(b.axle*2)*Math.tan(.42),yawGrip=b.grounded?7:.3;b.wy+=(clamp(desired,-1.25,1.25)-b.wy)*Math.min(1,yawGrip*dt);
 }
 if(b.grounded)forward-=Math.sin(b.pitch)*GRAVITY*.32*dt;
 const drag=(b.grounded?(driven?.35:.85):.06)+.001*forward*forward;forward-=Math.sign(forward)*Math.min(Math.abs(forward),drag*dt);if(driven)forward=clamp(forward,-6,b.maxSpeed);lateral*=Math.exp(-(b.grounded?b.grip:.06)*dt);b.vx=forward*fx+lateral*rightX;b.vz=forward*fz+lateral*rightZ;
 if(!driven)b.wy*=Math.exp(-(b.grounded?2.4:.25)*dt);
 const nh=wrap(b.h+b.wy*dt);if(!blocked(b,b.x,b.z,nh))b.h=nh;else b.wy*=.12;
 const nx=b.x+b.vx*dt;if(!blocked(b,nx,b.z))b.x=nx;else{b.vx*=-.10;b.pv+=Math.abs(b.vx)*.04;b.sleep=0;}
 const nz=b.z+b.vz*dt;if(!blocked(b,b.x,nz))b.z=nz;else{b.vz*=-.10;b.pv+=Math.abs(b.vz)*.04;b.sleep=0;}
 const pose=terrainPose(b);b.wheelTargets=pose.heights;const gap=b.y-pose.y,wasGrounded=b.grounded,impact=b.vy;
 b.grounded=pose.contacts>0&&gap<.34&&b.vy<3.5;
 if(b.grounded){const acceleration=(pose.y-b.y)*108-b.vy*15;b.vy+=acceleration*dt;b.y+=b.vy*dt;if(b.y<pose.y-.055){b.y=pose.y-.055;b.vy=(!wasGrounded&&impact< -3)?Math.min(2.1,-impact*.17):Math.max(0,b.vy);}b.suspension=clamp(pose.y-b.y,-.3,.3);}
 else {b.vy-=GRAVITY*dt;b.y+=b.vy*dt;if(b.y<pose.y-.025&&pose.contacts){b.y=pose.y-.025;b.vy=Math.abs(impact)>3?Math.min(2.3,Math.abs(impact)*.17):0;b.grounded=true;}}
 const targetPitch=b.grounded?pose.pitch:clamp(b.pitch+b.pv*dt,-.65,.65),targetRoll=b.grounded?pose.roll-steer*Math.min(.07,Math.abs(forward)*.004):clamp(b.roll+b.rv*dt,-.5,.5);
 b.pv+=((targetPitch-b.pitch)*(b.grounded?75:0)-b.pv*(b.grounded?12:1.3))*dt;b.rv+=((targetRoll-b.roll)*(b.grounded?70:0)-b.rv*(b.grounded?12:1.3))*dt;b.pitch=clamp(b.pitch+b.pv*dt,-.7,.7);b.roll=clamp(b.roll+b.rv*dt,-.55,.55);
 b.spin+=((b.x-oldX)*fx+(b.z-oldZ)*fz)/b.radius;b.steer=steer;b.contacts=pose.contacts;
 if(b.y<api.sea-6||!Number.isFinite(b.x+b.y+b.z)){resetBody(b);}
 if(Math.hypot(b.vx,b.vz,b.vy,b.wy)<.08&&b.grounded)b.sleep+=dt;else b.sleep=0;limitVelocity(b);
}
function kinetic(b){return .5*b.mass*(b.vx*b.vx+b.vz*b.vz)+.5*b.inertia*b.wy*b.wy;}
function collide(a,b){if(a.sleep>=1.2&&b.sleep>=1.2)return;if(a.y+a.height<b.y+.04||b.y+b.height<a.y+.04)return;const contact=overlapAxis(a,b,.015);if(!contact)return;const {nx,nz,depth}=contact;a._dirty=b._dirty=true;const invA=1/a.mass,invB=1/b.mass,sum=invA+invB;
 const move=Math.max(0,depth-.002)*.76,ax=a.x-nx*move*invA/sum,az=a.z-nz*move*invA/sum,bx=b.x+nx*move*invB/sum,bz=b.z+nz*move*invB/sum;
 if(!blocked(a,ax,az)){a.x=ax;a.z=az}if(!blocked(b,bx,bz)){b.x=bx;b.z=bz}
 const px=(a.x+b.x)*.5,pz=(a.z+b.z)*.5,rax=px-a.x,raz=pz-a.z,rbx=px-b.x,rbz=pz-b.z;
 const vaX=a.vx+a.wy*raz,vaZ=a.vz-a.wy*rax,vbX=b.vx+b.wy*rbz,vbZ=b.vz-b.wy*rbx,relative=(vbX-vaX)*nx+(vbZ-vaZ)*nz;if(relative>=-.03)return;
 const before=kinetic(a)+kinetic(b),crossA=raz*nx-rax*nz,crossB=rbz*nx-rbx*nz,denom=sum+crossA*crossA/a.inertia+crossB*crossB/b.inertia,restitution=-relative>5?.18:.035,impulse=-(1+restitution)*relative/denom;
 a.vx-=nx*impulse*invA;a.vz-=nz*impulse*invA;b.vx+=nx*impulse*invB;b.vz+=nz*impulse*invB;a.wy-=crossA*impulse/a.inertia;b.wy+=crossB*impulse/b.inertia;
 // Tangential friction limits sideways skating after a glancing impact.
 const tx=-nz,tz=nx,tangent=(b.vx-a.vx)*tx+(b.vz-a.vz)*tz,jt=clamp(-tangent/sum,-impulse*.26,impulse*.26);a.vx-=tx*jt*invA;a.vz-=tz*jt*invA;b.vx+=tx*jt*invB;b.vz+=tz*jt*invB;
 const closing=-relative,light=a.mass<=b.mass?a:b,heavy=light===a?b:a;let launch=0;
 if(closing>6&&heavy.mass/light.mass>1.6&&clock-light.hitTime>.4){const lost=Math.max(0,before-kinetic(a)-kinetic(b)),available=lost*.36;launch=Math.min(9.5,Math.sqrt(Math.max(0,light.vy*light.vy+2*available/light.mass)));if(launch>1){light.vy=Math.max(light.vy,launch);light.grounded=false;light.pv+=clamp((light===a?1:-1)*closing*.075,-1.2,1.2);light.rv+=clamp((px-light.x)*.18,-.5,.5);light.hitTime=clock;}}
 a.sleep=b.sleep=0;limitVelocity(a);limitVelocity(b);if(closing>1.2){events.push({time:clock,speed:closing,massA:a.mass,massB:b.mass,launch,impulse});if(events.length>80)events.shift();dirty=true;}
}
function write(b){meshWrites++;b._dirty=false;b.mesh.rotation.order='YXZ';b.mesh.position.set(b.x,b.y,b.z);b.mesh.rotation.set(b.pitch,b.h,b.roll);b.last[0]=b.x;b.last[1]=b.y;b.last[2]=b.z;b.last[3]=b.h;if(b.model){for(const w of b.model.wheels)w.rotation.x=b.spin;for(const pivot of b.model.steers)pivot.rotation.y=-(b.steer||0)*.42;
  if(b.monster&&b.wheelTargets.length===4){for(const w of b.model.wheels){const right=w.name.includes('_L_'),front=w.name.endsWith('_Front'),index=(front?0:2)+(right?1:0),lx=right?b.track:-b.track,lz=front?-b.axle:b.axle,current=b.y+b.radius*Math.cos(b.pitch)*Math.cos(b.roll)-lz*Math.sin(b.pitch)+lx*Math.sin(b.roll),wanted=b.wheelTargets[index]+b.radius;w.parent.position.y=b.radius+clamp(wanted-current,-.22,.22);}}}
}
function tick(dt,input){stepsRun++;clock+=dt;const list=bodyList;for(const b of list)integrate(b,dt,input);
 for(let pass=0;pass<4;pass++)for(let i=0;i<list.length;i++)for(let j=i+1;j<list.length;j++){const a=list[i],b=list[j];if(Math.abs(a.x-b.x)>a.hw+a.hl+b.hw+b.hl||Math.abs(a.z-b.z)>a.hw+a.hl+b.hw+b.hl)continue;collide(a,b);}

}
function update(dt,input){sync();accumulator+=Math.min(dt,.06);let n=0;while(accumulator>=STEP&&n++<8){tick(STEP,input||EMPTY_INPUT);accumulator-=STEP;}if(n>8)accumulator=0;
 for(let i=0;i<bodyList.length;i++)if(bodyList[i]._dirty)write(bodyList[i]);
 if(dirty&&clock-lastSave>1.2){api.save();lastSave=clock;dirty=false;}
}
function resetBody(b){const spots=[];for(const center of [[b.x,b.z,0],[api.width/2+19.5,api.depth/2+.5,100]])for(let r=0;r<=18;r+=2)for(let k=0;k<(r?12:1);k++){const a=k/12*Math.PI*2,x=clamp(center[0]+Math.cos(a)*r,4,api.width-4),z=clamp(center[1]+Math.sin(a)*r,4,api.depth-4),y=api.top(x,z,api.height-1);if(y<api.sea+1.1)continue;if(blocked(b,x,z,b.h,y))continue;const test={...b,x,y,z};if([...bodies.values()].some(o=>o!==b&&y+test.height>o.y&&y<o.y+o.height&&overlapAxis(test,o,.05)))continue;spots.push({x,y,z,r:r+center[2]});}if(spots.length){spots.sort((a,b)=>a.r-b.r);Object.assign(b,spots[0]);}b.vx=b.vy=b.vz=b.wy=b.pv=b.rv=b.pitch=b.roll=0;b.grounded=true;b.sleep=0;write(b);dirty=true;}
function state(mesh,out){const b=bodies.get(mesh?.uuid);if(!b)return null;const o=out||{};o.x=b.x;o.y=b.y;o.z=b.z;o.h=b.h;o.v=b.vx*-Math.sin(b.h)+b.vz*-Math.cos(b.h);o.p=b.pitch;o.roll=b.roll;o.vx=b.vx;o.vy=b.vy;o.vz=b.vz;o.grounded=b.grounded;o.mass=b.mass;return o;}
return {update,sync,wakeAll(){for(let i=0;i<bodyList.length;i++){bodyList[i].sleep=0;bodyList[i]._blockTerrain=-1;}},invalidateTerrain(x,z){if(x===undefined)terrain.rebuild();for(let i=0;i<bodyList.length;i++){const b=bodyList[i];if(x===undefined||Math.abs(b.x-x)<b.hw+b.hl+3&&Math.abs(b.z-z)<b.hw+b.hl+3){b.sleep=0;b._blockTerrain=-1;}}},get stats(){let sleeping=0;for(let i=0;i<bodyList.length;i++)if(bodyList[i].sleep>=1.2)sleeping++;return {steps:stepsRun,blockChecks,blockCacheHits,columnsQueried,topReads,meshWrites,sleeping,bodies:bodyList.length}},get bodies(){return bodies},get events(){return events},state,terrainPose,blocked,overlapAxis,setDriver(mesh){driver=mesh?mesh.uuid:null;sync();},get driver(){return driver},reset(mesh){sync();const b=bodies.get(mesh?.uuid);if(b)resetBody(b)},canPlace(mesh,x,y,z,h){sync();const b=bodies.get(mesh?.uuid);if(!b)return false;if(blocked(b,x,z,h,y))return false;return ![...bodies.values()].some(o=>o!==b&&y+b.height>o.y+.04&&y<o.y+o.height-.04&&overlapAxis({...b,x,y,z,h},o,.005));},teleport(mesh,position,h=0){sync();const b=bodies.get(mesh?.uuid);if(!b)return;b.x=position[0];b.y=position[1];b.z=position[2];b.h=h;b.vx=b.vy=b.vz=b.wy=b.pv=b.rv=b.pitch=b.roll=0;b.sleep=0;b.grounded=false;write(b)},impulse(mesh,velocity){sync();const b=bodies.get(mesh?.uuid);if(b){b.vx+=velocity[0];b.vy+=velocity[1];b.vz+=velocity[2];b.grounded=false;b.sleep=0;limitVelocity(b)}}};
}};
