// The four masks are in native 1536 × 1024 photo coordinates.
// Project preview only. No controller traffic or photometric calculation.
function lightingPreview(photo, canvas) {
  const w=1536,h=1024, c=canvas.getContext('2d',{alpha:false,willReadFrequently:true});
  const regions=[
    'M180 677 L180 525 L237 455 L283 455 L282 425 L351 328 L527 343 L625 257 L1343 340 L1343 369 L1139 429 L1142 503 L1385 519 L1385 545 L1182 566 L1182 671 L1398 698 L1536 715 L1536 741 L724 756 L493 718 L421 693 Z',
    'M0 0 H726 L645 101 L486 338 L337 362 L155 520 L194 681 L386 656 L415 701 L315 764 L208 1024 H0 Z M477 703 L697 686 L1060 1024 H636 L477 731 Z M1196 574 H1367 V696 H1196 Z M1360 375 L1536 340 V719 L1384 706 Z',
    'M386 681 L483 681 L518 705 L482 743 L654 1024 H210 L214 807 L310 785 L302 709 Z',
    'M740 751 L1536 730 V1024 H1219 Z'
  ];
  let src,frame,group,dirty=0, latest;
  function prepare(){
    canvas.width=w;canvas.height=h;
    group=new Uint8Array(w*h);
    regions.forEach((path,i)=>{
      c.fillStyle='rgb('+((i+1)*50)+',0,0)';
      c.fill(new Path2D(path));
    });
    let mask=c.getImageData(0,0,w,h).data;
    c.drawImage(photo,0,0,w,h);
    src=c.getImageData(0,0,w,h).data;
    frame=c.getImageData(0,0,w,h);
    for(let i=0,k=0;i<w*h;i++,k+=4){
      const region=Math.round(mask[k]/50);
      if(!region)continue;
      if(region!==4 && src[k+2]>src[k]*1.18)continue;
      group[i]=region;
    }
    draw();
  }
  function draw(){
    dirty=0;
    if(!latest||!src)return;
    const dest=frame.data;
    // Preserve ambient blue-hour shadows while changing reflected light.
    const lut=[null,...latest.map((amount,id)=>{
      const f=amount/100, a=Math.pow(f,.68);
      return [0,1,2].map(ch=>{
        const table=new Uint8ClampedArray(256);
        const floor=[.085,.15,.27][ch];
        for(let j=0;j<256;j++){
          const v=(floor+(1-floor)*a)*j;
          table[j]= v + (id===3?0:Math.max(0,f-.7)*(ch===0?0:ch===1?.055:.16)*j);
        }
        return table;
      });
    })];
    for(let i=0,k=0;i<group.length;i++,k+=4){
      const f=lut[group[i]];
      if(!f)continue;
      dest[k]=f[0][src[k]];dest[k+1]=f[1][src[k+1]];dest[k+2]=f[2][src[k+2]];
    }
    c.putImageData(frame,0,0);
    canvas.style.visibility='visible';
  }
  if(photo.naturalWidth)prepare();else photo.addEventListener('load',prepare,{once:true});
  return values=>{latest=values;if(!dirty)dirty=requestAnimationFrame(draw)};
}
