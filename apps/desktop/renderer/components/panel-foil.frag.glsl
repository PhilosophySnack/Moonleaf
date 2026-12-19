#version 300 es
precision highp float;

uniform vec2 uTilt;
uniform vec2 uResolution;
uniform sampler2D uReflection;
out vec4 pixel;

void main() {
  vec2 uv = vec2(gl_FragCoord.x/uResolution.x, 1.0-gl_FragCoord.y/uResolution.y);
  vec2 p = uv-.5;
  p.x *= uResolution.x/uResolution.y;
  float bend = 5.4*p.y + .85*sin(4.1*p.x) + .65*p.x;
  vec3 normal = normalize(vec3(.085*sin(4.1*p.x + 2.3*p.y), .115*sin(bend) + .035*p.x, 1.0));
  vec3 front = vec3(0.,0.,1.);
  vec3 view = normalize(vec3(uTilt*vec2(.195,-.145), 1.));
  vec3 light = normalize(vec3(.16,-.10,1.));

  // The map contains only the measured reflected light. Ink and pinpoints stay on the sheet.
  vec2 rayShift = reflect(-view,normal).xy-reflect(-front,normal).xy;
  vec2 edgeFade = smoothstep(vec2(0.),vec2(.09),min(uv,1.-uv));
  vec2 shift = rayShift*vec2(.19,.17)*edgeFade;
  vec3 silver;
  silver.r = texture(uReflection, uv+shift*1.08).r;
  silver.g = texture(uReflection, uv+shift).g;
  silver.b = texture(uReflection, uv+shift*.91).b;
  float edgeLight = dot(normal,normalize(view+light))-dot(normal,normalize(front+light));
  pixel = vec4(silver + .19*edgeLight,1.);
}
