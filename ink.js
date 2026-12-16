/* All coordinates use source pixels. Mask ends are exclusive. */
(function(root,init){
  'use strict'
  if(typeof module==='object' && module.exports) module.exports=init()
  else root.Ink=init()
})(globalThis,function(){
  'use strict'
  const limit=100, black='#14151b', accent='#eb3821'
  const clamp=(n,min,max)=>Math.max(min,Math.min(max,n))
  const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
  const point=(p,W,H)=>({x:clamp(Math.round(p.x),0,W-1),y:clamp(Math.round(p.y),0,H-1)})
  const radius=(W,H)=>clamp(Math.round(Math.min(W,H)*.039),6,150)
  const line=(W,H)=>clamp(Math.round(Math.min(W,H)/95),2,54)
  function create(type,a,b,W,H){
    if(type==='mask'){
      const x=clamp(Math.floor(Math.min(a.x,b.x)),0,W-1)
      const y=clamp(Math.floor(Math.min(a.y,b.y)),0,H-1)
      const x2=clamp(Math.ceil(Math.max(a.x,b.x)),x+1,W)
      const y2=clamp(Math.ceil(Math.max(a.y,b.y)),y+1,H)
      return {type,x,y,x2,y2}
    }
    if(type==='step') return {type,...point(b,W,H),r:radius(W,H)}
    const q=point(b,W,H)
    return {type,...point(a,W,H),x2:q.x,y2:q.y}
  }
  function move(m,dx,dy,W,H){
    const right=m.type==='mask'?W:W-1, bottom=m.type==='mask'?H:H-1
    const X=m.x2??m.x,Y=m.y2??m.y
    dx=clamp(Math.round(dx),-Math.min(m.x,X),right-Math.max(m.x,X))
    dy=clamp(Math.round(dy),-Math.min(m.y,Y),bottom-Math.max(m.y,Y))
    const next={...m,x:m.x+dx,y:m.y+dy}
    if(m.type!=='step') {next.x2=X+dx;next.y2=Y+dy}
    return next
  }
  // Leave room outside the requested edge, with the other axis centered.
  // Scroll containers clamp the result at the first and last image pixels.
  function edgeScroll(m,edge,zoom,width,height){
    const x=edge==='left'?m.x*zoom-width*.3:edge==='right'?m.x2*zoom-width*.7:
      (m.x+m.x2)*zoom/2-width/2
    const y=edge==='top'?m.y*zoom-height*.3:edge==='bottom'?m.y2*zoom-height*.7:
      (m.y+m.y2)*zoom/2-height/2
    return {x,y}
  }
  function handles(m,W,H){
    if(m.type==='step') return [{x:m.x+(m.x+m.r<W?m.r:-m.r),y:m.y}]
    const {x,y,x2,y2}=m
    if(m.type==='arrow') return [{x,y},{x:x2,y:y2}]
    return [{x,y},{x:x2,y},{x:x2,y:y2},{x,y:y2}]
  }
  function resize(m,index,q,W,H){
    if(m.type==='step') return {...m,r:clamp(Math.round(dist(m,q)),4,Math.max(6,Math.ceil(Math.min(W,H)/2)))}
    if(m.type==='arrow'){
      const p=point(q,W,H)
      return index===0?{...m,...p}:{...m,x2:p.x,y2:p.y}
    }
    const fixed=handles(m,W,H)[(index+2)%4]
    return create('mask',fixed,q,W,H)
  }
  function hit(m,p,space,W,H){
    if(m.type==='mask') return p.x>=m.x && p.x<m.x2 && p.y>=m.y && p.y<m.y2
    if(m.type==='step') return dist(m,p)<=m.r+space
    const dx=m.x2-m.x,dy=m.y2-m.y
    const t=clamp(((p.x-m.x)*dx+(p.y-m.y)*dy)/(dx*dx+dy*dy||1),0,1)
    return dist(p,{x:m.x+dx*t,y:m.y+dy*t})<=space+line(W,H)*(t>.7?1.7:.65)
  }
  function pick(marks,p,space,W,H){
    for(const type of ['mask','step','arrow']){
      for(let i=marks.length-1;i>=0;i--) if(marks[i].type===type && hit(marks[i],p,space,W,H)) return i
    }
    return -1
  }
  function history(marks=[]){
    let current=marks, past=[], future=[]
    return {
      get marks(){return current},
      get canUndo(){return !!past.length},
      get canRedo(){return !!future.length},
      set(next){
        if(next.length>limit) throw Error('limit')
        if(JSON.stringify(current)===JSON.stringify(next)) return
        past.push(current)
        if(past.length>limit) past.shift()
        current=next
        future=[]
      },
      undo(){if(past.length){future.push(current);current=past.pop()}},
      redo(){if(future.length){past.push(current);current=future.pop()}}
    }
  }
  function arrow(ctx,m,width){
    const dx=m.x2-m.x,dy=m.y2-m.y
    const length=Math.hypot(dx,dy)
    if(!length) return
    width=Math.min(length/3,width)
    const head=Math.min(length*.75,width*3.5)
    ctx.save()
    ctx.translate(m.x,m.y)
    ctx.rotate(Math.atan2(dy,dx))
    ctx.beginPath()
    ctx.moveTo(0,-width/2)
    ctx.lineTo(length-head,-width/2)
    ctx.lineTo(length-head,-head*.55)
    ctx.lineTo(length,0)
    ctx.lineTo(length-head,head*.55)
    ctx.lineTo(length-head,width/2)
    ctx.lineTo(0,width/2)
    ctx.closePath()
    ctx.lineJoin='round'
    ctx.strokeStyle='white'
    ctx.lineWidth=Math.max(1,width*.75)
    ctx.stroke()
    ctx.fillStyle=accent
    ctx.fill()
    ctx.restore()
  }
  function step(ctx,m,n){
    ctx.save()
    ctx.beginPath()
    ctx.arc(m.x,m.y,m.r,0,2*Math.PI)
    ctx.lineWidth=Math.max(1,m.r*.28)
    ctx.strokeStyle='white'
    ctx.stroke()
    ctx.fillStyle=accent
    ctx.fill()
    ctx.fillStyle='white'
    ctx.textAlign='center'
    ctx.textBaseline='middle'
    ctx.font='bold '+Math.max(3,Math.round(m.r*(n<10?1.23:n<100?1:.78)))+'px Arial, sans-serif'
    ctx.fillText(String(n),m.x,m.y+m.r*.055)
    ctx.restore()
  }
  function paint(ctx,source,marks){
    const W=source.width,H=source.height
    ctx.save()
    ctx.resetTransform()
    ctx.globalCompositeOperation='source-over'
    ctx.globalAlpha=1
    ctx.fillStyle='#fff'
    ctx.fillRect(0,0,W,H)
    ctx.drawImage(source,0,0)
    for(const m of marks) if(m.type==='arrow') arrow(ctx,m,line(W,H))
    let n=0
    for(const m of marks) if(m.type==='step') step(ctx,m,++n)
    // Redactions are always opaque and drawn last, even after later edits.
    ctx.fillStyle=black
    for(const m of marks) if(m.type==='mask') ctx.fillRect(m.x,m.y,m.x2-m.x,m.y2-m.y)
    ctx.restore()
  }
  return Object.freeze({limit,black,accent,clamp,dist,create,move,edgeScroll,resize,handles,pick,history,paint})
})
