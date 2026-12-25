varying vec3 P;
varying vec4 D;
uniform vec3 view_position;
#if SITE == 5
uniform sampler2D modelMap;
uniform float modelColumns;
uniform float modelGround;
#endif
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
float estateGrassNoise(vec2 v){
 vec3 p=fract(vec3(v.xyx)*vec3(.1031,.1030,.0973));
 p+=dot(p,p.yzx+33.33);
 return fract((p.x+p.y)*p.z);
}
float noise(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711056,.00583715))));}
float sq(float x){return x*x;}
vec2 mirrored(vec2 v){return 1.-abs(fract(v*.5)*2.-1.);}
vec3 sampleVilla(vec2 uv){return texture2D(atlas,uv/vec2(1536.,1024.)).rgb;}
vec3 panorama(vec3 d){
 vec2 uv=vec2(.5+atan(d.z,d.x)*.159155,.5-asin(clamp(d.y,-1.,1.))*.31831);
#if defined(SITE) && SITE != 4 && SITE != 5
 uv.y=clamp(.5-d.y/1.28,.003,.997);
 return texture2D(forest,uv).rgb;
#else
 uv.y=clamp(.42+(uv.y-.5)*1.6,.003,.997);vec3 f=texture2D(forest,uv).rgb;
 float l=dot(f,vec3(.29,.58,.13));
 float sky=smoothstep(.43,.88,l);
 vec3 cool=mix(vec3(.28,.37,.49),vec3(.40,.57,.88),sky);
 vec3 v=mix(f,vec3(l),.48)*cool*twilight;
 vec3 horizon=v+vec3(.013,.021,.034)+sky*vec3(.17,.125,.076)*max(0.,1.-d.y*2.);
#if SITE == 4
 return mix(horizon,vec3(.024,.056,.056),smoothstep(.015,.32,-d.y));
#else
 return horizon;
#endif
#endif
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

 return mix(lit,reflected*1.18,fres)+reflected*.17;
}
// Original lights can move independently. Each row contains position/type,
// emitted RGB, and the local basis of the luminaire.
uniform highp sampler2D layoutMap;
uniform int layoutCount;
vec3 siteLight(vec3 point,int materialId,float minSourceY){
 vec3 sum=vec3(0.);
 for(int i=0;i<76;++i){
  if(i>=layoutCount)break;
  vec4 src=texelFetch(layoutMap,ivec2(0,i),0);
  if(src.y<minSourceY)continue;
  vec3 d=point-src.xyz;
  float r2=dot(d,d);
  if(r2>49.)continue;
  int type=int(src.w);
  float l=0.;
  if(type==0){
   vec3 axis=texelFetch(layoutMap,ivec2(2,i),0).xyz;
   float along=abs(dot(axis,d));
   float depth=abs(dot(d,texelFetch(layoutMap,ivec2(3,i),0).xyz));
   float side2=max(0.,r2-along*along-depth*depth);
   l=(3.45*exp(-1.79*side2/sq(.047+.33*along)-along*.85)+.34*exp(-sqrt(r2)*1.65))*exp(-depth*2.8);
  }else if(type==1){
   float s=dot(d,texelFetch(layoutMap,ivec2(2,i),0).xyz);
   l=1.37*exp(-.72*s*s-2.3*abs(d.z)-.93*abs(d.y));
#if SITE == 3
   if(materialId==15||materialId==1)l+=3.4*exp(-.54*s*s-1.1*abs(d.z)-1.6*abs(d.y));
#endif
  }else if(type==2){
   vec3 dir=texelFetch(layoutMap,ivec2(2,i),0).xyz;
   float h=dot(d,dir);
   if(h<-.4)continue;
   float width=.49+.39*max(h,0.);
   l=(3.66*exp(-max(0.,r2-h*h)/sq(width)-.335*abs(h))+.5*exp(-2.*r2))*(materialId==9?1.18:.82);
  }else if(type==3){
   if(d.y>.7)continue;
   #if SITE == 4
   l=4.7*exp(-1.14*length(d.xz))*(1.-smoothstep(-.04,.4,d.y));
#else
   l=2.95*exp(-1.38*length(d.xz))*(1.-smoothstep(-.17,.3,d.y));
#endif
  }else if(type==4){
   l=.37*exp(-1.24*length(d.xz)-abs(d.y)*3.);
  }else{
   l=1.4*exp(-.24*sq(d.x)-2.4*abs(d.z)-2.2*abs(d.y))+.36*exp(-.38*dot(d.xz,d.xz)-.75*abs(d.y));
  }
  sum+=texelFetch(layoutMap,ivec2(1,i),0).rgb*l;
 }
 return sum;
}
void main(){
 vec3 dpdx=dFdx(P),dpdy=dFdy(P);
 vec3 n=normalize(cross(dpdx,dpdy));
 vec3 v=normalize(view_position-P);
 float dist=distance(view_position,P);
 if(view_position.y<0. && P.y<.15)discard;
 int m=int(D.z+.5);
 if(m==13||m>=24)discard;
 if(m>=8 && m<=11 && dist<2.35+noise(gl_FragCoord.xy)*.7) discard;
#ifdef SITE
#if SITE == 4
 if(m>=8&&m<=11&&(abs(P.x)>18.7||abs(P.z)>16.1)&&dot(normalize(view_position.xz),normalize(P.xz))>.44&&length(view_position.xz)>15.)discard;
#endif
 if(m>=8&&m<=11&&length(P.xz)>12. && dot(normalize(view_position.xz),normalize(P.xz))>.74 && dist<19.)discard;
#else
 if(length(P.xz)>15. && dot(normalize(view_position.xz),normalize(P.xz))>.49 && P.y>.1)discard;
 #endif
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
  vec2 aa=clamp(fwidth(tile)*.65,.001,.08);
  vec2 joint=1.-smoothstep(vec2(.496)-aa,vec2(.496)+aa,edge);
  float gap=mix(1.,min(joint.x,joint.y),clamp(.008/max(aa.x,aa.y),0.,1.));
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
#ifdef SITE
#if SITE == 4
 if(m==9 && D.x>.95 && dot(normalize(view_position.xz),normalize(P.xz))>.35&&length(view_position.xz)>15.)discard;
 if(m==9 && length(P.xz)>17.)base*=vec3(.54,.71,.82)*(.65+.33*noise(floor(P.xz*13.)));
#endif
 if(m==4)base=vec3(.30,.30,.31)*(.88+.24*grain);
 ambient=vec3(.29,.334,.438)*(.64+.24*n.y+.34*key)+vec3(.074,.065,.062);
 if(m==6||m==7)occ=.38+.62*D.w;
 if(m==6){
  vec3 blade=texture2D(lawn,P.xz*.31).rgb;
  float patchTone=texture2D(lawn,P.xz*.052).g;
  base=(vec3(.25,.42,.155)+blade*vec3(.55,.59,.43))*(.82+.43*patchTone);
  ambient=vec3(.31,.415,.50)*(.47+.45*n.y+.37*key);
 }
 if(m==9||m==10)base*=1.32;
#if SITE == 3
 if(m==11&&D.x>.05){
  vec3 petal=D.x<.33?vec3(.69,.43,1.):D.x<.67?vec3(1.,.82,.52):vec3(.97,.52,.63);
  base=petal*(.65+.58*D.y)*(.55+.58*D.w);
  ambient+=vec3(.17,.136,.19);
 }
 if(m==9&&D.w>.92&&y<2.8)base*=vec3(.86,.88,.91);
#endif
 if(m==7)base=vec3(.29,.291,.304)*(.82+grain*.33);
 if(m==0||m==3)base=mix(base,vec3(.88,.835,.763),.29);
 if(m==3||m==14){
   vec2 tile=abs(fract(coord*vec2(.79,1.22))-.5);
   base*=1.-.18*smoothstep(.487,.499,max(tile.x,tile.y));
 }
 if(m==9)base*=vec3(1.08,1.13,1.23);
 if(m==0||m==2||m==23)occ*=.63+.37*smoothstep(0.,.88,y);
 if(m==5)ambient+=room*.41;
#endif
 vec3 light=vec3(0.);
 // Opaque roof membranes and raised metal caps above the two soffits.
 // The lower terrace can still receive light from upstairs.
 bool deck=m==4 || (m==1 && ((y>4.03 && y<4.14) || (y>7.73 && y<7.84)));
 float floorY=deck?y-.005:-100.;
#ifdef SITE
 deck=m==4;
 floorY=deck?y-.008:-100.;
 if(!deck){
#if SITE != 5
  light+=room*(.15*exp(-.33*abs(z))+.11*exp(-.37*abs(z+7.)));
  if(m==14||m==3)light+=water*.056;
#endif
 }
 light+=siteLight(P,m,floorY)+addedLight(P,n,floorY);
#else
 if(!deck){
  light+=room*.23*exp(-.66*abs(z-.28)-.43*max(0.,y-2.));
  light+=room*.27*exp(-.62*abs(z+9.6));
 }
 if(!deck || y<7.7)light+=siteLight(P,m,floorY)+addedLight(P,n,floorY);
#endif
#if SITE == 4
 if(m==4){base=vec3(.185,.212,.265)*(.66+.27*grain+.17*noise(floor(P.xz*vec2(4.,2.))));light=vec3(0.);}
 if(m==6){base*=vec3(.91,.92,.93);ambient*=.86;}
 if(m==15||m==14||m==2||m==3){
  light+=room*(.74*exp(-.27*sq(z+.51)-.046*sq(P.x+4.6))+.68*exp(-.29*sq(z-11.6)-.12*sq(P.x-11.86))+.62*exp(-.6*sq(z-.45)-.75*sq(P.x-.67)));
 }
 if(m==22){base=y>1.56&&P.x>0.&&P.x<1.?vec3(.42,.85,1.):vec3(1.,.68,.26);ambient=vec3(1.);}
 if(m==6){base=mix(base,vec3(.342,.485,.24)*(.74+.46*estateGrassNoise(floor(P.xz*vec2(165.,88.)))+.12*estateGrassNoise(floor(P.xz*21.))),1.-smoothstep(3.,15.,dist));base*=vec3(1.16,1.,.88);}
 if(m==15)light+=room*.3;
 if(m==15||m==2||m==3||m==6){
  light+=room*(.69*exp(-.49*sq(z+.7)-.075*sq(P.x+10.15))+.35*exp(-.52*sq(z-2.8)-.043*sq(P.x+5.4)));
 }
#endif
#if SITE == 4
 if(m>=8 && m<=11)light=light/(1.+.34*light);
 if(m==6&&length(P.xz)>22.)ambient*=1.-.68*smoothstep(22.,31.,length(P.xz));
#endif
#if SITE != 4
 if(m==22&&D.x>.99){base=vec3(.42,.85,1.);ambient=vec3(1.);light=vec3(0.);}
#endif
#if SITE == 5
 if(m==0){
  float id=floor(D.w+.5);
  if(id<0.){
   float t=-id-1.;
   vec2 offset=vec2(mod(t,modelColumns),floor(t/modelColumns));
   base=texture2D(modelMap,(offset+.003+.994*fract(D.xy))/modelColumns).rgb;
  }else base=vec3(floor(id/65536.),mod(floor(id/256.),256.),mod(id,256.))/255.;
  base=mix(vec3(.125,.13,.145),base,.9);
  ambient=vec3(.46,.51,.61)*(.64+.29*n.y+.42*key)+.045;
  occ=1.;
 }
#endif
#if !defined(SITE) || SITE != 5
 // Indirect contact shading is baked offline. Direct beams retain their range.
 if(m<=3||m==5||m==12||m==14||m==15||m==23){
  float contact=clamp(D.w,.5,1.);
  ambient*=contact;
  occ*=mix(.72,1.,contact);
 }
#endif
 vec3 col=base*(ambient+light)*occ;
 if(m>=16 && m<=20)col=glazing(m,n,v)+light*.139;
 if(m==1||m==12||m==23)col+=panorama(reflect(-v,n))*.21*(.35+.65*abs(n.y));
#ifdef SITE
 if(m==21){
  float f=abs(dot(n,v));
  col=panorama(reflect(-v,n))*vec3(.48,.81,.99)*(.94-.35*f)+vec3(.032,.097,.124)*f+room*(.065+.071*D.w)*f+light*.44;
 }
 if(m==1||m==12)col+=panorama(reflect(-v,n))*.09;
#if SITE == 5
 if(m==6){
  float distanceToEdge=max(abs(P.x),abs(P.z))/modelGround;
  col=mix(col,panorama(-v),smoothstep(.61,1.,distanceToEdge));
 }
#elif SITE == 4
 col=mix(col,vec3(.065,.117,.17),smoothstep(35.,86.,dist)*.53);
#else
 col=mix(col,vec3(.41,.39,.51),smoothstep(25.,60.,dist)*.37);
#endif
 if(y<-.7)col=mix(col,panorama(-v),smoothstep(.7,2.35,-y));
#else
 col=mix(col,vec3(.073,.104,.158)*twilight,smoothstep(23.,54.,dist)*.67);
#endif
 col=min(col,vec3(.72))+.28*(1.-exp(-max(vec3(0.),col-.72)*3.6));
 gl_FragColor=vec4(col+vec3(.009,.013,.019)+jitter*.018,1.);
}
