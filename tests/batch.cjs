const {test}=require('node:test')
const assert=require('node:assert/strict')
const {links,empty,processTurn}=require('../desktop/batch.cjs')

test('parse shared links without stripping signed query strings',()=>{
  const a='https://example.com/p?token=a,b&v=a%2Fb'
  const b='http://example.org/b(2)'
  assert.deepEqual(links(`收藏（${a}），${b}。\n${a} ${b}`),[a,b])
  assert.deepEqual(links(`[一](${a}),${b}`),[a,b])
  assert.deepEqual(links('只选第 3 张'),[])
})
function fixture(){
  const controller=new AbortController()
  const calls=[]
  const deps={signal:controller.signal,progress:()=>{},collect:async url=>{
    const name=new URL(url).pathname.slice(1)
    if(name==='error')throw Error('unavailable')
    const keys=name==='a'?['red','blue']:name==='b'?['blue','green']:Array.from({length:20},(_,i)=>name+i)
    return {images:keys.map(sha256=>({sha256})),page:{title:name},total:keys.length}
  },analyze:async batch=>{
    calls.push(batch)
    return {reply:'OK',ordered:batch.images.map((img,i)=>({number:batch.offset+i+1,selected:true,title:img.sha256}))}
  }}
  return {deps,controller,calls}
}
test('skip duplicate sources, report failed URLs and preserve first image association',async()=>{
  const {deps,calls}=fixture()
  const r=await processTurn(empty(),'https://t/a https://t/error https://t/b https://t/a',[],deps)
  assert.equal(r.failures[0].url,'https://t/error')
  assert.deepEqual(r.batch.images.map(i=>[i.sha256,i.source.url,i.order]),[['red','https://t/a',1],['blue','https://t/a',2],['green','https://t/b',2]])
  assert.deepEqual(calls[0].pages.map(x=>x.numbers),[[1,2],[3]])
  const next=await processTurn(r.batch,'https://t/b https://t/error',[2],deps)
  assert.equal(next.unchanged,true)
  assert.deepEqual(next.batch.ordered.map(x=>x.selected),[false,true,false])
  assert.equal(calls.length,1)
})
test('append, then filter across more than 20 images with stable global numbers',async()=>{
  const {deps,calls}=fixture()
  const first=await processTurn(empty(),'https://t/a',[],deps)
  const next=await processTurn(first.batch,'https://t/c https://t/b',[2],deps)
  assert.equal(next.batch.images.length,23)
  assert.deepEqual(calls.map(c=>c.offset),[0,2,22])
  assert.equal(next.batch.ordered[0].selected,false)
  assert.equal(first.batch.ordered[0].selected,true)
  const filtered=await processTurn(next.batch,'只要第 23 张',[23],deps)
  assert.deepEqual(calls.slice(-2).map(x=>x.images.length),[20,3])
  assert.deepEqual(calls.at(-1).pages.map(x=>x.numbers),[[21,22],[23]])
  assert.equal(filtered.batch.ordered.at(-1).number,23)
})
test('abort leaves the prior batch intact',async()=>{
  const {deps,controller}=fixture()
  const {batch}=await processTurn(empty(),'https://t/a',[],deps)
  deps.collect=async()=>{controller.abort();throw Error('cancel')}
  await assert.rejects(processTurn(batch,'https://t/b',[],deps),{name:'AbortError'})
  assert.equal(batch.sources.length,1)
  assert.ok(batch.ordered.every(x=>x.selected))
})
