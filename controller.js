// Two Rivers | original controller for the battle.training Armor ladder
// The two scoring vehicles take different flags. A runner and a guard cover the gaps.
(() => {
  const F = 65536, toAngle = 4096 / (2 * Math.PI);
  const dist = (u, v) => Math.hypot(u.x - v.x, u.y - v.y) / F;
  const delta = (a, b) => (Math.round(a - b) + 6144 & 4095) - 2048;
  const clamp = v => Math.round(Math.max(-1, Math.min(1, v)) * F);
  let W, H, rules, walk, fields, flags, roles, memory, foe;
  const tile = u => (u.y >> 16) * W + (u.x >> 16);
  const inside = (x, y) => x >= 0 && y >= 0 && x < W && y < H && walk[y*W+x];

  // Small integer costs let a bucket queue replace a heap. Each cell points downhill
  // to one of the scoring zones, including on maps with narrow bridge approaches.
  function distances(flag) {
    const d = new Int32Array(W*H).fill(1000000);
    let start=tile(flag), best=Infinity;
    for(let i=0;i<d.length;i++) if(walk[i]){
      const cost=(i%W+.5-flag.x/F)**2 + ((i/W|0)+.5-flag.y/F)**2;
      if(cost < best) {start=i;best=cost;}
    }
    const q=[[start]], steps=[-1,1,-W,W];
    d[start]=0;
    for(let t=0;t<q.length;t++) {
      const b=q[t]; if(!b) continue;
      for(let i=0;i<b.length;i++){
        const v=b[i]; if(d[v]!==t) continue;
        for(let j=0;j<4;j++){
          const k=v+steps[j];
          if(!walk[k] || (j<2 && Math.abs(v%W-k%W)>1)) continue;
          const n=t+walk[k];
          if(n>=d[k]) continue;
          d[k]=n; (q[n]||(q[n]=[])).push(k);
        }
      }
    }
    return d;
  }
  function setup(h){
    W=h.map.width; H=h.map.height; rules=h.rules;
    const spawn=h.map.spawns[1-h.side];
    foe={x:spawn[0]*F,y:spawn[1]*F};
    walk=Uint8Array.from(h.map.terrain,c=>{
      const speed=rules.terrainSpeed[c]; return speed>0?Math.round(6*F/speed):0;
    });
    flags=h.objectives; fields=flags.map(distances);
    const start=tile(h.units[0]);
    const order=flags.map((_,i)=>i).sort((a,b)=>flags[b].weight-flags[a].weight||fields[a][start]-fields[b][start]);
    const a=order[0],b=order[1]??a;
    const cars=h.units.filter(u=>u.kind==='apc').sort((u,v)=>fields[a][tile(u)]-fields[b][tile(u)]-fields[a][tile(v)]+fields[b][tile(v)]);
    roles={};memory={};
    roles[cars[0].id]=a;roles[cars[1].id]=b;
    for(const u of h.units){
      if(u.kind==='scout')roles[u.id]=order[2]??b;
      if(u.kind==='mbt')roles[u.id]=b;
      memory[u.id]={stuck:0,avoid:0,side:1,goal:roles[u.id]};
    }
  }
  function waypoint(u, goal, m){
    let v=tile(u), x=u.x/F,y=u.y/F;
    const d=fields[goal];
    let tx=v%W+.5,ty=(v/W|0)+.5;
    for(let step=0;step<5;step++){
      let next=v;
      for(const k of [v+1,v-1,v+W,v-W]){
        if(d[k]<d[next] && Math.abs(k%W-v%W)<=1) next=k;
      }
      if(v===next)break;
      const nx=next%W+.5,ny=(next/W|0)+.5;
      let clear=true;
      if(step) for(let j=1;j<=step*3+3;j++){
        const t=j/(step*3+3);
        if(!inside(Math.floor(x+(nx-x)*t),Math.floor(y+(ny-y)*t))){clear=false;break;}
      }
      if(!clear)break;
      v=next;tx=nx;ty=ny;
    }
    if(u.blocked)m.stuck++;else m.stuck=Math.max(0,m.stuck-1);
    if(m.stuck>=5){m.stuck=0;m.avoid=22;m.side*=-1;}
    return Math.atan2(ty-y,tx-x)*toAngle;
  }
  function aim(u, squad, contacts){
    const spec=rules.units[u.kind], gun=spec.gun;
    let best=Infinity, point;
    for(const c of contacts){
      if(!gun.antiAir && c.kind==='drone')continue;
      let range=dist(u,c);
      if(range*F>gun.maxRange+F)continue;
      const dt=Math.max(0,(range-.8)*F/gun.shellSpeed);
      const dx=c.x-u.x+Math.cos(c.heading/toAngle)*c.speed*dt;
      const dy=c.y-u.y+Math.sin(c.heading/toAngle)*c.speed*dt;
      const den=dx*dx+dy*dy;
      let crowded=false;
      for(const f of squad)if(f.id!==u.id&&f.kind!=='drone'){
        const fx=f.x-u.x,fy=f.y-u.y,t=(fx*dx+fy*dy)/den;
        if(t>0&&t<1 && Math.abs(fx*dy-fy*dx)<.8*F*Math.sqrt(den)){crowded=true;break;}
      }
      if(crowded) continue;
      const score=range*.46+c.hpFrac/F*6+(c.seenBy.includes(u.id)?0:4)
        +(c.kind==='drone'?-7:c.kind==='apc'?-3:0);
      if(score<best){
        best=score;
        point=[Math.round(u.x+dx),Math.round(u.y+dy)];
      }
    }
    return point;
  }
  function tick(o){
    const squad=o.units.filter(u=>u.alive);
    const units=[];
    for(const u of squad){
      const spec=rules.units[u.kind],m=memory[u.id];
      if(o.tick%25===0){
        let best=-Infinity;
        for(let k=0;k<flags.length;k++){
          const f=o.objectives[k], home=roles[u.id]===k;
          const protectedFlag=squad.some(v=>v.id!==u.id&&roles[v.id]===k&&v.kind==='apc');
          let value=flags[k].weight*4 - fields[k][tile(u)]/105 + (home?5:0);
          if(u.kind==='apc')value+=home?36:-20;
          else if(f.owner===o.side&&protectedFlag)value-=12;
          else if(f.owner===1-o.side||f.state==='contested')value+=5;
          if(m.goal===k)value+=3;
          if(value>best){best=value;m.goal=k;}
        }
      }
      const f=flags[m.goal], far=dist(u,f)>f.radius/F*.68;
      const shot=aim(u,squad,o.contacts);
      const threat=o.incoming.find(s=>s.ticks<43&&dist(u,s)<3.4);
      let face=far?waypoint(u,m.goal,m):Math.atan2(foe.y-u.y,foe.x-u.x)*toAngle;
      let drive=far?1:0;
      if(!far&&shot)face=Math.atan2(shot[1]-u.y,shot[0]-u.x)*toAngle;
      if(threat){
        face=Math.atan2(u.y-threat.y,u.x-threat.x)*toAngle;
        drive=1;
      }
      if(m.avoid>0){
        face+=m.side*615;drive=m.avoid>14?-.65:.75;m.avoid--;
      }
      const angle=delta(face,u.heading);
      if(Math.abs(angle)>430&&drive>0)drive=Math.abs(angle)>750?0:.34;
      if(far&&dist(u,f)<f.radius/F+.5)drive*=.59;
      const ord={id:u.id};
      if(o.canMove){
        ord.steer=clamp(angle/spec.turnRate);
        ord.throttle=clamp(drive);
      }
      if(shot){
        ord.aimAt=shot;
        const aimAngle=Math.atan2(shot[1]-u.y,shot[0]-u.x)*toAngle;
        const tolerance=spec.gun.aimTolerance+(u.kind==='scout'?spec.turnRate:spec.turretRate);
        if(!u.reload&&u.ammo!==0&&Math.abs(delta(aimAngle,u.turret))<tolerance)ord.fire=shot;
      }
      else ord.aimAt=[foe.x,foe.y];
      units.push(ord);
    }
    return {units};
  }
  globalThis.controller={draft:()=>['apc','apc','mbt','scout'],hello:setup,tick};
})();
