(() => {
  'use strict';
  window.createFooterTrail=host=>{
    if(!host)return;
    const tiles=document.createDocumentFragment();
    for(let i=0;i<16*6;i++)tiles.append(document.createElement('span'));
    host.append(tiles);
  };
})();
