/* Holo Card Studio's foil, contour and parallax layers in a flat image shader. */
const vertexSource = `#version 300 es
/*!
MIT License

Copyright (c) 2026 Holo Card Studio contributors

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

Generated artwork and user-uploaded references are not distributed with this repository and are not covered by this software license.
*/
out vec2 uv;
void main() {
  vec2 corner = vec2((gl_VertexID<<1)&2, gl_VertexID&2);
  uv = vec2(corner.x, 1.0-corner.y);
  gl_Position = vec4(corner*2.0-1.0, 0., 1.);
}`;

const fragmentSource = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 pixel;
uniform sampler2D background, subject, lineart, lettering, cushion;
const float foil=.20, subjectScale=.965, subjectDepth=.46, backgroundDepth=.22, particles=1., glow=.72;
uniform vec2 view;

const float tau=6.2831853;
const vec2 pivot=vec2(.506,.690);
float hash(vec2 p){
  vec3 v=fract(p.xyx*vec3(.1031,.1030,.0973));
  v+=dot(v,v.yzx+33.33);
  return fract((v.x+v.y)*v.z);
}
float noise(vec2 p){
  vec2 a=floor(p), f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(hash(a),hash(a+vec2(1.,0.)),f.x),
             mix(hash(a+vec2(0.,1.)),hash(a+1.),f.x),f.y);
}
vec3 spectrum(float x){
  return .6+.4*cos(tau*(x+vec3(0.,.34,.67)));
}
vec3 overlay(vec3 b,vec3 f){
  return mix(2.*b*f,1.-2.*(1.-b)*(1.-f),step(vec3(.5),b));
}
float peak(float t,float width){
  return exp(-t*t*width);
}
float stars(vec2 p,float cells,float cutoff){
  vec2 cell=p*cells;
  vec2 id=floor(cell);
  float seed=hash(id);
  vec2 offset=vec2(hash(id+191.12),hash(id-31.73))*.62+.19;
  vec2 delta=abs(fract(cell)-offset);
  float radius=length(delta);
  float shine=.5+.5*cos(tau*(seed*20.+view.x*1.3+view.y*.79+dot(p,vec2(.55,-.3))));
  float crossLight=peak(delta.x*delta.y,58000.)*peak(radius,21.);
  float point=peak(radius,650.);
  return step(cutoff,seed)*(.14+.86*pow(shine,3.))*(crossLight*.85+point+peak(radius,67.)*.19);
}
void main(){
  vec2 p=uv*vec2(1.,1.599);
  vec2 centered=p-vec2(.5,.8);
  vec2 viewShift=vec2(view.x,-view.y);
  vec2 bgUV=(uv-.5)*.969+.5+viewShift*vec2(.040,.022)*backgroundDepth;
  vec2 catUV=(uv-pivot+viewShift*vec2(.065,.034)*subjectDepth)/subjectScale+pivot;
  float valid=step(0.,catUV.x)*step(0.,catUV.y)*step(catUV.x,1.)*step(catUV.y,1.);
  vec4 cat=texture(subject,catUV);
  cat.a*=valid;
  vec3 base=texture(background,bgUV).rgb;
  float ground=texture(cushion,catUV).a;
  base*=1.-ground*vec3(.56,.61,.48);
  float outline=(1.-texture(lineart,catUV).r)*cat.a;
  vec3 color=mix(base,cat.rgb,cat.a);
  vec4 printInk=texture(lettering,uv);
  // A fine diffraction grating follows the angle while the print stays registered.
  float travel=dot(viewShift,vec2(.74,-.43));
  float patina=noise(p*4.3)*.047+noise(p*12.5)*.013;
  float lane=dot(p,vec2(.92,.53))+.07*sin(p.y*3.+viewShift.y)+patina+travel;
  float groove=sin(1010.*lane)*.024;
  float bands=.5+.5*cos(tau*(lane*1.16-.1));
  float streak=pow(bands,5.);
  float rim=pow(.5+.5*cos(tau*(lane*1.16-.11)),75.);
  vec3 prism=spectrum(lane*1.92+travel*.33+p.y*.063+.13);
  vec3 light=spectrum(lane*1.38-.06+patina+view.y*.26);
  float granule=hash(floor(p*715.));
  float chip=hash(floor(p*136.+vec2(noise(p*18.),0.)));
  float flash=pow(.5+.5*cos(tau*(chip+lane*.94+travel*.17)),9.);
  float fleck=smoothstep(.80,.999,granule)*flash;
  float foilMask=(1.-.82*cat.a);
  float strength=foilMask*foil;
  color=mix(color,overlay(color,prism),strength*(.13+.225*bands+groove));
  color+=strength*((.026+streak*.14+rim*.055)*light+fleck*(.13+.20*bands)*prism);
  vec2 lens=(centered-vec2(-.10,.07)+viewShift*.56)*vec2(.95,1.12);
  color+=vec3(.90,.97,1.)*peak(length(lens),6.)*.13*strength;
  float dust=stars(p,36.,.925)*.78+stars(p,15.,.915)*.96;
  color+=strength*particles*(dust*mix(vec3(1.),light,.23)+max(0.,granule-.94)*flash*.77);
  color+=glow*outline*foil*(.058+.45*streak)*mix(prism,vec3(1.,.90,.59),.56);
  float metal=step(.72,printInk.r);
  vec3 gilding=printInk.rgb*mix(vec3(1.),.53+.62*prism,foil*.52);
  gilding+=vec3(.38,.42,.52)*pow(bands,3.)*foil;
  color=mix(color,mix(printInk.rgb,gilding,metal),printInk.a);
  vec2 side=min(uv,1.-uv)*vec2(1.,1.599);
  vec2 inset=max(vec2(.096)-side,vec2(.0));
  float edge=.096-length(inset);
  if(edge<.013){
    vec3 trim=mix(vec3(.89,.74,.46),spectrum(lane+viewShift.x*.52),.30*foil);
    float chamfer=.72+.30*sin(530.*edge)+.14*cos(1700.*edge);
    color=trim*chamfer+rim*.49;
  }
  pixel=vec4(color,1.);
}`;


/** Render on the card's existing pointer updates, without an idle animation loop. */
export function createFoilRenderer(canvas, layers) {
  const gl = canvas.getContext('webgl2', {alpha:false, antialias:false, powerPreference:'low-power'})
  if (!gl) return null

  const program = gl.createProgram()
  function attach(type, source) {
    const shader = gl.createShader(type)
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
    gl.deleteShader(shader)
  }
  attach(gl.VERTEX_SHADER, vertexSource)
  attach(gl.FRAGMENT_SHADER, fragmentSource)
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const message = gl.getProgramInfoLog(program)
    gl.deleteProgram(program)
    throw new Error(message)
  }
  gl.useProgram(program)
  const pointer = gl.getUniformLocation(program, 'view')
  const textures = Object.entries(layers).map(([name, image], index) => {
    const texture = gl.createTexture()
    gl.activeTexture(gl.TEXTURE0 + index)
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image)
    gl.generateMipmap(gl.TEXTURE_2D)
    gl.uniform1i(gl.getUniformLocation(program, name), index)
    return texture
  })
  return {
    draw(u, v) {
      gl.uniform2f(pointer, u * .85, v * .825)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    },
    dispose() {
      for (const tex of textures) gl.deleteTexture(tex)
      gl.deleteProgram(program)
    }
  }
}
