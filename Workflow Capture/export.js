import {makePdf,makeRaster} from './scene.js';
import {pageSvg} from './website.js';

async function makeFile(j,fmt){
  if(fmt==='pdf' && j.view.website){const {pagePdf}=await import('./vendor/pdf-export.js');return pagePdf(await j.files.png,j.drawing.width,j.drawing.height);}
  if(fmt==='svg' && j.view.website)return pageSvg(await j.files.png,j.view.w,j.view.h);
  if(fmt==='pdf')return makePdf(j.drawing);
  if(fmt==='png')return (await makeRaster(j.drawing,j.scale,j.controller.signal)).blob;
  if(fmt!=='jpeg')throw Error('Unknown export format.');
  const png=await file(j,'png');
  const image=await createImageBitmap(png);
  try{const canvas=new OffscreenCanvas(image.width,image.height);canvas.getContext('2d',{alpha:false}).drawImage(image,0,0);return canvas.convertToBlob({type:'image/jpeg',quality:.98});}finally{image.close();}
}
export function file(j,fmt){
  return j.files[fmt] ||= makeFile(j,fmt).catch(e=>{delete j.files[fmt];throw e;});
}
