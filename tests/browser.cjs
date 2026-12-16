'use strict'
const assert=require('node:assert/strict')
const path=require('node:path')
const os=require('node:os')
const fs=require('node:fs')
const {pathToFileURL}=require('node:url')
const {chromium}=require('playwright')
const sharp=require('sharp')

async function readback(png,width,height){
  let offset=8
  const chunks=[]
  while(offset<png.length){
    chunks.push(png.toString('ascii',offset+4,offset+8))
    offset+=12+png.readUInt32BE(offset)
  }
  assert.equal(offset,png.length)
  assert.match(chunks.join(' '),/^IHDR (IDAT )+IEND$/)
  assert(!png.includes(Buffer.from('private-fixture')))
  const {info,data}=await sharp(png).ensureAlpha().raw().toBuffer({resolveWithObject:true})
  assert.deepEqual([info.width,info.height],[width,height])
  return data
}
function masked(data,width,rects){
  let count=0
  for(const [x,y,w,h] of rects) for(let i=y;i<y+h;i++) for(let j=x;j<x+w;j++){
    const p=(i*width+j)*4
    assert.equal(data.readUInt32BE(p),0x14151bff,'mask pixel at '+j+', '+i)
    count++
  }
  return count
}
async function exercise(page,file){
  const issues=[]
  page.setDefaultTimeout(15000)
  page.on('pageerror',e=>issues.push(e.message))
  page.on('console',m=>{if(m.type()==='error')issues.push(m.text().slice(0,180))})
  page.on('request',r=>{if(!/^(file|blob|data):/.test(r.url()))issues.push(r.url())})
  await page.addInitScript(()=>{
    Object.defineProperty(navigator,'clipboard',{value:{
      async write(items){
        if(window.blockCopy) throw Error('denied')
        const file=await items[0].getType('image/png')
        window.mockBytes=Array.from(new Uint8Array(await file.arrayBuffer()))
      }
    }})
    document.execCommand=()=>{throw Error('Unexpected clipboard access')}
  })
  const at=id=>page.locator('#'+id)
  const click=id=>at(id).click()
  const read=id=>at(id).textContent()
  const review=async()=>{
    await click('review')
    await page.waitForSelector('#preview[open]')
  }
  const download=async()=>{
    const [d]=await Promise.all([page.waitForEvent('download'),click('download')])
    assert.equal(d.suggestedFilename(),'inkveil.png')
    const png=fs.readFileSync(await d.path())
    await d.delete()
    return png
  }

  const drag=async(x,y,x2,y2)=>{
    const box=await at('image').boundingBox()
    const [w,h]=await at('image').evaluate(el=>[el.width,el.height])
    const move=(a,b)=>page.mouse.move(box.x+a/w*box.width,box.y+b/h*box.height,{steps:3})
    await move(x,y)
    await page.mouse.down()
    await move(x2,y2)
    await page.mouse.up()
  }
  const field=async(key,value)=>{
    const ctl=at('field-'+key)
    await ctl.fill(String(value))
    await ctl.press('Enter')
  }
  const upload=async(buffer,type='png')=>{
    await at('file').setInputFiles({name:'private-fixture.'+type,mimeType:'image/'+type,buffer})
    await page.waitForFunction(()=>!document.querySelector('#review').disabled)
  }
  // Synthetic file events never touch the system clipboard.
  const sendImage=(kind,buffer)=>page.evaluate(({kind,bytes})=>{
    const transfer=new DataTransfer()
    transfer.items.add(new File([new Uint8Array(bytes)],'local.png',{type:'image/png'}))
    document.dispatchEvent(kind==='paste'?new ClipboardEvent('paste',{clipboardData:transfer}):
      new DragEvent('drop',{dataTransfer:transfer}))
  },{kind,bytes:Array.from(buffer)})
  await page.goto(pathToFileURL(file).href+'#en')
  await at('image').waitFor()
  assert.equal(await read('count'),'6')
  for(const lang of ['en','zh']){
    if(lang==='zh') await click('language')
    for(const width of [320,360,390,620,768,951,1024,1280,1440]){
      await page.setViewportSize({width,height:1000})
      await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))))
      const overflow=await page.evaluate(()=>{
        const q=s=>document.querySelector(s)
        return [document.documentElement.scrollWidth-innerWidth,q('#viewport').scrollWidth-q('#viewport').clientWidth,
          q('#viewport').scrollHeight-q('#viewport').clientHeight]
      })
      assert.deepEqual(overflow,[0,0,0],lang+' '+width)
    }
  }
  assert.match(await read('review'),/检查/)
  await click('language')
  await review()
  assert.match(await read('verified'),/24,938/)
  await click('proofZoom')
  assert(await at('proofArea').evaluate(el=>el.scrollWidth>el.clientWidth))
  await click('proofZoom')
  const png=await download()
  const original=await readback(png,1440,912)
  assert.equal(masked(original,1440,[[73,267,300,37],[489,267,374,37]]),24938)
  await click('inspect')
  assert.equal(await at('maskPicker option').count(),2)
  assert.match(await at('maskPicker option:checked').textContent(),/1 \/ 2 · 300 × 37/)
  const edge=side=>page.locator('[data-edge="'+side+'"]').click()
  const zoomTo=scale=>page.locator('[data-scale="'+scale+'"]').click()
  const inView=async(x,y,scale)=>{
    const shown=await page.evaluate(({x,y,scale})=>{
      const area=document.getElementById('proofArea'),img=document.getElementById('proof')
      const frame=area.getBoundingClientRect(),rect=img.getBoundingClientRect()
      const left=rect.left+x*scale-frame.left,top=rect.top+y*scale-frame.top
      return rect.width===img.width*scale && rect.height===img.height*scale &&
        left>=0 && left<=area.clientWidth+1 && top>=0 && top<=area.clientHeight+1
    },{x,y,scale})
    assert(shown,'decoded PNG point '+x+','+y+' at '+scale+'× should be visible')
  }
  await inView(73,285,2)
  await at('nextMask').press('Enter')
  assert.match(await at('maskPicker option:checked').textContent(),/2 \/ 2 · 374 × 37/)
  await zoomTo(4)
  for(const [side,x,y] of [['left',489,285],['top',676,267],['right',863,285],['bottom',676,304]]){
    await edge(side)
    await inView(x,y,4)
    assert.equal(await page.locator('[data-edge="'+side+'"]').getAttribute('aria-pressed'),'true')
  }
  const oldX=await at('proofArea').evaluate(el=>el.scrollLeft)
  await at('proofArea').press('ArrowRight')
  await page.waitForFunction(x=>document.getElementById('proofArea').scrollLeft>x,oldX)
  await click('prevMask')
  await at('maskPicker').selectOption({index:1})
  await inView(676,304,4)
  assert((await download()).equals(png),'edge navigation must preserve the verified file')
  await click('inspect')
  assert(await at('maskReview').isHidden())
  assert(await at('proofZoom').isVisible())
  await click('inspect')
  await click('editMask')
  assert.equal(await read('selected'),'Mask 2')
  assert.equal(await at('field-x').inputValue(),'489')
  assert.equal(await page.evaluate(()=>document.activeElement.id),'viewport')
  await page.keyboard.press('ArrowLeft')
  assert.equal(await at('field-x').inputValue(),'488')
  await page.keyboard.press('Control+z')
  await click('fit')
  await review()
  assert.equal(await at('inspect').getAttribute('aria-expanded'),'false')
  assert((await download()).equals(png))
  await click('inspect')
  await page.keyboard.press('Escape')
  await page.waitForFunction(()=>document.getElementById('proof').width===1)
  assert.equal(await at('maskPicker option').count(),0)
  await review()
  await click('copy')
  await page.waitForFunction(()=>!!window.mockBytes)
  assert(png.equals(Buffer.from(await page.evaluate(()=>window.mockBytes))))
  await page.evaluate(()=>{window.blockCopy=true})
  await click('copy')
  assert.match(await read('copyResult'),/unavailable/)
  await click('back')
  // Moving the demo mask right exposes part of a letter. Verification still
  // passes for the same number of pixels. Check what the user sees at 4×.
  await at('list .mask').first().click()
  await field('x',97)
  await review()
  assert.match(await read('verified'),/24,938/)
  await click('inspect')
  await zoomTo(4)
  await inView(89,285,4)
  const exposed=await readback(await download(),1440,912)
  assert.equal(masked(exposed,1440,[[97,267,300,37],[489,267,374,37]]),24938)
  const visibleText=await at('proof').evaluate(el=>{
    const data=el.getContext('2d').getImageData(81,267,16,37).data
    return Array.from(data)
  })
  const strip=Buffer.concat(Array.from({length:37},(_,i)=>{
    const p=((267+i)*1440+81)*4
    return exposed.subarray(p,p+64)
  }))
  assert.equal(Buffer.from(visibleText).equals(strip),true)
  assert(strip.some((v,i)=>i%4===0 && v<90))
  await click('editMask')
  assert.equal(await at('field-x').inputValue(),'97')
  await page.keyboard.press('Control+z')
  await click('fit')
  await review()
  assert((await download()).equals(png))
  await click('back')
  await drag(175,285,245,385)
  assert.notEqual(await at('field-x').inputValue(),'73')
  await review()
  const moved=await readback(await download(),1440,912)
  assert.notEqual(moved.readUInt32BE((285*1440+100)*4),0x14151bff)
  await click('back')
  await click('undo')
  await review()
  assert((await readback(await download(),1440,912)).equals(original))
  await click('back')
  await click('redo')
  await click('undo')
  await click('actual')
  await click('pan')
  const oldScroll=await at('viewport').evaluate(el=>el.scrollLeft)
  await drag(630,380,500,350)
  assert(await at('viewport').evaluate(el=>el.scrollLeft)>oldScroll)
  await click('fit')

  const W=480,H=300
  const data=Buffer.alloc(W*H*4)
  for(let i=0;i<W*H;i++) data.writeUInt32BE((((i%250)*65536+0x2845)*256+(i===0?0:255))>>>0,i*4)
  const source=()=>sharp(data,{raw:{width:W,height:H,channels:4}})
  const fixture=await source().withExif({IFD0:{ImageDescription:'private-fixture'}}).png().toBuffer()
  assert(fixture.includes(Buffer.from('private-fixture')))
  // Undoing the last edit leaves redo history, even on the sample.
  assert(await at('undo').isDisabled())
  assert(await at('redo').isEnabled())
  await upload(fixture)
  assert.equal(await page.evaluate(()=>document.activeElement.id),'keep')
  await page.keyboard.press('Enter')
  assert.equal(await read('count'),'6')
  assert(await at('redo').isEnabled())
  await upload(fixture)
  await click('discard')
  assert.equal(await read('count'),'0')
  assert.equal(await read('dimensions'),'480 × 300')
  assert(await at('undo').isDisabled())
  assert.equal(await at('mask').getAttribute('aria-pressed'),'true')
  await review()
  assert.match(await read('verified'),/No masks/)
  assert(await at('inspect').isHidden())
  assert(await at('maskReview').isHidden())
  const clean=await readback(await download(),W,H)
  assert.equal(clean.readUInt32BE(0),0xffffffff)
  assert(clean.subarray(4).equals(data.subarray(4)))
  await click('back')
  await drag(140,106,60,40)
  assert.equal(await read('count'),'1')
  await field('x',60);await field('y',40)
  await field('w',80);await field('h',66)
  await click('move')
  await drag(140,106,155,112)
  assert(Number(await at('field-w').inputValue())>=94)
  await click('undo')
  await at('list button').first().click()
  await page.keyboard.press('ArrowRight')
  assert.equal(await at('field-x').inputValue(),'61')
  await page.keyboard.press('Control+z')
  await click('arrow')
  await drag(10,70,280,70)
  await click('step')
  const box=await at('image').boundingBox()
  await page.mouse.click(box.x+box.width*100/W,box.y+box.height*70/H)
  assert.equal(await read('count'),'3')
  await review()
  await click('inspect')
  assert(await at('prevMask').isDisabled())
  assert(await at('nextMask').isDisabled())
  await click('inspect')
  const saved=await download()
  const redacted=await readback(saved,W,H)
  assert.equal(masked(redacted,W,[[60,40,80,66]]),5280)
  for(const [x,y] of [[59,40],[140,40],[61,39],[61,106],[479,299]]){
    const p=(y*W+x)*4
    assert.equal(redacted.readUInt32BE(p),clean.readUInt32BE(p))
  }
  const mini=await sharp({create:{width:80,height:50,channels:3,background:'#5277a2'}}).png().toBuffer()
  await sendImage('paste',mini)
  assert((await download()).equals(saved),'a paste during review must leave the PNG intact')
  await click('back')
  await click('delete')
  assert.equal(await read('count'),'2')
  await click('undo')
  await at('list .mask').first().click()
  await click('in')
  const zoom=await read('actual')
  for(const kind of ['drop','paste','sample']){
    if(kind==='sample') await click('sample')
    else await sendImage(kind,mini)
    await page.waitForSelector('#replace[open]')
    assert.match(await read('replaceTitle'),kind==='sample'?/sample/:/image/)
    if(kind==='drop') await page.keyboard.press('Escape')
    else await click('keep')
    assert.equal(await read('dimensions'),'480 × 300')
    assert.equal(await read('actual'),zoom)
    assert.equal(await read('count'),'3')
    assert.equal(await at('field-x').inputValue(),'60')
    assert(await at('undo').isEnabled())
    assert(await at('redo').isEnabled())
  }
  await upload(Buffer.from('not an image'))
  assert.match(await read('error'),/readable/)
  assert.equal(await read('count'),'3')
  const giant=Buffer.from(fixture)
  giant.writeUInt32BE(8193,16)
  await upload(giant)
  assert.match(await read('error'),/8,192/)
  assert.equal(await read('count'),'3')
  assert(await at('replace').isHidden())
  await click('redo')
  assert.equal(await read('count'),'2')
  await click('undo')
  await review()
  assert((await download()).equals(saved),'cancelling and failed loads must preserve the editable source')
  await click('back')
  await upload(await source().withMetadata({orientation:6}).jpeg().toBuffer(),'jpeg')
  await sendImage('drop',mini)
  await click('discard')
  assert.equal(await read('dimensions'),'300 × 480')
  assert(await at('undo').isDisabled())
  assert(await at('redo').isDisabled())
  await review()
  await readback(await download(),300,480)
  await click('back')
  await upload(await source().webp({lossless:true}).toBuffer(),'webp')
  assert.equal(await read('dimensions'),'480 × 300')
  assert.equal(await read('count'),'0')
  await review()
  await readback(await download(),480,300)
  await click('back')
  for(const kind of ['drop','paste']){
    await click('sample')
    await sendImage(kind,mini)
    await page.waitForFunction(()=>document.getElementById('dimensions').textContent==='80 × 50')
  }
  // A slow decode must neither overwrite a later choice nor leak its bitmap.
  await page.evaluate(()=>{
    const decode=window.createImageBitmap
    window.createImageBitmap=async(...args)=>{
      window.createImageBitmap=decode
      window.delayed=await decode(...args)
      await new Promise(resolve=>{window.resumeDecode=resolve})
      return window.delayed
    }
  })
  await sendImage('drop',fixture)
  await page.waitForFunction(()=>!!window.resumeDecode)
  await click('step')
  await click('image')
  await click('undo')
  assert.equal(await read('count'),'0')
  await click('sample')
  assert.match(await read('replaceTitle'),/sample/)
  await page.evaluate(()=>window.resumeDecode())
  await page.waitForFunction(()=>window.delayed.width===0)
  await click('discard')
  assert.equal(await read('dimensions'),'1440 × 912')
  assert.equal(await read('count'),'6')
  assert(await at('redo').isDisabled())
  // Pasting a file does not blur a coordinate field like a button click would.
  await at('list .mask').first().click()
  await at('field-x').fill('97')
  await sendImage('paste',mini)
  await click('keep')
  assert.equal(await at('field-x').inputValue(),'97')
  assert(await at('undo').isEnabled())
  assert.deepEqual(issues,[])
}

async function touch(browser,file){
  const page=await browser.newPage({offline:true,locale:'zh-CN',hasTouch:true,isMobile:true,viewport:{width:390,height:844}})
  await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{write:async()=>{}}}))
  await page.goto(pathToFileURL(file).href+'#zh')
  await page.tap('#step')
  const b=await page.locator('#image').boundingBox()
  await page.touchscreen.tap(b.x+80,b.y+120)
  assert.equal(await page.textContent('#count'),'7')
  await page.tap('#mask')
  const cdp=await page.context().newCDPSession(page)
  for(const [type,x,y] of [['touchStart',40,120],['touchMove',190,160],['touchEnd',0,0]]){
    await cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:b.x+x,y:b.y+y}]})
  }
  await page.waitForFunction(()=>document.getElementById('count').textContent==='8')
  await page.tap('#undo')
  assert.equal(await page.textContent('#count'),'7')
  await page.tap('#redo')
  assert.equal(await page.textContent('#count'),'8')
  await page.tap('#sample')
  assert.match(await page.textContent('#replaceTitle'),/示例/)
  assert.equal(await page.textContent('#keep'),'继续编辑')
  await page.tap('#keep')
  assert.equal(await page.textContent('#count'),'8')
  await page.tap('#review')
  await page.waitForSelector('#preview[open]')
  assert.match(await page.textContent('#verified'),/已核对/)
  await page.tap('#inspect')
  assert.equal(await page.locator('#maskPicker').evaluate(el=>el.selectedIndex),0)
  await page.tap('#nextMask')
  await page.tap('[data-scale="4"]')
  await page.tap('[data-edge="right"]')
  const xBefore=await page.locator('#proofArea').evaluate(el=>el.scrollLeft)
  const area=await page.locator('#proofArea').boundingBox()
  // A tap while a fling is still moving would stop the scroll.
  await page.locator('#proofArea').evaluate(el=>{
    el.addEventListener('scrollend',()=>{window.swipeEnded=true},{once:true})
  })
  for(const [type,dx] of [['touchStart',0],['touchMove',40],['touchMove',95],['touchEnd',0]]){
    await cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:area.x+90+dx,y:area.y+70}]})
  }
  await page.waitForFunction(x=>window.swipeEnded && document.getElementById('proofArea').scrollLeft<x,xBefore)
  await page.tap('#nextMask')
  assert.equal(await page.locator('#maskPicker').evaluate(el=>el.selectedIndex),2)
  await page.tap('#editMask')
  assert.equal(await page.textContent('#selected'),'遮挡 3')
  assert.match(await page.locator('#list button[aria-pressed=true]').textContent(),/^遮挡 3/)
  await page.tap('#review')
  await page.tap('#inspect')
  assert.equal(await page.locator('#maskPicker').evaluate(el=>el.selectedIndex),2)
  await page.tap('#prevMask')
  await page.tap('#editMask')
  assert.equal(await page.locator('#field-x').inputValue(),'489')
  await page.close()
}
async function main(){
  const file=process.argv[2]?path.resolve(process.argv[2]):path.resolve(__dirname,'..','index.html')
  const browser=await chromium.launch({channel:process.env.INKVEIL_BROWSER,headless:true,downloadsPath:os.tmpdir()})
  try{
    const page=await browser.newPage({offline:true,locale:'en-US',acceptDownloads:true})
    await exercise(page,file)
    await page.close()
    await touch(browser,file)
    console.log('Passed',path.basename(file),browser.version(),'offline · 18 layouts · 3 formats · pixel checks · mask inspection · replacement guard · clipboard mock · touch')
  }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
