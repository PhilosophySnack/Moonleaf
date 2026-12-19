import * as T from 'three';
import {deskInk} from './desk-ink.mjs';
import {mouseOutline} from './mouse-outline.mjs';
import {BASE_TOP, PRESS_ANGLE, HINGE_Z, HINGE_Y, WHEEL_Y, WHEEL_Z, WHEEL_RADIUS,
  shellPoint, shellStartAngle, halfWidth, pocketHalfWidth, keyEnd, OUTER_KEY_ANGLE, POCKET_END} from '../动作/mouse-shape.mjs';

const PI=Math.PI, vector=p=>new T.Vector3(...p);
const mix=(a,b,t)=>a+(b-a)*t;
const spaced=t=>(1-Math.cos(PI*t))/2;
const gold=[0xbf935b,0xe5b264,0xf4c879,0xffda8b];
const navy=[0x353647,0x474854,0x535566,0x64677a];
const honey=[0x976b3a,0xc38b43,0xe7ad55,0xf4c472];
const honeyDark=[0x957448,0xa48353,0xb49461,0xc1a373];

// The desk inks are defined on paper in sRGB. This shader mixes their display colours
// directly, including in the unlit cat stage.
const displayInk=css=>new T.Color(css).convertLinearToSRGB();
const inks=[deskInk.ink,deskInk.rose].map(displayInk);
function enamel(tones,kind=0) {
  return new T.ShaderMaterial({
    side:T.DoubleSide,
    uniforms:{tones:{value:tones.map(c=>new T.Color().setHex(c,T.LinearSRGBColorSpace))},
      ink:{value:inks},kind:{value:kind},pressed:{value:0},restOffset:{value:new T.Vector3()},
      mask:{value:null},maskOrigin:{value:null},texel:{value:null},paddleId:{value:new T.Vector3(0,1,0)},
      pixelRatio:{value:Math.min(globalThis.devicePixelRatio||1,2)}},
    vertexShader:`
      uniform vec3 restOffset;
      uniform int kind;
      varying vec3 p,n;
      varying vec2 paperMM;
      void main(){
        p=position+restOffset;
        // Use the smooth drum for the large light plane. The ribs have their own printed strokes.
        vec3 surfaceNormal=kind==3 ? vec3(.08*position.x,position.y,position.z) : normal;
        n=normalMatrix*surfaceNormal;
        vec4 mv=modelViewMatrix*vec4(position,1.);
        paperMM=(mat3(modelViewMatrix)*position).xy/length(modelViewMatrix[0].xyz);
        gl_Position=projectionMatrix*mv;
      }
    `,
    fragmentShader:`
      uniform vec3 tones[4],ink[2],paddleId;
      uniform sampler2D mask;
      uniform vec2 maskOrigin,texel;
      uniform int kind;
      uniform float pressed,pixelRatio;
      varying vec3 p,n;
      varying vec2 paperMM;

      // Area coverage of a narrow ink stroke, including subpixel tips.
      float stroke(float d,float radius){
        float px=max(length(vec2(dFdx(d),dFdy(d))),.001);
        return clamp((d+radius)/px+.5,0.,1.)-clamp((d-radius)/px+.5,0.,1.);
      }
      float edge(vec2 uv,vec3 dx,vec3 dy,vec3 channel,float width){
        vec2 outward=vec2(dot(dx,channel),dot(dy,channel));
        float len=length(outward);
        if(len<.002)return 0.;
        return 1.-dot(texture2D(mask,uv+outward/len*width*texel).rgb,channel);
      }
      void main(){
        vec3 N=normalize(n),L=normalize(mat3(viewMatrix)*vec3(-.38,.88,-.29));
        float light=dot(N,L);
        vec3 col=mix(tones[0],tones[1],smoothstep(-.60,-.18,light));
        col=mix(col,tones[2],smoothstep(-.10,.34,light));
        col=mix(col,tones[3],smoothstep(.46,.80,light));

        float mmPerPixel=max(.001,max(length(dFdx(paperMM)),length(dFdy(paperMM))));
        float outsideWidth=clamp(.40/mmPerPixel,.78*pixelRatio,2.20*pixelRatio);
        vec2 uv=(gl_FragCoord.xy-maskOrigin)*texel;
        vec2 reach=(outsideWidth+1.45*pixelRatio)*texel;
        vec3 dx=texture2D(mask,uv-vec2(reach.x,0.)).rgb-texture2D(mask,uv+vec2(reach.x,0.)).rgb;
        vec3 dy=texture2D(mask,uv-vec2(0.,reach.y)).rgb-texture2D(mask,uv+vec2(0.,reach.y)).rgb;
        float outline=edge(uv,dx,dy,vec3(1.,0.,0.),outsideWidth);
        if(kind==1){
          col=mix(col,vec3(1.,.915,.715),.16);
          col=mix(col,tones[1],.19*pressed);
          float seam=edge(uv,dx,dy,paddleId,clamp(.23/mmPerPixel,.43*pixelRatio,1.45*pixelRatio));
          // Let the outer contour finish the two noses where the seams converge.
          float sideSeam=mix(1.,smoothstep(-50.,-40.,p.z),smoothstep(2.,7.,abs(p.x)));
          outline=max(outline,.85*seam*sideSeam);
          float k=(abs(p.x)-13.7)/6.15;
          float axis=-38.3+2.05*k+.82*k*k-.70*sin(3.1416*k);
          col=mix(col,ink[1],stroke(p.z-axis,.98*max(0.,1.-k*k)));
        }else if(kind==2){
          float k=p.x/12.2,env=max(0.,1.-k*k);
          float crescent=stroke(p.z-(31.+3.6*env),.52*env);
          float clearance=edge(uv,dx,dy,vec3(1.,0.,0.),outsideWidth+1.25*pixelRatio);
          col=mix(col,mix(ink[0],tones[0],pressed*.76),crescent*(1.-clearance));
          // Three tapered cheek marks share one ink weight, scaled down towards their tips.
          for(int j=0;j<3;j++){
            float u=(p.z+20.+float(j)*.77)/(5.9-float(j)*.34);
            float y=7.65+float(j)*1.85+(1.68+.43*float(j))*u-.62*u*u;
            float taper=sqrt(max(0.,1.-u*u));
            float cheek=stroke(p.y-y,.215*taper)*smoothstep(12.,16.,-p.x);
            col=mix(col,ink[0],.88*cheek);
          }
        }else if(kind==3){
          // Mark alternate valleys. The rounded ends stop before the bevel.
          float phase=atan(p.z,p.y)*16./6.2831853;
          float pitch=6.2831853*length(p.yz)/16.;
          float along=(fract(phase+.25)-.5)*pitch;
          float across=max(0.,abs(p.x)-1.63);
          float radius=.19;
          float distanceToMark=length(vec2(across,along));
          vec2 tangent=normalize(vec2(-p.z,p.y));
          float arcPixel=length(vec2(dot(dFdx(p.yz),tangent),dot(dFdy(p.yz),tangent)));
          float aa=max(.001,.5*max(mmPerPixel,arcPixel));
          float coverage=1.-smoothstep(radius-aa,radius+aa,distanceToMark);
          float readable=1.-smoothstep(.16,.54,arcPixel/pitch);
          col=mix(col,ink[0],.82*coverage*readable);
        }
        gl_FragColor=vec4(mix(col,ink[0],outline*.96),1.);
      }
    `
  });
}

// All shell panels sample one surface. Shared boundary normals are evaluated on that
// surface, so increasing the panel resolution cannot introduce a line across the back.
function shellNormal(q,t){
  const e=.00008;
  const dx=vector(shellPoint(Math.min(.99999,q+e),t)).sub(vector(shellPoint(Math.max(-.99999,q-e),t)));
  const dz=vector(shellPoint(q,Math.min(.999999,t+e))).sub(vector(shellPoint(q,Math.max(.000001,t-e))));
  return dz.cross(dx).normalize().toArray();
}
function grid(parent,name,mat,nu,nv,sample){
  const pos=[],norm=[],uv=[],indices=[];
  for(let j=0;j<=nv;j++)for(let i=0;i<=nu;i++){
    const {point,normal}=sample(i/nu,j/nv);
    uv.push(i/nu,j/nv);pos.push(...point);if(normal)norm.push(...normal);
  }
  const stride=nu+1;
  for(let j=0;j<nv;j++)for(let i=0;i<nu;i++){
    const a=j*stride+i,b=a+1,c=a+stride,d=c+1;
    indices.push(a,c,b,b,c,d);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(indices);
  if(norm.length)g.setAttribute('normal',new T.Float32BufferAttribute(norm,3));else g.computeVertexNormals();
  const mesh=new T.Mesh(g,mat);mesh.name=name;parent.add(mesh);return mesh;
}

const outerQ=OUTER_KEY_ANGLE;
function paddleQ(u,t){
  const inner=shellStartAngle(t);
  return mix(inner,Math.max(inner,outerQ),u);
}
function topSample(sign,u,t){
  const q=sign*paddleQ(u,t);
  return {point:shellPoint(q,t),normal:shellNormal(q,t)};
}
function lower(point,amount){
  return [point[0],Math.max(BASE_TOP-.48,point[1]-amount),point[2]];
}

export function makeMoonMouse(){
  const group=new T.Group();group.name='黄月 · 弦月 R02';
  const shell=enamel(gold,2),base=enamel(navy),recess=enamel(honeyDark),wheelMat=enamel(honey,3);
  const buttons={},pressure={left:{value:0},right:{value:0}},hitParts=new Map();
  for(const [side,sign] of [['left',-1],['right',1]]){
    // Fixed skin around each socket, including the near-vertical side rail.
    for(const [name,start,end,segments] of [['fore rail',0,keyEnd(1),78],['rear rail',keyEnd(1),1,100]]){
      grid(group,side+' '+name,shell,20,segments,(u,v)=>{
        const t=mix(start,end,spaced(v)),inner=Math.max(outerQ,shellStartAngle(t)),q=sign*mix(inner,1,u);
        return {point:shellPoint(q,t),normal:shellNormal(q,t)};
      });
    }
    grid(group,side+' heel',shell,51,100,(u,v)=>topSample(sign,u,mix(keyEnd(u),1,spaced(v))));
    const socket=(u,v)=>topSample(sign,u,keyEnd(u)*v);
    grid(group,side+' socket floor',recess,43,42,(u,v)=>{
      const p=socket(u,v);p.point=lower(p.point,3.15);return p;
    });
    const cap=new T.Group();cap.name=side+' click hinge';cap.position.set(0,HINGE_Y,HINGE_Z);group.add(cap);
    const keyMat=enamel(gold,1);keyMat.uniforms.restOffset.value.copy(cap.position);
    keyMat.uniforms.pressed=pressure[side];
    buttons[side]=cap;
    function capFace(u,v){
      const insetU=mix(.004,.994,u);
      const t=(keyEnd(insetU)-.0024)*spaced(v);
      const s=topSample(sign,insetU,t);
      const fade=Math.min(1,u*90,(1-u)*90,v*95,(1-v)*95);
      s.point[1]-=.15*(1-fade)*(1-fade);
      return s;
    }
    const attach=mesh=>{
      mesh.geometry.translate(0,-HINGE_Y,-HINGE_Z);hitParts.set(mesh,side);
    };
    const columns=56,rows=78;
    const paddle=grid(cap,side+' click surface',keyMat,columns,rows,capFace);
    attach(paddle);
    for(const [edge,run] of [
      ['inside',k=>[0,k]],['outside',k=>[1,k]],
      ['back',k=>[k,1]]
    ]){
      attach(grid(cap,side+' '+edge+' key lip',recess,72,1,(k,v)=>{
        const uv=run(k),p=capFace(...uv).point;
        const lip=.85*Math.min(1,Math.max(0,(p[1]-BASE_TOP)/1.8));
        return {point:[p[0],p[1]-lip*v,p[2]]};
      }));
      grid(group,side+' '+edge+' socket wall',recess,72,1,(k,v)=>{
        const p=socket(...run(k)).point;
        return {point:lower(p,(edge==='inside'?1.0:0)+v*(edge==='inside'?2.15:3.15))};
      });
    }
    // The centrally recessed channel is broad at the wheel and a hairline at the twin noses.
    const slotAngle=t=>2/PI*Math.asin(Math.min(.98,pocketHalfWidth(t)/Math.max(.0001,halfWidth(t))));
    // Both sides of the fixed palm joint use the same longitudinal stations. This
    // prevents a sliver of the internal carrier showing through when the view turns.
    for(const [start,end,rows] of [[0,keyEnd(0),78],[keyEnd(0),1,100]]){
      grid(group,side+' centre tongue',shell,10,rows,(u,v)=>{
        const t=mix(start,end,spaced(v)),q=sign*mix(slotAngle(t),shellStartAngle(t),u);
        return {point:shellPoint(q,t),normal:shellNormal(q,t)};
      });
    }
    grid(group,side+' well side',recess,128,1,(u,v)=>{
      const t=POCKET_END*spaced(u),p=shellPoint(sign*slotAngle(t),t);
      return {point:lower(p,.12+5.88*v)};
    });
    grid(group,side+' wheel pocket',recess,8,85,(u,v)=>{
      const t=POCKET_END*spaced(v),q=sign*slotAngle(t)*u;
      return {point:lower(shellPoint(q,t),6),normal:shellNormal(q,t)};
    });
  }

  // An internal switch carrier masks the blue underside through the moving key clearances.
  grid(group,'switch carrier',recess,24,54,(u,v)=>{
    const q=(2*u-1)*.83,t=mix(.012,.50,v),p=shellPoint(q,t);
    return {point:lower(p,7.4),normal:shellNormal(q,t)};
  });

  // Continuous dark sole, with a small radius below the shell parting line.
  // The sole shares the exact perimeter stations of the two side rails.
  const stations=[];
  for(let i=0;i<78;i++)stations.push(keyEnd(1)*spaced(i/78));
  for(let i=0;i<=100;i++)stations.push(mix(keyEnd(1),1,spaced(i/100)));
  const halfRim=stations.length-1;
  function perimeter(u){
    const i=Math.round(u*halfRim*2),back=i>halfRim;
    return shellPoint(back?-1:1,stations[back?2*halfRim-i:i]);
  }
  grid(group,'midnight blue base rim',base,2*halfRim,8,(u,v)=>{
    const [x,,z]=perimeter(u);
    const scale=.963+.037*Math.sin(PI*.5*v);
    return {point:[x*scale,.48+(BASE_TOP-.48)*v,z*scale],normal:[x/30,(v-1)*.40,z/54]};
  });
  grid(group,'base underside',base,2*halfRim,4,(u,v)=>{
    const [x,,z]=perimeter(u);
    return {point:[x*.963*v,.48,z*.963*v],normal:[0,-1,0]};
  });
  const porcelain=new T.MeshBasicMaterial({color:0xc9bca3}),sensor=new T.MeshBasicMaterial({color:0x111b2b});
  function bottomPad(name,x,z,rx,rz,ry,material){
    const m=new T.Mesh(new T.SphereGeometry(1,44,16),material);
    m.name=name;m.position.set(x,.54,z);m.scale.set(rx,ry,rz);group.add(m);
  }
  bottomPad('front glide',0,-32,15,4.2,.47,porcelain);
  bottomPad('rear glide',0,32,19,4.4,.47,porcelain);
  bottomPad('optical recess',0,0,3.8,5.9,.28,sensor);
  bottomPad('optical lens',0,-.35,1.45,2,.38,new T.MeshBasicMaterial({color:0x42566c}));

  const roller=new T.Group();roller.name='ridged honey wheel';roller.position.set(0,WHEEL_Y,WHEEL_Z);group.add(roller);
  const tread=grid(roller,'scroll tread',wheelMat,256,12,(u,v)=>{
    const angle=2*PI*u,across=2*v-1;
    const ridge=.42*(.5+.5*Math.cos(32*angle))**2;
    const radius=WHEEL_RADIUS+ridge-.61*Math.pow(across,6);
    const slope=-13.44*(.5+.5*Math.cos(32*angle))*Math.sin(32*angle)/radius;
    return {point:[across*2.73,radius*Math.cos(angle),radius*Math.sin(angle)],
      normal:[1.34*across**5,Math.cos(angle)+slope*Math.sin(angle),Math.sin(angle)-slope*Math.cos(angle)]};
  });
  hitParts.set(tread,'wheel');
  const hubInk=enamel(honey);
  for(const sign of [-1,1]){
    const hub=grid(roller,'wheel cheek',hubInk,160,6,(u,v)=>{
      const angle=2*PI*u,r=v*(WHEEL_RADIUS-.60+.42*(.5+.5*Math.cos(32*angle))**2);
      return {point:[sign*2.73,r*Math.cos(angle),r*Math.sin(angle)],normal:[sign,0,0]};
    });
    hitParts.set(hub,'wheel');
  }
  function update(left=0,right=0,angle=0){
    buttons.left.rotation.x=PRESS_ANGLE*left;buttons.right.rotation.x=PRESS_ANGLE*right;
    pressure.left.value=left;
    pressure.right.value=right;
    roller.rotation.x=angle;
    shell.uniforms.pressed.value=Math.max(left,right);
  }
  const outline=mouseOutline(group,hitParts);
  return {group,buttons,roller,update,outline,partOf:mesh=>hitParts.get(mesh)??null};
}
