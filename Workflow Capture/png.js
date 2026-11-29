// Encode in horizontal bands so a tall workflow doesn't need one giant browser canvas.
const table=Uint32Array.from({length:256},(_,n)=>{
  for(let i=0;i<8;i++) n=(n>>>1)^((n&1)?0xedb88320:0);
  return n>>>0;
});
const int32=n=>Uint8Array.of(n>>>24,n>>>16,n>>>8,n);
function chunk(name,data) {
  const tag=new TextEncoder().encode(name);
  let crc=0xffffffff;
  for(const bytes of [tag,data]) for(const b of bytes) crc=table[(crc^b)&255]^(crc>>>8);
  return [int32(data.length),tag,data,int32(crc^0xffffffff)];
}
export async function renderPng({rect,factor,grab,progress,signal}) {
  const width=rect.w*factor,height=rect.h*factor;
  if (width*height>180_000_000 || width>120000 || height>120000)
    throw Error('This export exceeds 180 megapixels or 120,000 pixels on one side. Choose a lower image resolution or save as SVG.');
  const tileW=Math.max(1,Math.floor(2400/factor));
  const bandH=Math.max(1,Math.floor(Math.min(1600,8_000_000/width)/factor));
  const total=Math.ceil(rect.w/tileW)*Math.ceil(rect.h/bandH);
  const parts=[Uint8Array.of(137,80,78,71,13,10,26,10),
    ...chunk('IHDR',Uint8Array.of(...int32(width),...int32(height),8,6,0,0,0))];
  const zip=new CompressionStream('deflate');
  const writer=zip.writable.getWriter();
  const drain=zip.readable.pipeTo(new WritableStream({write(bytes){parts.push(...chunk('IDAT',bytes));}}));
  let count=0;
  try {
    for (let y=0;y<rect.h;y+=bandH) {
      const h=Math.min(bandH,rect.h-y),rowBytes=width*4+1;
      const rows=new Uint8Array(rowBytes*h*factor);
      for(let x=0;x<rect.w;x+=tileW) {
        signal.throwIfAborted();
        const w=Math.min(tileW,rect.w-x);
        progress(++count,total);
        const bitmap=await grab(rect.x+x,rect.y+y,w,h,factor);
        try {
          if(bitmap.width!==w*factor || bitmap.height!==h*factor)
            throw Error('Chrome changed the render dimensions. Retry with a lower image resolution.');
          const tile=new OffscreenCanvas(bitmap.width,bitmap.height);
          const ctx=tile.getContext('2d',{willReadFrequently:true});
          ctx.drawImage(bitmap,0,0);
          const pixels=ctx.getImageData(0,0,bitmap.width,bitmap.height).data,stride=bitmap.width*4;
          for(let j=0;j<bitmap.height;j++)
            rows.set(pixels.subarray(j*stride,(j+1)*stride),j*rowBytes+1+x*factor*4);
          tile.width=1;tile.height=1;
        } finally { bitmap.close(); }
      }
      await writer.write(rows);
    }
    signal.throwIfAborted();
    await writer.close(); await drain;
  } catch(error) {
    await Promise.allSettled([writer.abort(error),drain]);
    throw error;
  }
  parts.push(...chunk('IEND',new Uint8Array()));
  return {blob:new Blob(parts,{type:'image/png'}),width,height};
}
