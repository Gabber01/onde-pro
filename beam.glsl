// Native Type-C grids, one row for each C plane. RGBA stores R,G,B,W in cd/16.
uniform sampler2D iesMap;
uniform vec2 iesPixel;
uniform vec4 gridIES[32];
uniform vec4 driveIES[32];
vec3 incidentIES(vec3 d,vec3 normal,vec3 axis,vec3 across,vec4 grid,vec4 drive,vec3 color){
 float r2=max(dot(d,d),.000001);
 vec3 ray=d*inversesqrt(r2);
 float theta=degrees(acos(clamp(dot(axis,ray),-1.,1.)))/grid.w;
 if(theta>grid.y)return vec3(0.);
 vec2 lateral=vec2(dot(ray,across),dot(ray,cross(axis,across)));
 float phi=0.;
 if(dot(lateral,lateral)>1.e-9)phi=fract(atan(lateral.y,lateral.x)/6.28318530718);
 vec2 uv=(vec2(theta,grid.x+phi*grid.z)+.5)*iesPixel;
 vec4 cd=texture2D(iesMap,uv)*16.;
 float incidence=max(dot(-ray,normal),0.);
 return color*(dot(cd,drive)*incidence/max(.01,r2));
}
uniform int fixtureCount;
uniform vec4 originType[32];
uniform vec4 axisSpread[32];
uniform vec4 tintLength[32];
uniform vec4 mounting[32];
uniform float showBase;
vec3 addedLight(vec3 point,vec3 normal){
 vec3 sum=vec3(0.),litIES=vec3(0.);
 for(int i=0;i<32;i++){
  if(i>=fixtureCount)break;
  vec3 d=point-originType[i].xyz;
  float dist2=dot(d,d);
  if(dist2>100. && gridIES[i].y<1.)continue;
  int kind=int(originType[i].w);
  vec3 axis=axisSpread[i].xyz;
  float spread=axisSpread[i].w;
  vec3 mount=mounting[i].xyz;
  float depth=dot(d,mount);
  if(depth<-.48 && kind!=4)continue;
  float axial=dot(d,axis);
  float halfLength=tintLength[i].w;
  if(gridIES[i].y>0.){
   if(depth<-.19)continue;
   vec3 across=normalize(cross(mount,axis));
   vec3 color=tintLength[i].xyz;
   // Distribute the flux of a line over its physical length in the near field.
   if(halfLength>0. && dist2<64.*halfLength*halfLength){
    for(int k=0;k<7;k++){
     vec3 offset=across*(float(k)-3.)*(halfLength/3.5);
     litIES+=incidentIES(d-offset,normal,axis,across,gridIES[i],driveIES[i],color)/7.;
    }
   }else litIES+=incidentIES(d,normal,axis,across,gridIES[i],driveIES[i],color);
   continue;
  }
  float lum=0.;
  if(kind==4){
    float outer=length(d.xz);
    float aim=dot(d.xz,axis.xz)/(.01+outer);
    if(mounting[i].w>0.)aim=abs(aim);
    float aperture=clamp(spread*1.2,.09,1.);
    lum=(.24+1.55*smoothstep(.76-aperture,1.,aim))*(1.-smoothstep(-.15,.18,d.y))*3.7*exp(-outer*(1.42-aperture*.64));
  }else{
    vec3 radial=d-axis*axial;
    if(kind==1||kind==5){
      vec3 across=normalize(cross(mount,axis));
      radial-=across*clamp(dot(d,across),-halfLength,halfLength);
    }
    if(kind==0||kind==7)axial=abs(axial);
    float width=(kind==3||kind==5?.22:.085)+max(0.,axial)*spread;
    float power=exp(-.84*dot(radial,radial)/(width*width))*smoothstep(-.14,.08,axial);
    if(kind==7){
      float s=abs(dot(d,cross(axis,mount)));
      power+=exp(-.84*(axial*axial+depth*depth)/sq(.07+s*spread));
    }
    float inv=kind==3||kind==5?.36:.66;
    float wash=kind==3||kind==5?2.9:.45;
    lum=power*(kind==3||kind==5?6.2:3.45)*exp(-inv*max(0.,kind==7?sqrt(dist2):axial)) + wash*exp(-1.9*sqrt(dist2));
    if(kind!=3 && kind!=5 && mount.y<.5) lum*=exp(-1.9*abs(depth));
    lum*=.76+.24*abs(dot(normal,normalize(d+vec3(.00001))));
  }
  sum+=tintLength[i].xyz*lum*(1.-smoothstep(64.,100.,dist2));
 }
 // Compress direct light for the existing dusk exposure after accumulating fixtures.
 return sum+.86*log(vec3(1.)+litIES*.027);
}
