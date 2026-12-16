'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const I=require('../ink.js')
const box={type:'mask',x:2,y:4,x2:31,y2:25}
const arrow={type:'arrow',x:35,y:27,x2:5,y2:4}
const step={type:'step',x:9,y:8,r:6}

test('fractional drags cover the full selected area in either direction',()=>{
  const a={x:2.8,y:4.1}, b={x:30.03,y:24.91}
  assert.deepEqual(I.create('mask',a,b,40,30),box)
  assert.deepEqual(I.create('mask',b,a,40,30),box)
  assert.deepEqual(I.create('mask',{x:-2,y:-8},{x:60,y:30},40,30),{type:'mask',x:0,y:0,x2:40,y2:30})
  assert.deepEqual(I.create('mask',{x:0,y:0},{x:.5,y:.5},1,1),{type:'mask',x:0,y:0,x2:1,y2:1})
})

test('moving marks preserves dimensions at all four edges',()=>{
  assert.deepEqual(I.move(box,-10,20,40,30),{type:'mask',x:0,y:9,x2:29,y2:30})
  assert.deepEqual(I.move(arrow,50,-40,40,30),{type:'arrow',x:39,y:23,x2:9,y2:0})
  assert.deepEqual(I.move(step,-3,1000,40,30),{type:'step',x:6,y:29,r:6})
})

test('corner resize preserves opposite corner and crosses it safely',()=>{
  assert.deepEqual(I.resize(box,0,{x:.2,y:1.9},40,30),{...box,x:0,y:1})
  assert.deepEqual(I.resize(box,2,{x:1,y:2},40,30),{type:'mask',x:1,y:2,x2:2,y2:4})
  assert.deepEqual(I.resize(arrow,1,{x:1,y:29},40,30),{...arrow,x2:1,y2:29})
  assert.equal(I.resize(step,0,{x:20,y:8},40,30).r,11)
})

test('mask wins hit testing over steps and arrows regardless of creation order',()=>{
  assert.equal(I.pick([box,arrow,step],{x:9,y:8},1,40,30),0)
  assert.equal(I.pick([arrow,step],{x:9,y:8},1,40,30),1)
  assert.equal(I.pick([arrow],{x:20,y:15},1,40,30),0)
  assert.equal(I.pick([box],{x:31,y:25},1,40,30),-1)
})

test('history preserves a whole drag as one edit and discards an abandoned redo',()=>{
  const h=I.history([box])
  h.set([box]);assert.equal(h.canUndo,false)
  h.set([I.move(box,4,0,40,30)]);h.undo()
  assert.deepEqual(h.marks,[box])
  h.redo();assert.equal(h.marks[0].x,6)
  h.undo();h.set([box,step]);assert.equal(h.canRedo,false)
  assert.throws(()=>h.set(Array(101).fill(step)),/limit/)
  assert.deepEqual(h.marks,[box,step])
  for(let i=0;i<130;i++) h.set([{...step,x:i}])
  for(let i=0;i<120;i++) h.undo()
  assert.equal(h.marks[0].x,29)
})

test('each jump keeps the requested edge and the adjacent pixels in view',()=>{
  const large={type:'mask',x:570,y:530,x2:2320,y2:1780}
  for(const level of [2,4]) for(const [width,height] of [[280,160],[1056,480]]){
    for(const [edge,x,y] of [['left',570,1155],['top',1445,530],['right',2320,1155],['bottom',1445,1780]]){
      const scroll=I.edgeScroll(large,edge,level,width,height)
      const X=x*level-scroll.x,Y=y*level-scroll.y
      assert(X>=width/4 && X<=width*.75 && Y>=height/4 && Y<=height*.75,edge)
    }
  }
})
