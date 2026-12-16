'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const P=require('../pixels.js')
const mask=(x,y,x2,y2)=>({type:'mask',x,y,x2,y2})
function context(width,height){
  const data=Buffer.alloc(width*height*4,Buffer.from([20,21,27,255]))
  return {data,canvas:{width,height},getImageData(x,y,w,h){
    assert(h<=128)
    return {data:data.subarray(y*width*4,(y+h)*width*4)}
  }}
}
test('verification counts the union of overlapping masks across scanline bands',()=>{
  const c=context(50,333)
  assert.equal(P.verify(c,[]),0)
  const masks=[mask(10,10,25,330),mask(0,20,20,100),mask(12,70,20,300)]
  assert.equal(P.verify(c,masks),15*320+10*80)
  c.data[0]=0
  assert.equal(P.verify(c,masks),5600)
})
test('one altered color channel or one transparent pixel stops export',()=>{
  for(const i of [0,1,2,3]){
    const c=context(7,130)
    c.data[(129*7+6)*4+i]--
    assert.throws(()=>P.verify(c,[mask(0,0,7,130)]),/verify/)
  }
  for(const bad of [mask(-1,0,1,1),mask(1,1,1,1),mask(.5,2,3,4),mask(0,0,3,10)])
    assert.throws(()=>P.verify(context(4,4),[bad]),/verify/)
})
// Minimal synthetic header records for the limits checked before decode.
// Actual images and PNG CRCs are exercised by tests/browser.cjs.
function chunk(type,data){
  const out=Buffer.alloc(12+data.length)
  out.writeUInt32BE(data.length);out.write(type,4);data.copy(out,8)
  return out
}
function fakePNG(w,h,...ancillary){
  const dimensions=Buffer.alloc(13)
  dimensions.writeUInt32BE(w);dimensions.writeUInt32BE(h,4);dimensions[8]=8;dimensions[9]=6
  return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',dimensions),...ancillary,
    chunk('IDAT',Buffer.from('pixels')),chunk('IEND',Buffer.alloc(0))])
}
test('reject invalid images, oversized dimensions and animation before decode',()=>{
  assert.deepEqual(P.inspect(fakePNG(4096,4096)).size,[4096,4096])
  for(const [w,h] of [[8193,2],[1,8193],[4096,4097]]) assert.throws(()=>P.inspect(fakePNG(w,h)),/large/)
  assert.throws(()=>P.inspect(fakePNG(0,2)),/invalid/)
  assert.throws(()=>P.inspect(fakePNG(1,1,chunk('acTL',Buffer.alloc(8)))),/animated/)
  assert.throws(()=>P.inspect(Buffer.from('<svg width="24" height="24"></svg>')),/invalid/)
  assert.throws(()=>P.inspect(Buffer.alloc(16)),/invalid/)
})
test('export strips metadata and trailing data and requires expected dimensions',async()=>{
  const raw=Buffer.concat([fakePNG(100,50,chunk('eXIf',Buffer.from('private')),chunk('tEXt',Buffer.from('private'))),Buffer.from('private')])
  const clean=P.minimal(raw,100,50)
  assert.deepEqual(Buffer.from(await clean.arrayBuffer()),fakePNG(100,50))
  assert.throws(()=>P.minimal(raw,101,50),/export/)
  assert.throws(()=>P.minimal(raw.subarray(0,40),100,50),/export/)
})
