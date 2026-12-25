'use strict';
// All decoders run in this disposable worker. Only local file bytes go to them.
const formats='glb gltf skp obj fbx dae 3ds stl ply off dxf 3mf blend ifc step stp iges igs brep'.split(' ');
const ext=s=>s.toLowerCase().split('.').pop(),base=s=>s.replace(/\\/g,'/').split('/').pop();
const MAX=96*1024*1024,limit=420000;
const note=text=>postMessage({text});
function stop(msg){throw new Error(msg)}
const sizes='Слишком большая модель. Оставьте внешнюю оболочку и уменьшите детализацию до 420 тысяч треугольников.';
async function gather(files){
 if(files.reduce((n,f)=>n+f.size,0)>MAX)stop('За один раз можно открыть до 96 МБ.');
 const list=[];let total=0;
 function admit(name,size){
  if(!name||name.endsWith('/')||name.startsWith('__MACOSX')||base(name).startsWith('.'))return false;
  if(!formats.includes(ext(name))&&!['bin','mtl','png','jpeg','jpg','webp','bmp','gif','tga','zip'].includes(ext(name)))return false;
  if((total+=size)>MAX||list.length>=512)stop('Предел распаковки — 96 МБ и 512 файлов.');
  return true
 }
 for(const file of files){
  const bytes=new Uint8Array(await file.arrayBuffer());
  if(ext(file.name)==='zip'){
   importScripts('fflate.js');
   const unpacked=fflate.unzipSync(bytes,{filter:f=>admit(f.name,f.originalSize)});
   for(const [name,data] of Object.entries(unpacked))list.push({name,bytes:data})
  }else if(admit(file.name,file.size))list.push({name:file.name,bytes})
 }
 const models=list.filter(f=>formats.includes(ext(f.name)));
 if(!models.length)stop('Нужна 3D-модель. Из Revit экспортируйте IFC, из AutoCAD — 3D DXF или STEP. Для других программ подойдёт GLB.');
 if(models.length>1)stop('Откройте один объект вместе с его материалами. Сейчас выбрано моделей — '+models.length+'.');
 return [models[0],...list.filter(f=>f!==models[0])]
}
const parts=[],bitmaps=new Map();let triangleCount=0,vertexCount=0;
function add(points,indices,color,matrix,uv,texture){
 if(!indices?.length||!points?.length)return;
 if((triangleCount+=indices.length/3)>limit||(vertexCount+=points.length/3)>3*limit)stop(sizes);
 if(points.length%3||indices.length%3||indices.some(i=>i<0||i>=points.length/3||!Number.isInteger(i)))stop('Повреждена сетка модели.');
 parts.push({points,indices,color,matrix,uv,texture})
}
const identity=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];
function product(a,b){
 const c=Array(16).fill(0);
 for(let r=0;r<16;r+=4)for(let j=0;j<4;j++)for(let k=0;k<4;k++)c[r+j]+=a[r+k]*b[k*4+j];
 return c
}
async function readIfc(bytes){
 importScripts('web-ifc-api-iife.js');
 const api=new WebIFC.IfcAPI();
 api.SetWasmPath(new URL('.',location.href).href,true);
 await api.Init();
 const model=api.OpenModel(bytes,{COORDINATE_TO_ORIGIN:true,CIRCLE_SEGMENTS:10});
 try{
  api.StreamAllMeshes(model,item=>{
   for(let i=0;i<item.geometries.size();i++){
    const piece=item.geometries.get(i),geom=api.GetGeometry(model,piece.geometryExpressID);
    const v=api.GetVertexArray(geom.GetVertexData(),geom.GetVertexDataSize()),idx=api.GetIndexArray(geom.GetIndexData(),geom.GetIndexDataSize()).slice();
    const p=new Float32Array(v.length/2),c=piece.color,t=piece.flatTransformation;
    for(let j=0;j<v.length;j+=6)p.set(v.subarray(j,j+3),j/2);
    geom.delete();
    add(p,idx,[c.x,c.y,c.z],Array.from(t,(_,j)=>t[j%4*4+(j>>2)]))
   }
  })
 }finally{api.CloseModel(model)}
}
async function readCAD(bytes,type){
 importScripts('occt-import-js.js');const api=await occtimportjs();
 const method=type==='brep'?'ReadBrepFile':type.startsWith('i')?'ReadIgesFile':'ReadStepFile';
 const result=api[method](bytes,{linearUnit:'meter',linearDeflectionType:'bounding_box_ratio',linearDeflection:.002,angularDeflection:.5});
 if(!result.success)stop('Не удалось построить поверхности CAD. Попробуйте STEP с твёрдыми телами.');
 for(const m of result.meshes)add(m.attributes.position.array,m.index.array,m.color,identity)
}
async function readGeneral(files,type){
 if(type==='blend'&&files[0].bytes[7]===49)stop('Эта версия Blender требует экспорта. Выберите «Файл → Экспорт → glTF 2.0» и формат GLB.');
 if(type==='skp'){
  importScripts('skp-decoder.js');
  const obj=skpDecoder.SkpFile.fromBuffer(files[0].bytes);
  files[0]={name:'sketchup.glb',bytes:skpDecoder.toGLB(obj.buildScene({textures:true}),{textures:true})}
 }
 importScripts('assimpjs.js');const api=await assimpjs();
 const list=new api.FileList(),paths=new Set();
 for(const {name,bytes} of files){
  for(const alias of [base(name),name])if(!paths.has(alias)&&!alias.split('/').includes('..')){
   paths.add(alias);list.AddFile(alias,bytes)
  }
 }
 const result=api.ConvertFileList(list,'assjson');
 if((!result.IsSuccess()||!result.FileCount())&&type==='blend')stop('В Blender выберите «Файл → Экспорт → glTF 2.0» и формат GLB.');
 if(!result.IsSuccess()||!result.FileCount())stop('Не удалось прочитать '+type.toUpperCase()+'. Выберите также связанные файлы или сохраните объект как GLB.');
 const json=result.GetFile(0).GetContent();
 if(json.byteLength>240*1024*1024)stop(sizes);
 const data=JSON.parse(new TextDecoder().decode(json));note('Собираю поверхности и материалы…');
 function walk(node,parent){
  const matrix=product(parent,node.transformation||identity);
  for(const key of node.meshes||[]){
   const m=data.meshes[key],props=data.materials?.[m.materialindex]?.properties||[];
   const color=props.find(e=>e.key==='$clr.base'||e.key==='$clr.diffuse')?.value;
   const texture=props.find(e=>e.key==='$tex.file'&&[1,12].includes(e.semantic))?.value;
   const faces=[];
   for(const f of m.faces||[])for(let i=2;i<f.length;i++)faces.push(f[0],f[i-1],f[i]);
   add(m.vertices,faces,color,matrix,m.texturecoords?.[0],texture);
   if(texture&&!bitmaps.has(texture)&&bitmaps.size<25){
    const embedded=texture[0]==='*'?data.textures?.[Number(texture.slice(1))]:null;
    let bytes;
    if(embedded?.data&&!embedded.height){
     const str=atob(embedded.data);bytes=new Uint8Array(str.length);
     for(let i=0;i<str.length;i++)bytes[i]=str.charCodeAt(i)
    }else bytes=files.find(f=>base(f.name).toLowerCase()===base(texture).toLowerCase())?.bytes;
    if(bytes)bitmaps.set(texture,new Blob([bytes]))
   }
  }
  for(const child of node.children||[])walk(child,matrix)
 }
 if(data.rootnode)walk(data.rootnode,identity)
}
async function atlas(){
 const slots=new Map(),cols=Math.ceil(Math.sqrt(bitmaps.size));
 if(!cols||typeof OffscreenCanvas==='undefined')return {slots,cols:1};
 const size=2048,canvas=new OffscreenCanvas(size,size),ctx=canvas.getContext('2d');
 for(const [name,bytes] of bitmaps){
  try{
   const img=await createImageBitmap(bytes),j=slots.size,w=size/cols;
   ctx.drawImage(img,(j%cols)*w,Math.floor(j/cols)*w,w,w);img.close();slots.set(name,j)
  }catch{}
 }
 return {slots,cols,image:await canvas.convertToBlob({type:'image/jpeg',quality:.92})}
}
function packed(c){
 const channel=i=>Math.round(Math.min(1,Math.max(0,c?.[i]??.78))*255);
 return 65536*channel(0)+256*channel(1)+channel(2)
}
async function merge(file){
 if(!triangleCount)stop('В модели нет треугольных поверхностей. Для освещения нужен объёмный объект, плоский чертёж не подходит.');
 const {slots,cols,image}=await atlas();
 const points=new Float64Array(3*vertexCount),attr=new Float32Array(4*vertexCount),indices=new Uint32Array(3*triangleCount);
 const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
 let offset=0,k=0,missing=false;
 for(const {points:v,indices:idx,color,matrix:m,uv,texture} of parts){
  const tile=slots.get(texture),paint=packed(color);
  if(texture&&(tile===undefined||!uv))missing=true;
  for(let j=0;j<v.length;j+=3){
   const x=v[j],y=v[j+1],z=v[j+2],i=offset+j/3;
   for(let l=0;l<3;l++){
    const r=l*4,w=m[r]*x+m[r+1]*y+m[r+2]*z+m[r+3];
    if(!Number.isFinite(w))stop('В файле повреждены координаты.');
    points[3*i+l]=w;min[l]=Math.min(min[l],w);max[l]=Math.max(max[l],w)
   }
   if(tile!==undefined&&uv){
    attr[4*i]=uv[2*j/3];attr[4*i+1]=1-uv[2*j/3+1];attr[4*i+3]=-1-tile
   }else attr[4*i+3]=paint
  }
  for(const q of idx)indices[k++]=q+offset;
  offset+=v.length/3
 }
 const dims=max.map((hi,j)=>hi-min[j]);
 if(!(Math.max(...dims)>1e-10))stop('Модель не имеет размеров.');
 for(let i=0;i<points.length;i++)points[i]-=min[i%3]+dims[i%3]/2;
 const model={points,attr,indices,image,cols,missing,dims,name:base(file.name),triangles:triangleCount};
 postMessage({model},[points.buffer,attr.buffer,indices.buffer])
}
self.onmessage=async e=>{
 try{
  const files=await gather(e.data),file=files[0],type=ext(file.name);
  note('Читаю '+type.toUpperCase()+' · '+base(file.name));
  if(type==='ifc')await readIfc(file.bytes);
  else if(['step','stp','iges','igs','brep'].includes(type))await readCAD(file.bytes,type);
  else await readGeneral(files,type);
  await merge(file)
 }catch(err){postMessage({error:err?.message?.match(/[А-Яа-я]/)?err.message:'Не удалось прочитать файл. Экспортируйте модель в GLB с материалами и попробуйте ещё раз.'})}
};
