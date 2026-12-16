(() => {
  'use strict'
  const I=window.Ink, P=window.Pixels, words=window.InkWords
  const $=id=>document.getElementById(id)
  const image=$('image'), view=$('viewport'), frame=$('frame'), ctx=image.getContext('2d')
  let zh=location.hash==='#zh' || (location.hash!=='#en' && /^zh/i.test(navigator.language))
  let source,W,H,state,example,tool,selected=-1,drag=null,zoom=1,auto=true
  let pending=0,reviewing=false,output=null
  const t=key=>words[key][Number(zh)]
  const fmt=n=>n.toLocaleString(zh?'zh-CN':'en-US')
  const node=(tag,text)=>{
    const el=document.createElement(tag)
    if(text!==undefined) el.textContent=text
    return el
  }
  function translate(){
    document.documentElement.lang=zh?'zh-CN':'en'
    document.title='Inkveil · '+t('subtitle')
    $('language').textContent=zh?'English':'中文'
    $('language').lang=zh?'en':'zh-CN'
    for(const el of document.querySelectorAll('[data-t]')) el.textContent=t(el.dataset.t)
    for(const el of document.querySelectorAll('[data-label]')){
      el.setAttribute('aria-label',t(el.dataset.label))
      el.title=t(el.dataset.label)
    }
    $('tools').setAttribute('aria-label',t('tools'))
    for(const [key,letter] of Object.entries({move:'V',mask:'M',step:'S',arrow:'A',pan:'H'})){
      $(key).title=t(key)+' ('+letter+')'
    }
  }
  function message(key){
    $('error').textContent=key?t(key):''
  }
  function handles(m){
    const holder=$('handles')
    holder.replaceChildren()
    if(!m || tool!=='move') return
    if(m.type==='mask'){
      const box=node('b')
      box.style.left=m.x/W*100+'%'
      box.style.top=m.y/H*100+'%'
      box.style.width=(m.x2-m.x)/W*100+'%'
      box.style.height=(m.y2-m.y)/H*100+'%'
      holder.append(box)
    }
    for(const p of I.handles(m,W,H)){
      const dot=node('i')
      dot.style.left=p.x/W*100+'%'
      dot.style.top=p.y/H*100+'%'
      holder.append(dot)
    }
  }
  function draw(marks=state.marks){
    I.paint(ctx,source,marks)
    handles(marks[selected])
  }
  function choose(next){
    tool=next
    frame.dataset.tool=next
    for(const b of document.querySelectorAll('[data-tool]')) if(b.tagName==='BUTTON') b.setAttribute('aria-pressed',String(next===b.id))
    const hint=tool==='move' && (!example || selected>=0)?'select':tool
    $('hintTitle').textContent=t(hint+'Title')
    $('hint').textContent=t(hint+'Help')
    handles(state.marks[selected])
  }

  function coords(m){
    const box=$('coords')
    box.replaceChildren()
    $('inspector').hidden=!m
    if(!m) return
    const mask=m.type==='mask'
    const fields=mask?[['x','X',m.x,0,W-(m.x2-m.x)],['y','Y',m.y,0,H-(m.y2-m.y)],
      ['w',t('width'),m.x2-m.x,1,W-m.x],['h',t('height'),m.y2-m.y,1,H-m.y]]:
      [['x',m.type==='step'?'X':'X1',m.x,0,W-1],['y',m.type==='step'?'Y':'Y1',m.y,0,H-1]]
    if(m.type==='arrow') fields.push(['x2','X2',m.x2,0,W-1],['y2','Y2',m.y2,0,H-1])
    if(m.type==='step') fields.push(['r',t('radius'),m.r,4,Math.max(6,Math.ceil(Math.min(W,H)/2))])
    for(const [key,label,value,min,max] of fields){
      const tag=node('label',label), input=node('input')
      input.type='number'
      input.min=min;input.max=max;input.step=1;input.value=value;input.id='field-'+key
      input.onchange=()=>{
        if(!Number.isFinite(input.valueAsNumber)){input.value=value;return}
        const n=I.clamp(Math.round(input.valueAsNumber),min,max)
        let next={...m,[key]:n}
        if(mask){
          if(key==='w') next={...m,x2:m.x+n}
          if(key==='h') next={...m,y2:m.y+n}
          if(key==='x') next=I.move(m,n-m.x,0,W,H)
          if(key==='y') next=I.move(m,0,n-m.y,W,H)
        }
        if(next.type==='arrow' && next.x===next.x2 && next.y===next.y2){input.value=value;return}
        change(next)
      }
      input.onkeydown=e=>{if(e.key==='Enter') input.blur()}
      tag.append(input);box.append(tag)
    }
  }
  function render(){
    const marks=state.marks, list=$('list'), n={mask:0,step:0,arrow:0}
    $('dimensions').textContent=W+' × '+H
    $('badge').textContent=t(example?'sample':'added')
    $('undo').disabled=!state.canUndo
    $('redo').disabled=!state.canRedo
    $('count').textContent=marks.length
    $('empty').hidden=!!marks.length
    list.replaceChildren()
    for(const [i,m] of marks.entries()){
      const row=node('li'),b=node('button'),index=++n[m.type]
      const icon=node('i',m.type==='step'?index:m.type==='mask'?'':'↗')
      icon.className=m.type
      icon.setAttribute('aria-hidden','true')
      const title=t(m.type)+' '+index
      b.append(icon,node('span',title))
      b.append(node('small',m.type==='mask'?(m.x2-m.x)+' × '+(m.y2-m.y):m.type==='step'?'r '+m.r:Math.round(Math.hypot(m.x-m.x2,m.y-m.y2))+' px'))
      b.setAttribute('aria-pressed',String(i===selected))
      if(i===selected) $('selected').textContent=title
      b.onclick=()=>{
        selected=i;tool='move';render()
        list.children[i]?.firstChild.focus({preventScroll:true})
      }
      row.append(b);list.append(row)
    }
    if(selected>=0){
      const row=list.children[selected]
      if(row){
        const li=row.getBoundingClientRect(),box=list.getBoundingClientRect()
        if(li.y<box.y) list.scrollTop+=li.y-box.y
        else if(li.bottom>box.bottom) list.scrollTop+=li.bottom-box.bottom
      }
    }
    coords(marks[selected])
    choose(tool)
    draw()
  }
  function change(next){
    if(selected<0) return
    state.set(next?state.marks.with(selected,next):state.marks.filter((_,i)=>i!==selected))
    if(!next) selected=-1
    render()
  }
  function history(direction){
    state[direction]()
    selected=-1
    render()
  }
  function fit(){
    const pad=parseFloat(getComputedStyle($('mat')).paddingLeft)*2
    return Math.min((view.offsetWidth-pad-3)/W,(view.offsetHeight-pad-3)/H,4)
  }
  function scale(level){
    if(!source) return
    const previous=frame.getBoundingClientRect(), bounds=view.getBoundingClientRect()
    const cx=(bounds.x+bounds.width/2-previous.x)/(previous.width||1)
    const cy=(bounds.y+bounds.height/2-previous.y)/(previous.height||1)
    auto=level==null
    zoom=auto?fit():I.clamp(level,Math.min(fit(),.125),8)
    frame.style.width=W*zoom+'px'
    frame.style.height=H*zoom+'px'
    $('actual').textContent=Math.round(zoom*100)+'%'
    $('out').disabled=zoom<=Math.min(fit(),.125)
    $('in').disabled=zoom>=8
    view.scrollLeft=auto?0:cx*W*zoom-view.clientWidth/2+parseFloat(getComputedStyle($('mat')).paddingLeft)
    view.scrollTop=auto?0:cy*H*zoom-view.clientHeight/2+parseFloat(getComputedStyle($('mat')).paddingTop)
  }
  $('fit').onclick=()=>scale()
  $('in').onclick=()=>scale(zoom*1.4)
  $('out').onclick=()=>scale(zoom/1.4)
  $('actual').onclick=()=>scale(1)
  new ResizeObserver(()=>{if(auto)scale()}).observe(view)
  $('undo').onclick=()=>history('undo')
  $('redo').onclick=()=>history('redo')
  $('delete').onclick=()=>change(null)
  for(const b of document.querySelectorAll('#tools button')) b.onclick=()=>choose(b.id)
  $('language').onclick=()=>{zh=!zh;translate();render()}
  $('help').onclick=()=>$('guide').showModal()
  for(const b of document.querySelectorAll('[data-close]')) b.onclick=()=>b.closest('dialog').close()

  function position(e){
    const bounds=image.getBoundingClientRect()
    return {x:(e.clientX-bounds.left)*W/bounds.width,y:(e.clientY-bounds.top)*H/bounds.height}
  }
  function cancel(){
    if(!drag) return
    const id=drag.id
    drag=null
    if(view.hasPointerCapture(id)) view.releasePointerCapture(id)
    render()
  }
  // Gestures on the canvas belong to the editor. Suppress the browser's
  // follow-up mouse gesture so a fast drag cannot consume the next tap.
  view.addEventListener('touchstart',e=>e.preventDefault(),{passive:false})
  view.onpointerdown=e=>{
    if(drag || reviewing || !e.isPrimary || e.button!==0) return
    const p=position(e)
    let index=selected,action=tool,handle=-1
    const tolerance=(e.pointerType==='touch'?17:10)/zoom
    if(tool==='move' && selected>=0){
      let best=tolerance
      for(const [i,h] of I.handles(state.marks[selected],W,H).entries()){
        const d=I.dist(h,p)
        if(d<=best){best=d;handle=i}
      }
      if(handle>=0) action='resize'
    }
    if(action!=='pan' && action!=='resize' && (p.x<0 || p.y<0 || p.x>=W || p.y>=H)) return
    if(action==='move'){
      index=I.pick(state.marks,p,tolerance*.6,W,H)
      selected=index
      render()
      if(index<0) return
    }
    if(action==='mask' || action==='arrow' || action==='step'){
      if(state.marks.length>=I.limit){message('limit');return}
      index=state.marks.length
    }
    message()
    view.setPointerCapture(e.pointerId)
    view.focus({preventScroll:true})
    drag={id:e.pointerId,action,index,handle,p,base:state.marks,
      left:view.scrollLeft,top:view.scrollTop,x:e.clientX,y:e.clientY}
    previewDrag(e)
  }
  function previewDrag(e){
    if(!drag || e.pointerId!==drag.id) return
    const {base,p,action,index,handle}=drag
    const m=base[index], q=position(e)
    if(action==='pan'){
      view.scrollLeft=drag.left+drag.x-e.clientX
      view.scrollTop=drag.top+drag.y-e.clientY
      return
    }
    const next=action==='move'?I.move(m,q.x-p.x,q.y-p.y,W,H):
      action==='resize'?I.resize(m,handle,q,W,H):I.create(action,p,q,W,H)
    drag.proposed=m?base.with(index,next):[...base,next]
    draw(drag.proposed)
  }
  view.onpointermove=previewDrag
  view.onpointerup=e=>{
    if(!drag || e.pointerId!==drag.id) return
    previewDrag(e)
    const {action,proposed,index,x,y}=drag
    drag=null
    if(!proposed) return
    const m=proposed[index]
    const negligible=Math.hypot(x-e.clientX,y-e.clientY)<1
    if((['mask','arrow','resize'].includes(action) && negligible) ||
       (m.type==='arrow' && m.x===m.x2 && m.y===m.y2)){render();return}
    selected=index
    state.set(proposed)
    render()
  }
  view.onpointercancel=view.onlostpointercapture=e=>{if(drag?.id===e.pointerId)cancel()}
  document.addEventListener('keydown',e=>{
    if(document.querySelector('dialog[open]') || e.target.tagName==='INPUT' || reviewing) return
    if(e.key==='Escape'){cancel();selected=-1;render();return}
    if(drag || e.altKey) return
    const key=e.key.toLowerCase()
    if(e.ctrlKey || e.metaKey){
      if(key==='z' || key==='y'){
        e.preventDefault();history(key==='y' || e.shiftKey?'redo':'undo')
      }
      return
    }
    const tools={v:'move',m:'mask',s:'step',a:'arrow',h:'pan'}
    if(Object.hasOwn(tools,key)){choose(tools[key]);return}
    if(selected<0) return
    if(key==='delete' || key==='backspace'){e.preventDefault();change(null);return}
    const dirs={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}
    if(Object.hasOwn(dirs,e.key)){
      e.preventDefault()
      const [dx,dy]=dirs[e.key],len=e.shiftKey?10:1
      change(I.move(state.marks[selected],dx*len,dy*len,W,H))
    }
  })

  const replacement=$('replace')
  let candidate=null
  function busy(){
    return reviewing || drag || document.querySelector('dialog[open]')
  }
  function reset(next,marks,isSample){
    source?.close?.()
    source=next
    W=image.width=source.width
    H=image.height=source.height
    state=I.history(marks)
    selected=-1
    tool=isSample?'move':'mask'
    example=isSample
    scale()
    render()
  }
  function releaseCandidate(){
    candidate?.next.close?.()
    candidate=null
  }
  function offer(next,marks,isSample){
    message()
    // A drag or dialog can start while a file is decoding.
    if(busy()){next.close?.();return}
    document.querySelector('#coords input:focus')?.blur()
    // The untouched sample has marks but no history. Even a blank image
    // may have a deleted or undone mark the user can still recover.
    if(!state?.canUndo && !state?.canRedo){reset(next,marks,isSample);return}
    releaseCandidate()
    candidate={next,marks,isSample}
    $('replaceTitle').textContent=t(isSample?'loadSample':'replaceImage')
    replacement.showModal()
  }
  replacement.onclose=()=>{
    // The close event may arrive after another dialog has opened.
    if(!replacement.open) releaseCandidate()
  }
  $('discard').onclick=()=>{
    if(!replacement.open || !candidate) return
    const {next,marks,isSample}=candidate
    candidate=null
    replacement.close()
    reset(next,marks,isSample)
  }
  function sample(){
    if(busy()) return
    pending++
    $('review').disabled=false
    const demo=window.InkSample()
    offer(demo.source,demo.marks,true)
  }
  async function load(file){
    if(!file || busy()) return
    const request=++pending
    $('review').disabled=true
    message('loading')
    try{
      const bitmap=await P.decode(file)
      if(request!==pending){bitmap.close();return}
      offer(bitmap,[],false)
    }catch(err){
      if(request===pending) message(['animated','large'].includes(err.message)?err.message:'invalid')
    }finally{if(request===pending) $('review').disabled=false}
  }
  $('open').onclick=()=>$('file').click()
  $('file').onchange=()=>{load($('file').files[0]);$('file').value=''}
  $('sample').onclick=sample
  document.addEventListener('paste',e=>{
    if(e.clipboardData?.files.length){e.preventDefault();load(e.clipboardData.files[0])}
  })
  document.addEventListener('dragover',e=>{e.preventDefault();view.classList.add('drag')})
  document.addEventListener('dragleave',e=>{if(!e.relatedTarget)view.classList.remove('drag')})
  document.addEventListener('drop',e=>{
    e.preventDefault()
    view.classList.remove('drag')
    load(e.dataTransfer.files[0])
  })
  const area=$('proofArea'), proof=$('proof'), picker=$('maskPicker')
  let edge='left', magnification=2
  function prepareMasks(){
    picker.replaceChildren()
    const masks=state.marks.map((m,i)=>({m,i})).filter(({m})=>m.type==='mask')
    for(const [n,{m,i}] of masks.entries()){
      const title=t('mask')+' '+(n+1)+' / '+masks.length+' · '+(m.x2-m.x)+' × '+(m.y2-m.y)
      const option=node('option',title)
      option.value=i
      option.selected=selected===i
      picker.append(option)
    }
    $('inspect').hidden=!masks.length
    $('prevMask').disabled=$('nextMask').disabled=masks.length<=1
    edge='left'
    magnification=2
  }
  function jump(){
    if($('maskReview').hidden || !picker.options.length) return
    // Scale the verified canvas with CSS. Inspecting never paints over the PNG
    // or allocates another full-resolution bitmap.
    proof.style.width=W*magnification+'px'
    proof.style.height=H*magnification+'px'
    for(const b of document.querySelectorAll('[data-edge]')) b.setAttribute('aria-pressed',String(edge===b.dataset.edge))
    for(const b of document.querySelectorAll('[data-scale]')) b.setAttribute('aria-pressed',String(magnification===Number(b.dataset.scale)))
    const p=I.edgeScroll(state.marks[picker.value],edge,magnification,area.clientWidth,area.clientHeight)
    area.scrollTo(p.x,p.y)
  }
  function inspect(active){
    $('maskReview').hidden=$('editMask').hidden=$('inspectHint').hidden=!active
    $('warning').hidden=$('back').hidden=$('proofZoom').hidden=active
    $('inspect').setAttribute('aria-expanded',String(active))
    $('inspectLabel').textContent=t(active?'whole':'inspect')
    area.classList.toggle('inspect',active)
    proof.style.width=proof.style.height=''
    proofZoom(false)
    if(active) jump()
  }
  $('inspect').onclick=()=>inspect($('maskReview').hidden)
  picker.onchange=jump
  for(const [id,step] of [['prevMask',-1],['nextMask',1]]){
    $(id).onclick=()=>{
      const count=picker.options.length
      picker.selectedIndex=(picker.selectedIndex+step+count)%count
      jump()
    }
  }
  for(const b of document.querySelectorAll('[data-edge]')) b.onclick=()=>{edge=b.dataset.edge;jump()}
  for(const b of document.querySelectorAll('[data-scale]')) b.onclick=()=>{magnification=Number(b.dataset.scale);jump()}
  new ResizeObserver(jump).observe(area)
  $('editMask').onclick=()=>{
    selected=Number(picker.value)
    const m=state.marks[selected]
    $('preview').close()
    tool='move'
    render()
    const pad=parseFloat(getComputedStyle($('mat')).paddingLeft)
    const fitMask=Math.min((view.clientWidth-2*pad)/(m.x2-m.x),(view.clientHeight-2*pad)/(m.y2-m.y))
    scale(Math.max(1,Math.min(magnification,fitMask*.8)))
    const p=I.edgeScroll(m,fitMask*.8>=1?'center':edge,zoom,view.clientWidth,view.clientHeight)
    view.scrollTo(p.x+pad,p.y+pad)
    view.focus({preventScroll:true})
    view.scrollIntoView({block:'nearest'})
  }
  function proofZoom(full){
    $('proofArea').classList.toggle('full',full)
    $('proofZoom').textContent=full?t('fit'):'100%'
    $('proofArea').scrollTo(0,0)
  }
  $('proofZoom').onclick=()=>proofZoom(!$('proofArea').classList.contains('full'))
  $('review').onclick=async()=>{
    if(reviewing || drag) return
    reviewing=true
    message('encoding')
    document.querySelector('main').inert=true
    document.querySelector('header').inert=true
    try{
      const {file,covered}=await P.review(source,state.marks,$('proof'),I.paint)
      output=file
      const checked=zh?'已核对 '+fmt(covered)+' 个遮挡像素':fmt(covered)+' masked pixels checked'
      $('verified').textContent=W+' × '+H+' · '+(covered?checked:t('zero'))
      $('verified').classList.toggle('warn',!covered)
      $('copyResult').textContent=''
      prepareMasks()
      inspect(false)
      $('preview').showModal()
      message()
    }catch(err){message(err.message==='verify'?'verify':'export')}
    finally{
      document.querySelector('main').inert=false
      document.querySelector('header').inert=false
      reviewing=false
    }
  }
  $('preview').onclose=()=>{
    if(reviewing || $('preview').open) return
    output=null
    inspect(false)
    picker.replaceChildren()
    proof.width=proof.height=1
  }
  $('download').onclick=()=>{
    if(!output) return
    const link=node('a')
    const url=URL.createObjectURL(output)
    link.href=url
    link.download='inkveil.png'
    document.body.append(link)
    link.click()
    link.remove()
    setTimeout(()=>URL.revokeObjectURL(url),10000)
  }
  $('copy').onclick=async()=>{
    const file=output
    if(!file) return
    try{
      await navigator.clipboard.write([new ClipboardItem({'image/png':file})])
      if(file===output) $('copyResult').textContent=t('copied')
    }catch{if(file===output) $('copyResult').textContent=t('copyFail')}
  }
  translate()
  sample()
})()
