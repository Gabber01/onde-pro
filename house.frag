varying vec3 P;
varying vec4 D;
uniform vec3 view_position;
uniform sampler2D atlas;
uniform sampler2D forest;
uniform sampler2D lawn;
uniform sampler2D ground;
uniform vec3 wall;
uniform vec3 line;
uniform vec3 trees;
uniform vec3 path;
uniform vec3 room;
uniform vec3 water;
uniform float twilight;
float noise(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711056,.00583715))));}
float sq(float x){return x*x;}
vec2 mirrored(vec2 v){return 1.-abs(fract(v*.5)*2.-1.);}
vec3 sampleVilla(vec2 uv){return texture2D(atlas,uv/vec2(1536.,1024.)).rgb;}
vec3 panorama(vec3 d){
 vec2 uv=vec2(.5+atan(d.z,d.x)*.159155,.5-asin(clamp(d.y,-1.,1.))*.31831);
 uv.y=clamp(.42+(uv.y-.5)*1.6,.003,.997);vec3 f=texture2D(forest,uv).rgb;
 float l=dot(f,vec3(.29,.58,.13));
 float sky=smoothstep(.43,.88,l);
 vec3 cool=mix(vec3(.28,.37,.49),vec3(.40,.57,.88),sky);
 vec3 v=mix(f,vec3(l),.48)*cool*twilight;
 return v+vec3(.013,.021,.034)+sky*vec3(.17,.125,.076)*max(0.,1.-d.y*2.);
}
// EXTRA_LIGHTS
vec3 glazing(int m,vec3 n,vec3 v){
 vec4 a=vec4(301.,301.,510.,449.);
 if(m==17)a=vec4(789.,310.,940.,449.);
 if(m==18)a=vec4(1127.,326.,1330.,456.);
 if(m==19)a=vec4(384.,502.,590.,668.);
 if(m==20)a=vec4(1085.,505.,1395.,661.);
 vec2 uv=D.xy;
 vec2 offset=vec2(dot(v,vec3(n.z,0.,-n.x)),-v.y)*.14;
 uv+=offset*(1.-pow(abs(uv*2.-1.),vec2(2.)));
 vec3 interior=sampleVilla(mix(a.xy,a.zw,uv));
 vec3 reflected=panorama(reflect(-v,n));
 float fres=.19+.74*pow(1.-abs(dot(v,n)),3.);
 vec3 lit=interior*(vec3(.106,.125,.144)+room*vec3(1.33,1.62,2.02));
 lit+=line*.32*exp(-uv.y*6.);
 return mix(lit,reflected*1.18,fres)+reflected*.17;
}
float wallBeam(vec3 delta){
 vec3 v=abs(delta);
 float radius=.047+.33*v.y;
 float beam=exp(-1.79*sq(v.x/radius));
 return (beam*3.45*exp(-v.y*.85)+.34*exp(-length(v)*1.65))*exp(-v.z*2.8);
}
float uplight(vec3 v){
 float d=dot(v.xz,v.xz);
 return 3.66*exp(-d/sq(.49+v.y*.39)-.335*abs(v.y))+.5*exp(-2.*d);
}
void main(){
 vec3 dpdx=dFdx(P),dpdy=dFdy(P);
 vec3 n=normalize(cross(dpdx,dpdy));
 vec3 v=normalize(view_position-P);
 float dist=distance(view_position,P);
 if(view_position.y<0. && P.y<.15)discard;
 int m=int(D.z+.5);
 if(m==13 || (showBase<.5 && (m==30 || (m>=24 && m<=27) || m==29)))discard;
 if(m==30)m=12;
 if(m>=8 && m<=11 && dist<2.35+noise(gl_FragCoord.xy)*.7) discard;
 if(length(P.xz)>15. && dot(normalize(view_position.xz),normalize(P.xz))>.49 && P.y>.1)discard;
 float jitter=noise(gl_FragCoord.xy)-.5;
 float x=abs(P.x),y=P.y,z=P.z;
 vec3 p=vec3(x,y,z);
 vec3 base=vec3(.74,.68,.59);
 float occ=1.;
 vec2 coord=abs(n.y)>.7?P.xz:vec2(abs(n.z)>.65?P.x:P.z,P.y);
 float grain=sampleVilla(vec2(524.,308.)+mirrored(coord*.59)*vec2(174.,134.)).r;
 if(m==0 || m==3 || m==14){
  vec2 tile=coord*vec2(.85,1.93);
  vec2 edge=abs(fract(tile)-.5);
  float gap=1.-smoothstep(.492,.5,max(edge.x,edge.y));
  base*=vec3(.55+grain*.78+.062*noise(floor(tile)));
  if(m==0)base*=.84+gap*.16;
  if(m==0)occ*=.56+.44*smoothstep(.0,.8,min(abs(y-3.72),abs(y-7.45)));
  if(m==14)base*=.84+.12*noise(floor(P.xz*27.));
 }else if(m==1||m==12||m==23)base=(m==23?vec3(.285,.269,.265):vec3(.105,.097,.102));
 else if(m==4)base=vec3(.28,.295,.32)*(.62+.46*grain);
 else if(m==2||m==5||m==15){
  float a=abs(n.y)>.7?P.z:P.x+P.z;
  base=vec3(.48,.278,.147)*(.61+.33*noise(vec2(floor(a*8.),0.))+.15*sin(a*71.)+grain*.21);
 }else if(m==6||m==7){
  vec3 grass=texture2D(lawn,P.xz*.38).rgb;
  base=m==6?grass*vec3(.69,.83,.61):vec3(.17+.28*noise(floor(P.xz*56.)));
  occ=texture2D(ground,clamp(P.xz/36.+.5,.001,.999)).r;
  occ=.16+.84*occ;
  occ*=1.-.39*exp(-max(0.,x-1.54)*6.)*step(3.,z)*step(z,15.8);
 }else if(m==8)base=vec3(.26,.185,.13)*(.7+.37*noise(floor(coord*43.)));
 else if(m==9)base=vec3(.34,.489,.202)*D.w;
 else if(m==10)base=vec3(.54,.565,.283)*D.w;
 else if(m==11)base=vec3(1.,.939,.715)*D.w;
 vec3 moon=vec3(.176,.235,.361)*twilight;
 float key=max(0.,dot(n,normalize(vec3(-.44,.84,.35))));
 float diffuse=.43+.27*n.y+.5*key;
 if(m>=8&&m<=11)diffuse=.73+.6*key;
 vec3 ambient=moon*diffuse+vec3(.028,.029,.037);
 vec3 light=vec3(0.);
 if(y<8.){
  float beam=wallBeam(p-vec3(2.47,2.01,1.04))+wallBeam(p-vec3(9.94,2.01,.75))
   +wallBeam(P-vec3(-4.61,5.67,.948))+wallBeam(P-vec3(3.16,5.67,.948))
   +wallBeam(p-vec3(3.53,2.01,-9.73))+wallBeam(p-vec3(10.,2.01,-9.73));
  light+=wall*beam;
  float strip=exp(-2.3*abs(z-.61)-.93*abs(y-3.665)-2.5*max(0.,abs(x-6.17)-2.36));
  float cornice=exp(-abs(z-1.64)*2.6-abs(y-3.71)*3.4);
  light+=line*(.98*cornice+1.2*strip+.46*exp(-1.65*abs(z-1.42)-1.14*abs(y-3.71)));
  light+=line*.69*exp(-abs(y-3.55)*1.6-abs(z-.3)*1.7)*step(x,1.57);
  light+=room*.23*exp(-.66*abs(z-.28)-.43*max(0.,y-2.));
  light+=room*.27*exp(-.62*abs(z+9.6));
  light+=line*.54*exp(-1.83*abs(z+9.7)-1.05*abs(y-3.71));
  float lift=uplight(P-vec3(-6.24,.22,5.97))+uplight(P-vec3(-7.22,.22,5.64))+uplight(P-vec3(10.59,.22,5.69))+uplight(P-vec3(-4.3,.22,7.97))+uplight(p-vec3(11.84,.22,-9.51))+uplight(P-vec3(-11.51,.22,.12));
  light+=trees*lift*(m==9?1.18:.82);
  if(m==8||m==9)light+=trees*.89*exp(-.23*distance(P,vec3(10.7,3.,5.))-.55*length(P.xz-vec2(10.7,5.)));
  if(y<2.2 && z>-.3){
   float dz=z-3.23;
   vec2 nearA=vec2(P.x+1.79,dz-clamp(floor(dz/3.6+.5),0.,3.)*3.6);
   vec2 nearB=vec2(P.x-1.79,dz-1.8-clamp(floor((dz-1.8)/3.6+.5),0.,2.)*3.6);
   float da=length(nearA),db=length(nearB);
   light+=path*2.95*(exp(-1.38*da)+exp(-1.38*db))*(1.-smoothstep(.43,.9,y));
   light+=path*.87*exp(-abs(z-2.54)*2.1-max(0.,x-1.8)*3.);
   light+=water*.32*exp(-min(abs(P.x-9.),abs(P.x-2.84))*2.8)*step(3.,z)*step(z,13.);
  }
 }
 light+=addedLight(P,n);
 vec3 col=base*(ambient+light)*occ;
 if(m>=16 && m<=20)col=glazing(m,n,v)+light*.139;
 if(m==1||m==12||m==23)col+=panorama(reflect(-v,n))*.21*(.35+.65*abs(n.y));
 if(m==24)col=wall*2.4;
 if(m==25)col=line*2.;
 if(m==26)col=trees*2.;
 if(m==27)col=path*2.7;
 if(m==28)col=water*2.;
 if(m==29)col=line*2.6;
 col=mix(col,vec3(.073,.104,.158)*twilight,smoothstep(23.,54.,dist)*.67);
 col=min(col,vec3(.72))+.28*(1.-exp(-max(vec3(0.),col-.72)*3.6));
 gl_FragColor=vec4(col+vec3(.009,.013,.019)+jitter*.018,1.);
}
