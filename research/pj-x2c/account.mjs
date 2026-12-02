// Isolated finite canonical D accounting; not a production carrier.
const key = JSON.stringify;
const atom = (sort, value) => [sort,value];
const D = (a,b) => ["D",a,b];
const tag = t => atom("Tag",t);
const role = (t,a,b) => D(tag(t),D(a,b));
const nat = (i,mode) => mode === "I" || i === 0 ? atom("Nat",i) : D(tag("N"),nat(i-1,mode));
const natValue = t => t[0] === "Nat" ? t[1] : 1+natValue(t[2]);
const ordered = xs => [...xs].sort();
function closure(terms) {
  const ds = new Set(), atoms = new Set();
  function visit(t) {
    if(t[0] !== "D") {atoms.add(key(t)); return;}
    if(ds.has(key(t))) return;
    ds.add(key(t)); visit(t[1]); visit(t[2]);
  }
  for(const t of terms) visit(t);
  return {ds:ordered(ds),atoms:ordered(atoms)};
}
export function encode(values, ids, mode, k, profile, incoming=false) {
  const header = {root:"R",owner:"A",size:values.length};
  const members = values.map((value,i)=>k===3?{i,value,o:ids[i]}:{i,value});
  const used = k===3 ? ordered(ids) : [];
  const refs = incoming ? [{q:"q",o:"o0"}] : [];
  if(incoming && k!==3) throw Error("OUT_OF_SCOPE");
  const model = {header,members,used,refs,mode,k,profile};
  if(profile==="explicit") model.stored=derive(model).ds;
  return model;
}
function derive(m) {
  const A=atom("Owner",m.header.owner), roles=[];
  for(const {i,value,o} of m.members) {
    const p=role("pos",A,nat(i,m.mode));
    roles.push(p);
    if(m.k===3) {
      roles.push(role("occ",p,atom("Occ",o)),role("bind",atom("Occ",o),atom("Value",value)));
    } else roles.push(role("bind",p,atom("Value",value)));
  }
  for(const {q,o} of m.refs) roles.push(role("ref",atom("Ref",q),atom("Occ",o)));
  return {roles:ordered(new Set(roles.map(key))),...closure(roles)};
}
const roleType = t => t[0]==="D" && t[1][0]==="Tag" && ["pos","occ","bind","ref"].includes(t[1][1]) && t[2][0]==="D" ? t[1][1] : null;
export function observe(m) {
  // Explicit observations are decoded from persisted D rows; virtual rows are denoted on demand.
  const raw=m.profile==="explicit"?m.stored:derive(m).ds;
  const terms=raw.map(x=>JSON.parse(x));
  const roles=terms.filter(t=>roleType(t));
  const values=Array(m.header.size), ids=m.k===3?Array(m.header.size):null;
  const byLeft=(kind,left)=>roles.filter(t=>roleType(t)===kind&&key(t[2][1])===key(left));
  for(const p of roles.filter(t=>roleType(t)==="pos")) {
    if(p[2][1][0]!=="Owner"||p[2][1][1]!==m.header.owner) throw Error("owner");
    const i=natValue(p[2][2]);
    if(i<0||i>=values.length||Object.hasOwn(values,i)) throw Error("position");
    let left=p;
    if(m.k===3) {
      const o=byLeft("occ",p);
      if(o.length!==1||o[0][2][2][0]!=="Occ") throw Error("occ");
      left=o[0][2][2]; ids[i]=left[1];
    }
    const b=byLeft("bind",left);
    if(b.length!==1||b[0][2][2][0]!=="Value") throw Error("bind");
    values[i]=b[0][2][2][1];
  }
  if(Object.keys(values).length!==values.length) throw Error("incomplete");
  const ref=roles.filter(t=>roleType(t)==="ref").map(t=>[t[2][1][1],t[2][2][1]]);
  const c=closure(terms);
  const atoms=ordered(new Set([...c.atoms,key(atom("Root",m.header.root)),key(atom("Owner",m.header.owner))]));
  const atomCounts={};
  for(const a of atoms){const s=JSON.parse(a)[0];atomCounts[s]=(atomCounts[s]??0)+1;}
  const physical=m.profile==="explicit"?[...raw]:[];
  return {values,ids,ref,used:[...m.used],roles:ordered(roles.map(key)),raw:[...raw],atoms,atomCounts,physical,
    rows:{header:1,members:m.members.length,used:m.used.length,refs:m.refs.length,D:physical.length},
    Pmat:1+m.members.length+m.used.length+m.refs.length+physical.length,totalU:"UNKNOWN"};
}
export function delta(before,after,field) {
  const a=new Set(before[field]),b=new Set(after[field]);
  const born=ordered([...b].filter(x=>!a.has(x))),dead=ordered([...a].filter(x=>!b.has(x)));
  return {born,dead,net:born.length-dead.length};
}
export function immutableBinding(m,occ) {
  return observe(m).roles.find(s=>{const t=JSON.parse(s);return roleType(t)==="bind"&&key(t[2][1])===key(atom("Occ",occ));});
}
