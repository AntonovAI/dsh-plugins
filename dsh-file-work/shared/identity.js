export function identityOf(stat) {
 return {dev:String(stat.dev),ino:String(stat.ino),mode:String(stat.mode),size:String(stat.size),mtimeNs:String(stat.mtimeNs),ctimeNs:String(stat.ctimeNs)};
}
export function sameIdentity(a,b) { return Object.keys(a).every(key=>a[key]===b[key]) && Object.keys(a).length===Object.keys(b).length; }
