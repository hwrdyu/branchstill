import {createContext, destroyContext, domToForeignObjectSvg} from 'modern-screenshot';

// Runs in Chrome's isolated world, only after a click in the selected tab.
const snapshots = new Map();
globalThis.branchstillChunk = (id, offset, release) => {
  if (release) {snapshots.delete(id);return true;}
  return snapshots.get(id)?.slice(offset,offset+2097152);
};
globalThis.branchstillReadPage = async function (requestedScale, id) {
  let context;
  try {
    const root = document.documentElement;
    const body = document.body;
    if (!body || !(root instanceof HTMLHtmlElement)) throw Error('Open an HTML website page to use this capture.');
    const width = Math.max(root.clientWidth, root.scrollWidth, body.scrollWidth);
    const height = Math.max(root.clientHeight, root.scrollHeight, body.scrollHeight);
    if (![1,2,4].includes(requestedScale)) throw Error('Select a valid resolution.');
    const scale = Math.min(requestedScale, Math.sqrt(80000000/(width*height)),32767/Math.max(width,height));
    const pixelWidth=Math.max(1,Math.floor(width*scale)), pixelHeight=Math.max(1,Math.floor(height*scale));
    if (height <= innerHeight + 2) {
      for (const el of document.elementsFromPoint(root.clientWidth / 2, root.clientHeight / 2)) {
        if (el !== root && el.clientHeight > root.clientHeight / 2 && el.scrollHeight > el.clientHeight + 10 && /auto|scroll/.test(getComputedStyle(el).overflowY)) {
          throw Error('This site scrolls inside a separate panel. Branchstill cannot capture the entire panel as a website page.');
        }
      }
    }
    let missing = 0;
    const origins = new Set();
    const embedded = [...document.querySelectorAll('iframe,object,embed,video')].some(el => el.getBoundingClientRect().height > 0);
    context = await createContext(root, {
      width, height, timeout: 5000, features: {copyScrollbar:false},
      style: {width:root.getBoundingClientRect().width+'px',overflow:'visible', boxSizing:'border-box'},
      filter(node) {
        return !(node instanceof Element && (node.matches('head,script,noscript,picture>source,iframe[id^="__SANDBOX__"]') || node.parentElement?.closest('object,video')));
      },
      fetch: {async placeholderImage(img,rawUrl) {
        try {
          const url=new URL(rawUrl,document.baseURI);
          if (/^https?:$/.test(url.protocol)) {
            const data=await chrome.runtime.sendMessage({target:'image',jobId:id,url:url.href});
            if(data) return data;
            if(url.origin!==location.origin) origins.add(url.origin+'/*');
          }
        } catch {}
        missing++;
        return 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
      }},
      onCloneEachNode(node,original) {
        if (!(node instanceof Element)) return;
        if(original instanceof HTMLElement && original!==root){
          const typed=original.computedStyleMap();
          for(const side of ['margin-left','margin-right']){
            if(typed.get(side)?.toString()==='auto')node.style.setProperty(side,'auto','important');
          }
        }
        if(original instanceof HTMLImageElement && node instanceof HTMLImageElement){
          const lazy=original.dataset.src || original.dataset.lazySrc || original.dataset.original;
          const src=original.currentSrc || original.getAttribute('src');
          const selected=lazy && (!src || /^data:/.test(src) || original.naturalWidth<=2) ? lazy : src || lazy;
          if(selected)node.src=new URL(selected,document.baseURI).href;
          node.removeAttribute('srcset');node.removeAttribute('sizes');node.loading='eager';
        }
        if(original instanceof HTMLVideoElement && node instanceof HTMLImageElement && original.videoWidth && original.readyState>=2){
          const ratio=Math.min(1,1920/original.videoWidth,1080/original.videoHeight);
          const frame=document.createElement('canvas');
          frame.width=Math.max(1,Math.round(original.videoWidth*ratio));
          frame.height=Math.max(1,Math.round(original.videoHeight*ratio));
          try{
            frame.getContext('2d').drawImage(original,0,0,frame.width,frame.height);
            node.src=frame.toDataURL('image/jpeg',.94);
          }catch{ /* Cross-origin videos retain the poster when the site provides one. */ }
        }
        if (node.dataset?.branchstillEmbed && (!node.style.display || node.style.display === 'inline')) node.style.display = 'inline-block';
        if (node.style?.contentVisibility === 'auto') node.style.contentVisibility = 'visible';
        if (node.matches('input[type=password]')) node.removeAttribute('value');
        for (const name of node.getAttributeNames()) {
          if (/^on/i.test(name)) node.removeAttribute(name);
        }
      }
    });
    const svg = await domToForeignObjectSvg(context);
    svg.setAttribute('width', pixelWidth);
    svg.setAttribute('height', pixelHeight);
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    svg.setAttribute('preserveAspectRatio','none');
    const markup = new XMLSerializer().serializeToString(svg);
    snapshots.set(id,markup);
    setTimeout(()=>snapshots.delete(id),300000);
    return {width,height,scale,pixelWidth,pixelHeight,length:markup.length,embedded,missing,origins:[...origins]};
  } catch (error) {
    return {error:error.message};
  } finally {
    if (context) destroyContext(context);
  }
};
