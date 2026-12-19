// A screened Laplacian fairing pass in the loaded pose. Weld UV duplicates
// before averaging, so a seam cannot open when the skin slides over the elbow.
export function fairLoadedSurface(geometry,positions,gate,strength=115){
  const bind=geometry.attributes.position,map=new Int32Array(bind.count),ids=new Map(),first=[];
  for(let i=0;i<bind.count;i++){
    if(!gate[i]){map[i]=-1;continue;}
    const key=[bind.getX(i),bind.getY(i),bind.getZ(i)].map(x=>Math.round(x*1e6)).join(',');
    let j=ids.get(key);
    if(j===undefined){ids.set(key,j=first.length);first.push(i);}
    map[i]=j;
  }
  const count=first.length,neighbors=Array.from({length:count},()=>new Set()),tri=geometry.index.array;
  for(let k=0;k<tri.length;k+=3){
    for(let e=0;e<3;e++){
      const i=tri[k+e],j=tri[k+(e+1)%3],a=map[i],b=map[j];
      if(a>=0)neighbors[a].add(b>=0?b:~j);
      if(b>=0)neighbors[b].add(a>=0?a:~i);
    }
  }
  const starts=new Int32Array(count+1),indices=[];
  const anchors=new Float32Array(count*3),scale=new Float32Array(count);
  let previous=new Float32Array(count*3),next=previous.slice();
  for(let j=0;j<count;j++){
    const i=first[j],lambda=strength*gate[i],n=neighbors[j].size;
    scale[j]=n?lambda/(1+lambda)/n:0;starts[j]=indices.length;
    for(let d=0;d<3;d++){
      previous[3*j+d]=positions[3*i+d];anchors[3*j+d]=positions[3*i+d]/(1+lambda);
    }
    for(const v of neighbors[j]){
      if(v>=0)indices.push(3*v);
      else for(let d=0;d<3;d++)anchors[3*j+d]+=scale[j]*positions[3*(~v)+d];
    }
  }
  starts[count]=indices.length;
  for(let pass=0;pass<185;pass++){
    for(let j=0;j<count;j++){
      let x=0,y=0,z=0;
      for(let k=starts[j];k<starts[j+1];k++){
        const q=indices[k];x+=previous[q];y+=previous[q+1];z+=previous[q+2];
      }
      const a=3*j,w=scale[j];
      next[a]=anchors[a]+x*w;next[a+1]=anchors[a+1]+y*w;next[a+2]=anchors[a+2]+z*w;
    }
    [previous,next]=[next,previous];
  }
  const result=positions.slice(),normals=new Float32Array(3*count);
  for(let i=0;i<map.length;i++)if(map[i]>=0)
    for(let d=0;d<3;d++)result[i*3+d]=previous[3*map[i]+d];
  for(let k=0;k<tri.length;k+=3){
    const i=tri[k],j=tri[k+1],l=tri[k+2];
    if(map[i]<0&&map[j]<0&&map[l]<0)continue;
    const a=i*3,b=j*3,c=l*3;
    const x=result[b]-result[a],y=result[b+1]-result[a+1],z=result[b+2]-result[a+2];
    const u=result[c]-result[a],v=result[c+1]-result[a+1],w=result[c+2]-result[a+2];
    for(let n=k;n<k+3;n++){
      const index=map[tri[n]];if(index<0)continue;
      normals[3*index]+=y*w-z*v;normals[3*index+1]+=z*u-x*w;normals[3*index+2]+=x*v-y*u;
    }
  }
  return {result,normals,map};
}
