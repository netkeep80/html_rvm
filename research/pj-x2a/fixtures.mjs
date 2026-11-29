// Frozen transcription of #57/7263967580 + #57/7264085059.
// Plain fixture data; no oracle or candidate dependencies.
const N=id=>["N",id], P=id=>["P",id];
const key=value=>({kind:"key",value}), index=value=>({kind:"index",value}), role=value=>({kind:"role",value});
const node=(id,kind,payload=null)=>({id,kind,payload});
const rel=(id,owner,label,target)=>({id,owner,label,bound:target!==null,target});
const F=(nodes,relations,roots,retired=[])=>({$mo:"np-state/1",nodes,relations,roots,used:{N:nodes.map(n=>n.id),P:[...relations.map(p=>p.id),...retired]}});
const json=(op,path,value)=>({api:"json",action:{op,path,...(op==="remove"?{}:{value})},status:"OK"});
const core=(op,args)=>({api:"core",action:{op,...args},status:"OK"});
const at=(...actions)=>({api:"atomic",action:actions.map(a=>a.action),status:"OK"});
const fail=(step,status,diagnostic)=>({...step,status,diagnostic});
const set=(id,payload)=>core("setNode",{id,kind:"number",payload});
const rebind=(id,target)=>core("rebindRelation",{id,target:target&&{sort:target[0],id:target[1]}});
const relabel=(id,label)=>core("relabelRelation",{id,label});
const del=id=>core("deleteRelation",{id});
const create=(id,owner,label,target)=>core("createRelation",{id,owner:{sort:owner[0],id:owner[1]},label,target:target&&{sort:target[0],id:target[1]}});
const reassert=(id,freshId)=>core("reassert",{id,freshId});
const roots=(...ids)=>core("setRoots",{roots:ids.map(id=>({sort:"N",id}))});
const J=(id,value,steps)=>({id,group:"ET",value,steps});
const S=(id,state,steps)=>({id,group:"EF",state,steps});
const ary=()=>node("a","array"), x=()=>node("x","number",1), y=()=>node("y","number",1);
const member=(id="p",i=0,target=N("x"))=>rel(id,N("a"),index(i),target);
const pair=alias=>F([node("a","object"),node("b","object"),x(),y()],[rel("pa",N("a"),key("v"),N("x")),rel("pb",N("b"),key("v"),N(alias?"x":"y"))],[N("a"),N("b")]);
const temp=()=>create("f",N("a"),role("temp"),N("x"));
export const main=[
 J("A01",{A:[[1,2],[1,2]],B:[[1,2],[1,2]]},[json("replace",["A",0,1],9)]),
 J("A02",[null,7],[json("replace",[1],7),json("replace",[1],8),set("N$4",8)]),
 S("A02b",F([ary(),x(),y()],[member()],[N("a")]),[rebind("p",N("x")),rebind("p",N("y")),rebind("p",null),rebind("p",N("y"))]),
 J("A03",[1,1],[json("add",[0],3),json("remove",[0]),json("add",[0],3),json("remove",[0]),at(relabel("P$1",index(1)),relabel("P$2",index(0)))]),
 S("A03b",F([ary(),x(),y()],[member("p0"),member("p1",1,N("y")),rel("q",P("p0"),role("ref"),P("p1"))],[N("a")]),[at(relabel("p0",index(1)),relabel("p1",index(0))),rebind("p0",N("y"))]),
 S("A04",pair(true),[set("x",9),rebind("pb",N("y")),set("x",8),fail({...json("replace",["v"],2),root:"a"},"THROW","JSON_NOT_CANONICAL_TREE")]),
 S("A05",F([ary(),x()],[member(),rel("q",P("p"),role("ref"),P("p"))],[N("a")]),[rebind("p",P("q")),rebind("q",P("q")),rebind("p",N("x")),create("dup",N("a"),index(0),N("x")),del("dup")]),
 S("A05b",F([ary()],[member("p",0,N("a"))],[N("a")]),[rebind("p",null)]),
 J("A06",{"0":[1],"":[2],"/":[3],"~":[4]},[json("replace",["0",0],5),json("replace",["",0],6),json("replace",["/",0],7),json("replace",["~",0],8),fail(json("replace",[0,0],9),"THROW","JSON_PATH_TYPE")]),
 S("A06b",F([node("a","object"),node("b","object"),x(),y()],[rel("pa",N("a"),key("0"),N("x")),rel("pb",N("b"),key("0"),N("y"))],[N("a"),N("b")]),[set("x",2),roots("b","a")]),
 S("A07",F([ary(),x()],[member(),rel("q",N("a"),role("ref"),P("p"))],[N("a")]),[
 fail(del("p"),"REJECT","RELATION_REFERENCED"),fail(reassert("p","f"),"REJECT","RELATION_REFERENCED"),fail(rebind("missing",N("x")),"REJECT","MISSING_RELATION"),
 fail(at(temp(),del("p")),"REJECT","RELATION_REFERENCED"),temp(),del("f"),fail(temp(),"REJECT","NO_RESURRECTION"),del("q"),reassert("p","g"),fail(rebind("p",N("x")),"REJECT","MISSING_RELATION")]),
 S("A07b-retired",F([ary(),x()],[member()],[N("a")],["f"]),[fail(temp(),"REJECT","NO_RESURRECTION")]),
 S("A07b-fresh",F([ary(),x()],[member()],[N("a")]),[temp()]),
 J("A07c",[1],[fail(json("add",[3],2),"THROW","JSON_INDEX_RANGE"),json("add",[1],2)])
];
export const auxiliary=[{...S("A04b",pair(false),[set("x",9)]),group:"AUX"}];
