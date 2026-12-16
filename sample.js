/* A fictional build console, drawn from local shapes and system fonts. */
(function(){
  'use strict'
  function sample(){
    const source=document.createElement('canvas')
    source.width=1440
    source.height=912
    const ctx=source.getContext('2d')
    const ink='#202139',muted='#676982',paper='#ffffff',teal='#4aebba'
    function rect(x,y,w,h,c,r=0){
      ctx.fillStyle=c
      ctx.beginPath()
      ctx.roundRect(x,y,w,h,r)
      ctx.fill()
    }
    function text(x,y,value,size=23,color=ink,bold=false,mono=false){
      ctx.fillStyle=color
      ctx.font=(bold?'700 ':'500 ')+size+'px '+(mono?'Consolas,monospace':'Arial,sans-serif')
      ctx.fillText(value,x,y)
    }
    function circle(x,y,r,c){
      ctx.fillStyle=c
      ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill()
    }
    function path(points,c,width){
      ctx.beginPath()
      ctx.lineCap='round'
      ctx.lineJoin='round'
      ctx.moveTo(...points[0])
      for(const pt of points.slice(1)) ctx.lineTo(...pt)
      ctx.strokeStyle=c;ctx.lineWidth=width;ctx.stroke()
    }
    rect(0,0,1440,912,'#eef0f7')
    rect(0,0,1440,88,ink)
    path([[56,51],[68,35],[80,51],[92,35],[104,51]],teal,8)
    text(124,56,'Harbor',34,paper,true)
    rect(285,24,2,40,'#504f6b')
    text(322,54,'Windmill   /   Deployments   /   #148',25,'#d9daf0')
    rect(1186,24,135,40,'#383956',20)
    circle(1208,44,6,teal)
    text(1224,52,'Staging',22,paper,true)
    circle(1367,44,23,'#c9c4ff')
    text(1358,53,'M',23,ink,true)
    text(52,169,'Preview build #148',46,ink,true)
    rect(513,128,122,48,'#f9d9dd',24)
    text(538,160,'Failed',25,'#ae2445',true)
    rect(1184,119,204,68,'#5d50d8',14)
    text(1217,162,'Run again',28,paper,true)

    rect(52,218,1336,102,paper,14)
    for(const [x,key,value] of [[80,'Triggered by','mira@example.invalid'],[496,'Preview URL','preview-148.harbor.invalid'],[1036,'Runner','Linux · 2 cores']]){
      text(x,253,key,21,muted)
      text(x,294,value,26,ink,true)
    }
    for(const x of [448,990])rect(x,240,2,58,'#e0e2ef')

    rect(52,352,384,506,paper,18)
    text(83,407,'Build steps',29,ink,true)
    rect(52,439,384,2,'#e8eaf2')
    rect(106,494,4,278,'#d6d8e7')
    const jobs=['Checkout','Install','Build','Upload preview']
    jobs.forEach((label,i)=>{
      const y=495+i*91,ok=i<3
      if(!ok)rect(70,y-37,348,74,'#fce9ec',14)
      circle(108,y,19,ok?'#168672':'#c83551')
      if(ok)path([[100,y],[106,y+7],[116,y-6]],paper,4)
      else {path([[102,y-6],[114,y+6]],paper,4);path([[102,y+6],[114,y-6]],paper,4)}
      text(145,y+8,label,24,ok?ink:'#a62d44',!ok)
      text(352,y+8,['3s','22s','16s','1s'][i],21,muted,false,true)
    })

    rect(466,352,922,506,paper,18)
    text(500,407,'Upload preview',29,ink,true)
    text(1192,406,'00:00:01',23,muted,false,true)
    rect(466,439,922,316,'#212238')
    const output=[
      ['14:13:02','Packing dist/ ...','#bbb9df'],
      ['14:13:02','Created archive (29.8 MB)',teal],
      ['14:13:03','Uploading to staging','#e8e7fa'],
      ['14:13:03','413  Content Too Large','#ff9b93'],
      ['14:13:03','Limit: 25 MB','#ffcf93']
    ]
    output.forEach(([time,message,color],i)=>{
      const y=497+i*52
      text(497,y,time,22,'#a6a8c8',false,true)
      text(666,y,message,25,color,i===3,true)
    })
    circle(511,805,15,'#ffdfb0')
    text(507,813,'!',23,'#744522',true)
    text(545,814,'Reduce the archive by at least 4.8 MB.',25,ink,true)

    const marks=[
      {type:'mask',x:73,y:267,x2:373,y2:304},
      {type:'mask',x:489,y:267,x2:863,y2:304},
      {type:'step',x:895,y:153,r:37},
      {type:'arrow',x:946,y:153,x2:1161,y2:153},
      {type:'step',x:1300,y:577,r:37},
      {type:'arrow',x:1251,y:599,x2:1041,y2:650}
    ]
    return {source,marks}
  }
  window.InkSample=sample
})()
