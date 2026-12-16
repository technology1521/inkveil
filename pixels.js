/* Limit allocations before decoding and inspect the exact PNG offered for download. */
(function(root,init){
  'use strict'
  if(typeof module==='object' && module.exports) module.exports=init()
  else root.Pixels=init()
})(globalThis,function(){
  'use strict'
  const bytes=32*1024*1024, axis=8192, pixels=16777216
  const check=(w,h)=>{
    if(!w || !h) throw Error('invalid')
    if(w>axis || h>axis || w*h>pixels) throw Error('large')
    return [w,h]
  }
  const name=(v,p)=>String.fromCharCode(v[p],v[p+1],v[p+2],v[p+3])
  const png=v=>[137,80,78,71,13,10,26,10].every((n,i)=>v[i]===n)
  function inspect(v){
    if(v.byteLength>bytes) throw Error('large')
    if(v.byteLength<24) throw Error('invalid')
    const data=new DataView(v.buffer,v.byteOffset,v.byteLength)
    if(png(v) && name(v,12)==='IHDR'){
      const size=check(data.getUint32(16),data.getUint32(20))
      for(let i=8;i+12<=v.length;){
        const k=name(v,i+4)
        if(k==='acTL') throw Error('animated')
        if(k==='IDAT') return {mime:'image/png',size}
        i+=12+data.getUint32(i)
      }
    }
    if(name(v,0)==='RIFF' && name(v,8)==='WEBP' && v.length>=30){
      const k=name(v,12)
      let size
      if(k==='VP8X'){
        if(v[20]&2) throw Error('animated')
        const u24=i=>v[i]+v[i+1]*256+v[i+2]*65536
        size=check(u24(24)+1,u24(27)+1)
      }
      if(k==='VP8L' && v[20]===47){
        const bits=data.getUint32(21,true)
        size=check((bits&16383)+1,((bits>>>14)&16383)+1)
      }
      if(k==='VP8 ') size=check(data.getUint16(26,true)&16383,data.getUint16(28,true)&16383)
      if(size) return {mime:'image/webp',size}
    }
    if(v[0]===255 && v[1]===216){
      let i=2
      while(i+4<v.length && v[i]===255){
        while(v[i]===255)i++
        const marker=v[i++]
        if(marker===217 || marker===218 || i+2>v.length) break
        const n=data.getUint16(i)
        if(n<2 || i+n>v.length) break
        if(n>=8 && [192,193,194].includes(marker)) return {
          mime:'image/jpeg',size:check(data.getUint16(i+5),data.getUint16(i+3))}
        i+=n
      }
    }
    throw Error('invalid')
  }
  async function decode(file){
    if(file.size>bytes) throw Error('large')
    const data=new Uint8Array(await file.arrayBuffer())
    const {mime,size:[w,h]}=inspect(data)
    const image=await createImageBitmap(new Blob([data],{type:mime}),{imageOrientation:'from-image'})
    if(!(image.width===w && image.height===h || image.width===h && image.height===w)){
      image.close()
      throw Error('invalid')
    }
    return image
  }
  // This accepts only a freshly encoded, true-color canvas PNG. No source
  // chunks are ever copied. Keep the essential image chunks and nothing else.
  function minimal(v,W,H){
    const data=new DataView(v.buffer,v.byteOffset,v.byteLength)
    if(!png(v)) throw Error('export')
    const out=[v.slice(0,8)]
    let content=false
    for(let i=8;i+12<=v.length;){
      const k=name(v,i+4),size=data.getUint32(i),next=i+12+size
      if(next>v.length) break
      if(i===8 && (k!=='IHDR' || size!==13 || data.getUint32(16)!==W || data.getUint32(20)!==H ||
          ![2,6].includes(v[25]))) throw Error('export')
      if(k==='IHDR' && i!==8) throw Error('export')
      if(k==='IDAT') content=true
      if(['IHDR','IDAT','IEND'].includes(k)) out.push(v.slice(i,next))
      if(k==='IEND' && !size && content) return new Blob(out,{type:'image/png'})
      i=next
    }
    throw Error('export')
  }
  function verify(ctx,marks){
    const W=ctx.canvas.width,H=ctx.canvas.height
    const masks=marks.filter(m=>m.type==='mask').sort((a,b)=>a.x-b.x)
    for(const {x,y,x2,y2} of masks){
      if(![x,y,x2,y2].every(Number.isInteger) || x<0 || y<0 || x2>W || y2>H || x>=x2 || y>=y2) throw Error('verify')
    }
    let total=0
    // Merge overlaps as we walk each scanline. Bound readback to 128 rows.
    for(let top=0;top<H;top+=128){
      const bottom=Math.min(top+128,H)
      const band=masks.filter(m=>m.y<bottom && m.y2>top)
      if(!band.length) continue
      const {data}=ctx.getImageData(0,top,W,bottom-top)
      for(let y=top;y<bottom;y++){
        let last=0
        for(const m of band){
          if(y<m.y || y>=m.y2 || last>=m.x2) continue
          const start=Math.max(m.x,last)
          total+=m.x2-start
          const end=((y-top)*W+m.x2)*4
          for(let i=((y-top)*W+start)*4;i<end;i+=4){
            if(data[i]!==20 || data[i+1]!==21 || data[i+2]!==27 || data[i+3]!==255) throw Error('verify')
          }
          last=m.x2
        }
      }
    }
    return total
  }
  async function review(source,marks,proof,paint){
    const W=source.width,H=source.height
    const canvas=document.createElement('canvas')
    canvas.width=W;canvas.height=H
    const ctx=canvas.getContext('2d')
    paint(ctx,source,marks)
    const raw=await new Promise(done=>canvas.toBlob(done,'image/png'))
    canvas.width=canvas.height=1
    if(!raw) throw Error('export')
    const file=minimal(new Uint8Array(await raw.arrayBuffer()),W,H)
    const decoded=await createImageBitmap(file)
    try{
      if(decoded.width!==W || decoded.height!==H) throw Error('verify')
      proof.width=W;proof.height=H
      const view=proof.getContext('2d',{willReadFrequently:true})
      view.drawImage(decoded,0,0)
      return {file,covered:verify(view,marks)}
    } finally{decoded.close()}
  }
  return Object.freeze({bytes,axis,pixels,inspect,decode,minimal,verify,review})
})
