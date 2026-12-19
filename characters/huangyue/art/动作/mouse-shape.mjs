// R02 measurements. t runs from the button noses to the palm heel, in millimetres at the surface.
export const LENGTH = 108;
export const HALF_WIDTH = 30;
export const BASE_TOP = 2.55;
export const PRESS_ANGLE = -.034;
export const OUTER_KEY_ANGLE = .875;
export const HINGE_Z = -2.5;
export const HINGE_Y = 29;
export const WHEEL_Z = -30.0;
export const WHEEL_RADIUS = 11.35;

// Monotone cubic interpolation keeps the cheek, the waist and the heel tangent-continuous.
function profile(samples) {
  const slopes = samples.slice(1).map(([x, y], i) => (y - samples[i][1]) / (x - samples[i][0]));
  const tangents = samples.map((_, i) => {
    if (!i) return slopes[0];
    if (i === samples.length - 1) return slopes[i - 1];
    const a = slopes[i - 1], b = slopes[i];
    return a * b > 0 ? 2 * a * b / (a + b) : 0;
  });
  return x => {
    let last = samples.length - 1, first = 0;
    while (last - first > 1) {
      const middle = (first + last) >> 1;
      if (x < samples[middle][0]) last = middle; else first = middle;
    }
    const [a, y] = samples[first], [b, z] = samples[last];
    const f = Math.max(0, Math.min(1, (x-a)/(b-a))), g = 1-f;
    return (1+2*f)*g*g*y + f*g*g*(b-a)*tangents[first] +
      (1+2*g)*f*f*z - f*f*g*(b-a)*tangents[last];
  };
}
const station = t => Math.acos(1 - 2*Math.max(0,Math.min(1,t))) / Math.PI;
const longitudinal = samples => profile(samples.map(([t,y]) => [station(t),y]));
const width = longitudinal([[0,0],[.004,.195],[.015,.36],[.035,.50],[.06,.636],
  [.10,.76],[.16,.865],[.24,.925],[.30,.932],[.39,.906],[.45,.905],
  [.54,.948],[.62,.99],[.68,1],[.74,.982],[.80,.929],[.86,.832],
  [.92,.67],[.96,.494],[.98,.361],[.993,.219],[1,0]]);
// The wheel is excluded from the upper silhouette traced in the two side elevations.
const crown = longitudinal([[0,0],[.004,.144],[.02,.246],[.06,.348],[.12,.456],
  [.20,.549],[.30,.64],[.40,.753],[.50,.874],[.60,.961],[.68,1],
  [.73,.996],[.80,.951],[.86,.88],[.92,.757],[.96,.621],[.981,.489],[.995,.32],[1,0]]);
export function halfWidth(t) { return HALF_WIDTH * width(station(t)); }
export function shellPoint(q,t) {
  const a=Math.PI*q/2, x=halfWidth(t)*Math.sin(a);
  const z=LENGTH*(t-.5)+2.65*Math.exp(-x*x/19-t/.054);
  const y=BASE_TOP + 32.8*crown(station(t))*Math.pow(Math.max(0,Math.cos(a)),.81);
  const k=x/12.2, env=1-k*k;
  const offset=z-(31+3.6*env);
  const cut=env>0 ? Math.max(0,1-(offset/(.68*env+.00001))**2) : 0;
  return [x,y-.27*env*cut*cut,z];
}
export const WHEEL_Y = shellPoint(0,.5+WHEEL_Z/LENGTH)[1]-8.10;
const paddleEnd = profile([[0,.307],[.055,.383],[.145,.433],[.29,.459],
  [.39,.456],[.52,.432],[.66,.381],[.80,.305],[.92,.215],[1,.133]]);
export const keyEnd = q => paddleEnd(q);
// Fit the slot to the exposed arc where the wheel meets the sloping crown.
function slotLimit(direction) {
  let inner=WHEEL_Z,outer=WHEEL_Z+direction*(WHEEL_RADIUS+.5);
  for(let i=0;i<18;i++){
    const z=(inner+outer)/2;
    const wheelTop=WHEEL_Y+Math.sqrt(Math.max(0,(WHEEL_RADIUS+.35)**2-(z-WHEEL_Z)**2));
    if(wheelTop>shellPoint(0,.5+z/LENGTH)[1]-.45)inner=z;else outer=z;
  }
  return (inner+outer)/2+direction*.35;
}
const slotFront=slotLimit(-1),slotBack=slotLimit(1);
export const POCKET_END = .5+slotBack/LENGTH;
export function pocketHalfWidth(t) {
  const z=LENGTH*(t-.5),k=Math.max(0,Math.min(1,(z-slotFront)/1.3,(slotBack-z)/1.3));
  return Math.max(z<slotFront+1.3?.29:0,3.13*Math.sqrt(k*(2-k)));
}
export function shellStartAngle(t) {
  const tongue=Math.max(0,Math.min(1,(t-.18)/.045,(.49-t)/.13));
  const gap=Math.max(pocketHalfWidth(t),3.18*tongue);
  return 2/Math.PI*Math.asin(Math.min(.98,gap/Math.max(.0001,halfWidth(t))));
}
