export async function callFn(name, payload){
  const res = await fetch(`https://regal-twilight-9cd2c6.netlify.app/.netlify/functions/${name}`, {
    method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(payload||{})
  })
  if(!res.ok){ throw new Error(await res.text()) }
  return res.json()
}
