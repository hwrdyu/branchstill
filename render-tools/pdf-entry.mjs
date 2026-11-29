import {jsPDF} from 'jspdf';
import {svg2pdf} from 'svg2pdf.js';
export async function pdfFile(svg, width, height) {
  const scale=Math.min(.75,14000/Math.max(width,height));
  const w=width*scale, h=height*scale;
  const pdf=new jsPDF({orientation:w>h?'landscape':'portrait',unit:'pt',format:[w,h],compress:true,putOnlyUsedFonts:true,floatPrecision:8});
  await svg2pdf(svg,pdf,{x:0,y:0,width:w,height:h});
  return pdf.output('blob');
}

export async function pagePdf(png, width, height) {
  const scale = Math.min(.75, 14000 / Math.max(width, height));
  const w = width * scale, h = height * scale;
  const pdf = new jsPDF({orientation:w > h ? 'landscape' : 'portrait', unit:'pt', format:[w,h], compress:true});
  pdf.addImage(new Uint8Array(await png.arrayBuffer()), 'PNG', 0, 0, w, h, undefined, 'FAST');
  return pdf.output('blob');
}
