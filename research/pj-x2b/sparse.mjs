// Isolated X2b witness; frozen protocol #57/7353688204, not R0 runtime.
const nat = n => Number.isSafeInteger(n) && n >= 0;
const scalar = v => v === null || v === 0 || v === 1 || v === 7;
const num = id => Number(id.slice(1));
const idOf = (id, prefix) => typeof id === 'string' &&
  new RegExp('^' + prefix + '[1-9][0-9]*$').test(id) && Number.isSafeInteger(num(id));
const requireState = condition => { if (!condition) throw Error('SPARSE_CODEC_INVALID'); };
const byIndex = (a,b) => a[0]-b[0];
const byId = (a,b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0;

export class SparseCarrier {
  constructor(container, profile, size) {
    requireState(typeof container === 'string' && container.length > 0 &&
      (profile === 'S0' || profile === 'S1') && nat(size));
    Object.assign(this,{container,profile,size,serial:0,members:new Map(),coords:new Map(),refs:new Map(),used:new Set()});
  }
  fresh(prefix) {
    if (!Number.isSafeInteger(this.serial+1)) throw Error('SERIAL_EXHAUSTED');
    const id=prefix+ ++this.serial; this.used.add(id); return id;
  }
  inRange(i) { return nat(i) && i<this.size; }
  query(i) {
    if (!this.inRange(i)) return ['OOB'];
    const m=this.members.get(i);
    if (!m) return ['ABSENT'];
    if (!m.bound) return ['UNBOUND'];
    return m.value===null ? ['BOUND_NULL'] : ['BOUND',m.value];
  }
  coordinate(i) {
    if (!this.inRange(i)) return 'OOB';
    if (this.profile==='S0') return [this.container,i];
    if (!this.coords.has(i)) this.coords.set(i,this.fresh('c'));
    return this.coords.get(i);
  }
  ref(i) {
    if (!this.inRange(i)) return 'OOB';
    if (this.profile==='S0') return 'OUT_OF_SCOPE';
    // X1 allocates the ref before coordinate when the coordinate is absent.
    const q=this.fresh('q'); this.refs.set(q,this.coordinate(i)); return q;
  }
  bind(i,value) {
    if (!this.inRange(i)) return 'OOB';
    if (!scalar(value)) return 'INVALID_VALUE';
    let m=this.members.get(i);
    if (!m) { m={id:this.fresh('o')}; this.members.set(i,m); }
    m.bound=true; m.value=value===0 ? 0 : value; return m.id;
  }
  unbind(i) {
    const m=this.members.get(i); if (!m) return 'ABSENT';
    m.bound=false; delete m.value; return m.id;
  }
  remove(i) { return this.members.delete(i); }
  release(q) { return this.refs.delete(q); }
  shrink(n) {
    if (!nat(n)) return 'INVALID_SIZE';
    for (const i of this.members.keys()) if (i>=n) return 'REJECT';
    for (const [i,c] of this.coords) if (i>=n) {
      for (const target of this.refs.values()) if (target===c) return 'REJECT';
    }
    for (const i of this.coords.keys()) if (i>=n) this.coords.delete(i);
    this.size=n; return 'OK';
  }
  strictV() {
    if (this.members.size!==this.size) throw Error('SPARSE_OR_UNBOUND');
    for (const m of this.members.values()) if (!m.bound) throw Error('SPARSE_OR_UNBOUND');
    return [...this.members].sort(byIndex).map(([,m])=>m.value);
  }
  records() { return 1+this.members.size+this.coords.size+this.refs.size+this.used.size; }
  metrics() {
    return {L:this.members.size,Cdom:this.size,Cacq:this.coords.size,refs:this.refs.size,
      used:this.used.size,serial:this.serial,Pmat:this.records()};
  }
}

export function encode(s) {
  return JSON.stringify({version:1,container:s.container,profile:s.profile,size:s.size,
    members:[...s.members].sort(byIndex).map(([i,m])=>m.bound?[i,m.id,true,m.value]:[i,m.id,false]),
    coords:[...s.coords].sort(byIndex),refs:[...s.refs].sort(byId),
    used:[...s.used].sort((a,b)=>num(a)-num(b)),serial:s.serial});
}

export function decode(raw) {
  requireState(typeof raw==='string');
  let g;
  try { g=JSON.parse(raw); } catch { throw Error('SPARSE_CODEC_INVALID'); }
  requireState(g && typeof g==='object' && !Array.isArray(g) && g.version===1);
  requireState(Array.isArray(g.members) && Array.isArray(g.coords) && Array.isArray(g.refs) &&
    Array.isArray(g.used) && nat(g.serial) && g.used.length===g.serial);
  const s=new SparseCarrier(g.container,g.profile,g.size);
  for (const [i,id] of g.used.entries()) {
    requireState(idOf(id,'[coq]') && num(id)===i+1 &&
      (s.profile==='S1' || idOf(id,'o')));
    s.used.add(id);
  }
  s.serial=g.serial;
  const live=new Set();
  function take(id,prefix) {
    requireState(idOf(id,prefix) && s.used.has(id) && !live.has(id)); live.add(id);
  }
  for (const row of g.members) {
    requireState(Array.isArray(row) && (row.length===3 || row.length===4));
    const [i,id,bound,value]=row;
    requireState(s.inRange(i) && !s.members.has(i) && typeof bound==='boolean' &&
      (bound ? row.length===4 && scalar(value) : row.length===3));
    take(id,'o'); s.members.set(i,bound?{id,bound,value}:{id,bound});
  }
  requireState(s.profile==='S1' || (g.coords.length===0 && g.refs.length===0));
  const liveCoords=new Set();
  for (const row of g.coords) {
    requireState(Array.isArray(row) && row.length===2);
    const [i,id]=row;
    requireState(s.inRange(i) && !s.coords.has(i)); take(id,'c');
    s.coords.set(i,id); liveCoords.add(id);
  }
  for (const row of g.refs) {
    requireState(Array.isArray(row) && row.length===2);
    const [q,c]=row; requireState(liveCoords.has(c)); take(q,'q'); s.refs.set(q,c);
  }
  // Reject duplicate raw keys, unknown fields, alternate ordering/spelling/whitespace.
  requireState(encode(s)===raw);
  return s;
}
