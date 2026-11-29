/** Runs in the selected builder frame. Only node and edge subtrees may leave it. */
export async function extractGraph(sourceOrigin, builderOrigin, fitRequested = false) {
  if (location.origin !== sourceOrigin && location.origin !== builderOrigin) return null;
  let restoreProjection;
  try {
    const nodeSel='.vue-flow__node,.react-flow__node';
    const edgeSel='.vue-flow__edge-path,.react-flow__edge-path';
    const roots=[...document.querySelectorAll('.vue-flow,.react-flow')].filter(root=>{
      const b=root.getBoundingClientRect();return b.width>20 && b.height>20 && root.querySelector(nodeSel);
    });
    if(!roots.length) return null;
    if(roots.length!==1) throw Error('Multiple workflow diagrams are open. Open one workflow in the builder.');
    const root=roots[0],layer=root.querySelector('.vue-flow__transformationpane,.react-flow__viewport');
    if(!layer) throw Error('The workflow drawing layer could not be identified.');
    const blocked='.vue-flow__panel,.react-flow__panel,.vue-flow__minimap,.react-flow__minimap,.vue-flow__controls,.react-flow__controls,[role="tooltip"],[id$="-plus-button"],#add-node,[data-id="add-new-trigger"],[data-source="add-new-trigger"]';
    const placeholder=el=>el.matches(blocked)||el.matches(nodeSel)&&
      (el.id.endsWith('add-new-trigger')||!!el.querySelector('#add-new-trigger')) ||
      el.matches('.vue-flow__edge,.react-flow__edge') && /add-new-trigger/.test([el.id,el.dataset.id,el.getAttribute('aria-label')].join(' '));
    const highLevel=root.getAttribute('aria-label')==='Workflow tree'||location.hostname==='client-app-automation-workflows.leadconnectorhq.com';
    const read=value=>value?.__v_isRef ? value.value : value;
    // Vue Flow exposes its full graph on the component. getNodes/getEdges can
    // be viewport-filtered, whereas nodes/edges contain the full inventory.
    function storeFor(component) {
      const store=component?.exposed;
      return store && read(store.vueFlowRef)===root && Array.isArray(read(store.nodes)) &&
        Array.isArray(read(store.edges)) ? store : null;
    }
    function findStore() {
      for(let vm=root.__vueParentComponent;vm;vm=vm.parent){
        const store=storeFor(vm);
        if(store)return store;
      }
      // Production Vue builds can omit DOM component pointers. Follow mounted
      // vnodes from this app root, including Fragment and Suspense children.
      let host=root;
      while(host && !host._vnode)host=host.parentElement;
      const pending=[host?._vnode], seen=new Set();
      while(pending.length){
        const vnode=pending.pop();
        if(!vnode||typeof vnode!=='object'||seen.has(vnode))continue;
        seen.add(vnode);
        const store=storeFor(vnode.component);
        if(store)return store;
        if(vnode.component?.subTree)pending.push(vnode.component.subTree);
        if(vnode.suspense?.activeBranch)pending.push(vnode.suspense.activeBranch);
        if(Array.isArray(vnode.children))for(const child of vnode.children)pending.push(child);
      }
      return null;
    }
    const store=root.matches('.vue-flow')?findStore():null;
    const fitButton=[...root.querySelectorAll('button')].find(b=>
      [b.title,b.getAttribute('aria-label'),b.getAttribute('data-tooltip')].some(v=>v?.trim().toLowerCase()==='fit to screen'));
    const partial='The builder has drawn only part of this workflow.';
    const fitHelp=()=>fitButton && !fitRequested ? {needsFit:true,message:partial+' Fit the canvas once to load the remaining branches.'} :
      {error:'The complete workflow could not be verified. Expand its branches and use Fit to Screen, then capture again.'};
    const rendered=()=>[...layer.querySelectorAll(nodeSel)].filter(n=>!placeholder(n)&&n.getClientRects().length&&getComputedStyle(n).visibility!=='hidden');
    const edgeOwners=()=>[...layer.querySelectorAll('.vue-flow__edge,.react-flow__edge')].filter(e=>!placeholder(e)&&e.querySelector(edgeSel));
    const nodeId=n=>n.dataset.id||n.getAttribute('data-nodeid');
    const edgeId=e=>e.dataset.id||e.querySelector(edgeSel)?.id;
    function inventoryMatches(){
      if(!store)return false;
      const modelNodes=read(store.nodes).filter(n=>n.id!=='add-new-trigger');
      const modelEdges=read(store.edges).filter(e=>e.source!=='add-new-trigger'&&e.target!=='add-new-trigger');
      const ids=new Set(rendered().map(nodeId)), links=new Set(edgeOwners().map(edgeId));
      return ids.size===modelNodes.length&&links.size===modelEdges.length&&modelNodes.every(n=>ids.has(n.id))&&modelEdges.every(e=>links.has(e.id));
    }
    if(store && !inventoryMatches() && read(store.onlyRenderVisibleElements)===true){
      const flag=store.onlyRenderVisibleElements;
      const assign=value=>{if(flag?.__v_isRef)flag.value=value;else store.onlyRenderVisibleElements=value;};
      restoreProjection=()=>assign(true);
      assign(false); // Mount offscreen cards at their real coordinates. Keep pan and zoom.
      for(let i=0;i<45 && !inventoryMatches();i++)await new Promise(r=>setTimeout(r,40));
    }
    if(highLevel && !inventoryMatches() && !fitRequested)return fitHelp();
    if(fitRequested){
      if(!fitButton)return fitHelp();
      fitButton.click();
      // Fit animates and lazy branches render in successive frames. Require a
      // stable set of IDs and geometry before measuring the fitted drawing.
      let previous='', stable=0;
      for(let i=0;i<50 && stable<4;i++){
        await new Promise(r=>setTimeout(r,100));
        const stamp=getComputedStyle(layer).transform+'|'+rendered().map(n=>nodeId(n)+':'+n.offsetHeight).join(',')+'|'+edgeOwners().map(edgeId).join(',');
        stable=i>=5 && stamp===previous ? stable+1 : 0;
        previous=stamp;
      }
      if(stable<4)return fitHelp();
    }
    if(store && !inventoryMatches())return fitHelp();
    const allNodes=[...layer.querySelectorAll(nodeSel)];
    const nodes=rendered();
    if(!nodes.length) throw Error('No visible workflow steps were found.');
    const minimap=root.querySelectorAll('.vue-flow__minimap-node,.react-flow__minimap-node');
    if(minimap.length>allNodes.length)throw Error('Some workflow steps are unloaded. Use Fit to Screen once to load the branches, then capture again.');
    const edges=[...layer.querySelectorAll(edgeSel)].filter(e=>{
      const owner=e.closest('.vue-flow__edge,.react-flow__edge');return !owner||!placeholder(owner);
    });
    if(highLevel) {
      const ids=new Set(nodes.map(nodeId)), outgoing=new Set(), incoming=new Set();
      for(const owner of edgeOwners()){
        const pair=owner.getAttribute('aria-label')?.match(/^Edge from (.+) to (.+)$/);
        const edge=store && read(store.edges).find(e=>e.id===edgeId(owner));
        const source=edge?.source||owner.dataset.source||pair?.[1], target=edge?.target||owner.dataset.target||pair?.[2];
        if(!ids.has(source)||!ids.has(target))return fitHelp();
        outgoing.add(source);incoming.add(target);
      }
      // HighLevel gives every completed branch an explicit END card. Its
      // minimap is also virtualized and can agree with a partial viewport.
      if(!nodes.some(n=>n.matches('.vue-flow__node-end')) ||
        nodes.some(n=>(!n.matches('.vue-flow__node-end')&&!outgoing.has(nodeId(n))) ||
          (!store&&!n.matches('.vue-flow__node-trigger')&&!incoming.has(nodeId(n)))))return fitHelp();
      if(!store){
        const box=root.getBoundingClientRect();
        if(nodes.some(n=>{const r=n.getBoundingClientRect();return r.left<box.left-2 || r.right>box.right+2 || r.top<box.top-2 || r.bottom>box.bottom+2;}))return fitHelp();
      }
    }
    const labels=[...layer.querySelectorAll('.vue-flow__edge-labels > *,.react-flow__edgelabel-renderer > *')];
    const bounds=[...nodes,...edges,...labels].map(e=>e.getBoundingClientRect()).filter(r=>r.width||r.height);
    const origin=layer.getBoundingClientRect();
    const measured=nodes.find(n=>n.offsetWidth>8);
    const scale=measured?measured.getBoundingClientRect().width/measured.offsetWidth:0;
    if(!(scale>0 && Number.isFinite(scale))) throw Error('The workflow geometry is unavailable.');
    const pad=16;
    const left=Math.floor((Math.min(...bounds.map(r=>r.left))-origin.left)/scale)-pad;
    const top=Math.floor((Math.min(...bounds.map(r=>r.top))-origin.top)/scale)-pad;
    const width=Math.ceil((Math.max(...bounds.map(r=>r.right))-origin.left)/scale)-left+pad;
    const height=Math.ceil((Math.max(...bounds.map(r=>r.bottom))-origin.top)/scale)-top+pad;
    const whole=new Set([...nodes,...labels]);
    for(const edge of edges)whole.add(edge.closest('.vue-flow__edge,.react-flow__edge')||edge);
    // Markers, arrowheads, gradients, and symbols are part of the graph drawing.
    for(const def of layer.querySelectorAll('svg defs'))whole.add(def);
    const ancestors=new Set();
    for(const el of whole)for(let p=el.parentElement;p&&p!==layer;p=p.parentElement)ancestors.add(p);
    const svgNS='http://www.w3.org/2000/svg';
    const safeSvg=new Set('svg g path rect circle ellipse line polyline polygon text tspan defs marker symbol use linearGradient radialGradient stop clipPath mask pattern filter feGaussianBlur feOffset feMerge feMergeNode feColorMatrix feFlood feComposite image'.split(' '));
    const safeAttrs=new Set('id d x y x1 y1 x2 y2 cx cy r rx ry width height points viewBox preserveAspectRatio transform pathLength markerWidth markerHeight markerUnits orient refX refY gradientUnits gradientTransform spreadMethod offset stop-color stop-opacity patternUnits patternContentUnits patternTransform clipPathUnits maskUnits maskContentUnits fill-rule clip-rule vector-effect text-anchor dominant-baseline dx dy stdDeviation in in2 result operator values type flood-color flood-opacity'.split(' '));
    const referenced=new Set(),copied=new Set();
    function localCss(v) {
      return v.replace(/url\((["']?)([^)]*?)\1\)/gi,(_,q,u)=>{
        if(u.startsWith('data:image/'))return 'url("'+u+'")';
        try{const dest=new URL(u,location.href);
          if(dest.hash&&dest.href.split('#')[0]===location.href.split('#')[0]){
            const id=decodeURIComponent(dest.hash.slice(1));referenced.add(id);return 'url("#'+CSS.escape(id)+'")';
          }
        }catch{}
        return 'none';
      });
    }
    // Copy layout and drawing properties in groups. Computed style also exposes
    // hundreds of unrelated browser controls and theme variables on every card.
    const paintProps = (
      'display position top left right bottom z-index box-sizing width height min-width min-height max-width max-height '+
      'margin padding border border-radius border-collapse border-spacing outline box-shadow opacity visibility overflow overflow-x overflow-y '+
      'background-color background-image background-size background-position background-repeat background-clip background-origin '+
      'transform transform-origin translate rotate scale transform-box vertical-align float clear writing-mode direction '+
      'flex flex-basis flex-grow flex-shrink flex-direction flex-wrap order align-items align-self align-content justify-items justify-content justify-self gap '+
      'grid-template-columns grid-template-rows grid-auto-flow grid-auto-rows grid-auto-columns grid-column grid-row '+
      'color font-family font-size font-weight font-style font-stretch font-variant line-height letter-spacing word-spacing '+
      'white-space text-align text-transform text-decoration text-indent text-overflow overflow-wrap word-break text-wrap tab-size '+
      'object-fit object-position aspect-ratio clip-path mask-image filter isolation mix-blend-mode '+
      'fill fill-opacity fill-rule stroke stroke-opacity stroke-width stroke-dasharray stroke-dashoffset stroke-linecap stroke-linejoin stroke-miterlimit '+
      'marker-start marker-mid marker-end stop-color stop-opacity flood-color flood-opacity vector-effect clip-rule dominant-baseline text-anchor '+
      'paint-order shape-rendering color-interpolation-filters d x y cx cy r rx ry'
    ).split(' ');
    function styles(el,copy,pseudo,computed) {
      const css=computed||getComputedStyle(el,pseudo);
      for(const prop of paintProps){
        const value=css.getPropertyValue(prop);
        if(value) copy.style.setProperty(prop,value.includes('url(')?localCss(value):value);
      }
      // The shorthand can be empty for cards with a differently colored side.
      for(const side of ['top','right','bottom','left']) copy.style.setProperty('border-'+side,css.getPropertyValue('border-'+side));
    }
    function inlineImage(el){
      try {
        const canvas=document.createElement('canvas');
        canvas.width=el.naturalWidth||el.width;canvas.height=el.naturalHeight||el.height;
        if(!canvas.width||!canvas.height||canvas.width*canvas.height>16000000)return null;
        canvas.getContext('2d').drawImage(el,0,0);return canvas.toDataURL();
      }catch{return null;}
    }
    function copyEl(el,deep) {
      if(placeholder(el)||/^(script|style|iframe|video|audio|object|embed|input|textarea|select|link|base)$/i.test(el.localName))return null;
      const isSvg=el.namespaceURI===svgNS;
      if(isSvg&&!safeSvg.has(el.localName))return null;
      let copy;
      if(isSvg){
        copy=document.createElementNS(svgNS,el.localName);
        for(const a of el.attributes)if(safeAttrs.has(a.name))copy.setAttribute(a.name,a.value);
        if(el.localName==='use'){
          const ref=el.getAttribute('href')||el.getAttribute('xlink:href');
          if(ref?.startsWith('#')){copy.setAttribute('href',ref);referenced.add(ref.slice(1));}
        }
      }else if(el.localName==='img'||el.localName==='canvas'){
        copy=document.createElement('img');const data=inlineImage(el);if(data)copy.src=data;else copy.alt=el.alt||'';
      }else{
        // Static elements only: no live buttons, event handlers, links or app code.
        copy=document.createElement('div');
      }
      if(el.id){copy.id=el.id;copied.add(el.id);}
      styles(el,copy);
      function pseudo(which){
        if(isSvg)return;
        const computed=getComputedStyle(el,which),c=computed.content;
        if(!c||c==='none'||c==='normal'||!/^["']/.test(c))return;
        const item=document.createElement('span');styles(el,item,which,computed);item.textContent=c.slice(1,-1);copy.append(item);
      }
      if(deep)pseudo('::before');
      for(const n of el.childNodes){
        if(n.nodeType===3){if(deep)copy.append(document.createTextNode(n.textContent));continue;}
        if(n.nodeType!==1)continue;
        if(deep||whole.has(n)||ancestors.has(n)){
          const child=copyEl(n,deep||whole.has(n));if(child)copy.append(child);
        }
      }
      if(deep)pseudo('::after');
      return copy;
    }
    const graph=copyEl(layer,false);
    Object.assign(graph.style,{position:'absolute',left:-left+'px',top:-top+'px',right:'auto',bottom:'auto',margin:'0',transform:'none',translate:'none',rotate:'none',scale:'none',transformOrigin:'0 0',overflow:'visible',background:'transparent'});
    const extra=document.createElementNS(svgNS,'svg');extra.setAttribute('width','0');extra.setAttribute('height','0');extra.style.position='absolute';
    const defs=document.createElementNS(svgNS,'defs');extra.append(defs);
    for(const id of referenced){
      if(copied.has(id))continue;
      const el=document.getElementById(id);if(el?.namespaceURI!==svgNS)continue;
      const child=copyEl(el,true);if(child)defs.append(child);
    }
    const html=extra.outerHTML+graph.outerHTML;
    if(html.length>46000000)throw Error('The diagram exceeds the local export size limit.');
    return {html,width,height,count:nodes.length,edges:edges.length};
  } catch (error) { return {error:error.message}; }
  finally { restoreProjection?.(); }
}
