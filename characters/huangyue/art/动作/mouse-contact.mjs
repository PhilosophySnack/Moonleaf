import {shellPoint, halfWidth, shellStartAngle, keyEnd, LENGTH, OUTER_KEY_ANGLE,
  PRESS_ANGLE, HINGE_Y, HINGE_Z} from './mouse-shape.mjs';

export const MOUSE_SCALE=.00114*3.2;
const rest=shellPoint(0,.405);
const anchors=[shellPoint(-.32,.343),shellPoint(.32,.343)];

// Project the blended paw centre onto the actual supporting panel, including the
// fixed tongue between the moving buttons when both are held.
function contactHeight(x,z,press){
  const angle=PRESS_ANGLE*press,c=Math.cos(angle),s=Math.sin(angle);
  let localZ=z;
  for(let pass=0;pass<4;pass++){
    const t=.5+localZ/LENGTH,q=(2/Math.PI)*Math.asin(x/halfWidth(t));
    const [ ,y,restZ]=shellPoint(q,t),inner=shellStartAngle(t);
    const u=(Math.abs(q)-inner)/(OUTER_KEY_ANGLE-inner);
    if(u<0||u>1||t>keyEnd(u))return y;
    if(pass===3)return HINGE_Y+(y-HINGE_Y)*c-(restZ-HINGE_Z)*s;
    localZ=HINGE_Z+(z-HINGE_Z-(y-HINGE_Y)*s)/c-(restZ-localZ);
  }
}
export function mouseContact(m){
  const total=m.left+m.right,neutral=Math.max(0,1-total);
  let x=rest[0]*neutral,z=rest[2]*neutral;
  for(const [i,press] of [m.left,m.right].entries()){
    const pt=anchors[i],angle=PRESS_ANGLE*press,weight=press/Math.max(1,total);
    x+=weight*pt[0];
    z+=weight*(HINGE_Z+(pt[1]-HINGE_Y)*Math.sin(angle)+(pt[2]-HINGE_Z)*Math.cos(angle));
  }
  const y=contactHeight(x,z,x<0?m.left:m.right);
  return [m.x-x*MOUSE_SCALE,y*MOUSE_SCALE,m.z-z*MOUSE_SCALE];
}
