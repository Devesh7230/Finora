// Resume immediately after backgrounding, including restores from the back-forward cache.
export function visibleTimer(refresh:()=>void,ms:number) {
  let id:number|undefined;
  function resume(){
    window.clearInterval(id);
    if(document.hidden) return;
    refresh();
    id=window.setInterval(refresh,ms);
  }
  if(!document.hidden) id=window.setInterval(refresh,ms);
  document.addEventListener('visibilitychange',resume);
  window.addEventListener('pageshow',resume);
  window.addEventListener('focus',resume);
  return ()=>{
    window.clearInterval(id);
    document.removeEventListener('visibilitychange',resume);
    window.removeEventListener('pageshow',resume);
    window.removeEventListener('focus',resume);
  };
}
