// Decode the page snapshot strictly as an image. Page HTML never enters the panel DOM.
export async function pagePng(snapshot, signal) {
  const image = new Image();
  image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(snapshot.markup);
  await image.decode();
  signal.throwIfAborted();
  const canvas = new OffscreenCanvas(snapshot.pixelWidth, snapshot.pixelHeight);
  const context = canvas.getContext('2d', {alpha:false});
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.convertToBlob({type:'image/png'});
}

export async function pageSvg(png, width, height) {
  const reader = new FileReader();
  const data = await new Promise((resolve,reject) => {
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(png);
  });
  return new Blob([`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><image width="${width}" height="${height}" href="${data}"/></svg>`], {type:'image/svg+xml'});
}
