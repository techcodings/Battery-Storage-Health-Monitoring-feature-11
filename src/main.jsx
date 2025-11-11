import React from 'react'
import { createRoot } from 'react-dom/client'
import KPI from './components/KPI'
import EditableTable from './components/EditableTable'
import { callFn } from './api'
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, BarChart, Bar, ResponsiveContainer } from 'recharts'

function useAsync(defaultValue=null){
  const [data,setData] = React.useState(defaultValue)
  const [loading,setLoading]=React.useState(false)
  const [err,setErr]=React.useState(null)
  return {data,loading,err, async run(promise){
    try{ setLoading(true); setErr(null); const d = await promise; setData(d) } catch(e){ setErr(e.message||String(e)) } finally { setLoading(false) }
  }, setData}
}

const App = () => {
  // ----- INPUT STATE (via forms) -----
  const [cells,setCells] = React.useState([
    {id:'c1', cycles:500, temperatureC:38, voltage:3.70, currentA:0.8, capacityAh:2.5},
    {id:'c2', cycles:1400, temperatureC:47, voltage:3.55, currentA:1.2, capacityAh:2.5}
  ])
  const [profile,setProfile] = React.useState(Array.from({length:24},(_,i)=>({hour:i,currentA: i<8?1.2: i<16? -0.6 : 0.4})))
  const [series,setSeries] = React.useState([
    {id:'c1', voltage:[3.70,3.68,3.66,3.63,3.60,3.59,3.58], temperatureC:[37,38,39,41,46,44,42]}
  ])

  // simple generators for profile & series
  const generateProfile = ({chargeStart=0,chargeEnd=7,disStart=9,disEnd=16,restStart=17,restEnd=23,chargeA=1.2,disA=-0.6,restA=0.3})=>{
    const out=[]; for(let h=0; h<24; h++){ let a=0; if(h>=chargeStart && h<=chargeEnd) a=chargeA; else if(h>=disStart && h<=disEnd) a=disA; else if(h>=restStart && h<=restEnd) a=restA; out.push({hour:h,currentA:a}); } setProfile(out)
  }

  const addSeries = ()=> setSeries([...series, {id: `c${series.length+1}`, voltage:[3.7,3.68,3.66], temperatureC:[37,39,40]}])
  const updateSeriesField = (i, key, csv)=>{
    const arr = csv.split(',').map(x=>Number(x.trim())).filter(x=>!Number.isNaN(x))
    const next = series.slice(); next[i] = {...next[i],[key]: arr}; setSeries(next)
  }
  const updateSeriesId = (i, val)=>{ const next=series.slice(); next[i] = {...next[i], id: val}; setSeries(next) }
  const delSeries = (i)=> setSeries(series.filter((_,k)=>k!==i))

  // ----- API STATES -----
  const health = useAsync(); const soc = useAsync(); const anomaly = useAsync()

  // Local calculators for immediate dashboard render
  const localHealth = React.useMemo(()=>{
    const soc = c => Math.min(100, Math.max(0, ((c.voltage - 3.0) / (4.2 - 3.0)) * 100))
    const soh = c => Math.max(0, Math.min(100, 100 - (c.cycles||0)*0.02 - Math.max(0,(c.temperatureC-30))*0.15))
    return {
      results: cells.map(c=>({ id:c.id, soc: +soc(c).toFixed(2), soh:+soh(c).toFixed(2), rul_cycles: Math.max(0, Math.round((soh(c)/100)*3000 - (c.cycles||0))), flags:{hot:c.temperatureC>45,lowV:c.voltage<3.1} })),
      pack: { v_mean: (cells.reduce((s,x)=>s+x.voltage,0)/cells.length).toFixed(3), v_std: 0 }
    }
  },[cells])

  const localSoc = React.useMemo(()=>{
    const cap = 2.5, effC=0.92, effD=0.94
    let s = 0.7 * cap; const out=[]
    for(const p of profile){ const i=p.currentA; if(i>=0) s=Math.min(cap, s + i*effC); else s=Math.max(0, s + i/effD); out.push({hour:p.hour, soc_pct:+((s/cap)*100).toFixed(2)}) }
    return {trajectory: out, final_soc_pct: out.at(-1)?.soc_pct ?? 70}
  },[profile])

  const localAnom = React.useMemo(()=>{
    const mean = a=> a.reduce((s,x)=>s+x,0)/a.length
    const std  = a=> {const m=mean(a); return Math.sqrt(a.map(x=>(x-m)**2).reduce((s,x)=>s+x,0)/a.length)||1e-6}
    return {
      anomalies: series.map(s=>{
        const mv=mean(s.voltage), sv=std(s.voltage), mt=mean(s.temperatureC), st=std(s.temperatureC);
        const points = s.voltage.map((v,i)=>{const zv=Math.abs((v-mv)/sv), zt=Math.abs(((s.temperatureC[i]||mt)-mt)/st); const score=0.6*zv+0.4*zt; return {t:i, score:+score.toFixed(3)} })
        const maxScore = Math.max(...points.map(p=>p.score))
        const severity = maxScore>3?'critical':maxScore>2?'major':maxScore>1?'minor':'normal'
        return {id:s.id, max_score:maxScore, severity, points}
      })
    }
  },[series])

  const activeHealth = health.data || localHealth
  const activeSoc    = soc.data || localSoc
  const activeAnom   = anomaly.data || localAnom

  const avgSoC = (activeHealth.results.reduce((s,x)=>s+x.soc,0)/activeHealth.results.length).toFixed(1)
  const avgSoH = (activeHealth.results.reduce((s,x)=>s+x.soh,0)/activeHealth.results.length).toFixed(1)
  const critCount = activeAnom.anomalies.filter(a=>a.severity==='critical').length

  return (<div className="wrap">
    <div className="title" style={{ position: "relative" }}>
  {/* ✅ Back to Home button (top-right) */}
  <a
    href="https://energy-verse-portal.netlify.app/?feature=11"
    className="btn-back-top"
    style={{
      position: "absolute",
      top: "0",
      right: "0",
      background: "linear-gradient(90deg, #d8ff4b, #9aff64)",
      color: "#0b0f06",
      padding: "8px 16px",
      borderRadius: "10px",
      fontWeight: "700",
      textDecoration: "none",
      boxShadow: "0 0 14px rgba(190,255,90,0.55)",
      transition: "all 0.3s ease",
      zIndex: 1000,
    }}
    onMouseEnter={(e) =>
      (e.currentTarget.style.boxShadow = "0 0 22px rgba(200,255,100,0.9)")
    }
    onMouseLeave={(e) =>
      (e.currentTarget.style.boxShadow = "0 0 14px rgba(190,255,90,0.55)")
    }
  >
    ← Back to Home
  </a>

  <div>
    <h1
      style={{
        color: "#d8ff4b",
        textShadow: "0 0 10px rgba(200,255,80,0.6)",
        marginBottom: "4px",
      }}
    >
      ⚡ Battery & Storage — Dashboard
    </h1>
    <div
      className="sub"
      style={{
        color: "#baff7b",
        textShadow: "0 0 6px rgba(180,255,100,0.4)",
      }}
    >
      AI-powered cell analytics • charge cycles • anomalies
    </div>
  </div>
</div>


    <div className="kpis">
      <KPI label="Avg SoC" value={`${avgSoC}%`} hint="mean across cells"/>
      <KPI label="Avg SoH" value={`${avgSoH}%`} hint="estimated from cycles & temp"/>
      <KPI label="Cells Hot" value={activeHealth.results.filter(r=>r.flags.hot).length} hint="temp > 45°C"/>
      <KPI label="Critical Alerts" value={critCount} hint="from anomaly scores"/>
    </div>

    <div className="grid" style={{marginTop:16}}>
      <div className="leftcol">
        <div className="card">
          <h3 style={{marginTop:0}}>Cells</h3>
          <EditableTable
            rows={cells}
            setRows={setCells}
            addLabel="Add Cell"
            columns={[
              {key:'id',label:'ID'}, {key:'cycles',label:'Cycles',type:'number'},
              {key:'temperatureC',label:'Temp (°C)',type:'number',step:'0.1'},
              {key:'voltage',label:'Voltage',type:'number',step:'0.01'},
              {key:'currentA',label:'Current (A)',type:'number',step:'0.1'},
              {key:'capacityAh',label:'Capacity (Ah)',type:'number',step:'0.1'},
            ]}
          />
        </div>

       <div className="card">
  <h3 style={{ marginTop: 0 }}>Charge/Discharge Profile (24h)</h3>

  {/* Buttons Row */}
  <div className="profile-buttons">
    <button onClick={() => generateProfile({})}>Generate (Default)</button>
    <button
      onClick={() =>
        generateProfile({
          chargeStart: 0,
          chargeEnd: 5,
          disStart: 10,
          disEnd: 18,
          restStart: 19,
          restEnd: 23,
          chargeA: 1.5,
          disA: -0.8,
          restA: 0.2,
        })
      }
    >
      Peak Day
    </button>
  </div>

  {/* Scrollable Table */}
  <div className="profile-wrapper">
    <table className="profile-table">
      <thead>
        <tr>
          <th>Hour</th>
          <th>Current (A)</th>
        </tr>
      </thead>
      <tbody>
        {profile.map((p, i) => (
          <tr key={i}>
            <td>{p.hour}</td>
            <td>
              <input
                type="number"
                step="0.1"
                value={p.currentA}
                onChange={(e) => {
                  const next = profile.slice();
                  next[i] = { ...next[i], currentA: Number(e.target.value) };
                  setProfile(next);
                }}
              />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>

  {/* Tip Line */}
  <div className="tiny" style={{ marginTop: 6, color: "var(--muted)" }}>
    Tip: Positive = charge, Negative = discharge.
  </div>
</div>


        <div className="card">
          <h3 style={{marginTop:0}}>Anomaly Series</h3>
          {series.map((s,i)=>(
            <div key={i} style={{border:'1px dashed var(--border)',borderRadius:10,padding:10,marginBottom:10}}>
              <div className="row">
                <label style={{margin:0}}>ID</label>
                <input value={s.id} onChange={e=>updateSeriesId(i,e.target.value)} style={{width:'120px'}}/>
                <button onClick={()=>delSeries(i)} style={{background:'#ef4444'}}>Remove</button>
              </div>
              <label>Voltage (comma-separated)</label>
              <input value={s.voltage.join(',')} onChange={e=>updateSeriesField(i,'voltage',e.target.value)} />
              <label>Temperature (comma-separated)</label>
              <input value={s.temperatureC.join(',')} onChange={e=>updateSeriesField(i,'temperatureC',e.target.value)} />
            </div>
          ))}
          <div className="row"><button onClick={addSeries}>Add Series</button></div>
        </div>
      </div>

      <div className="rightcol">
        <div className="card col-span-8">
          <h3 style={{marginTop:0}}>Pack Health — SoC & SoH per Cell</h3>
          <ResponsiveContainer width="100%" height={260}>
            <LineChart data={ (health.data||localHealth).results.map((r,i)=>({i,soc:r.soc,soh:r.soh})) }>
              <CartesianGrid strokeDasharray="3 3"/><XAxis dataKey="i"/><YAxis/><Tooltip/><Legend/>
              <Line type="monotone" dataKey="soc" />
              <Line type="monotone" dataKey="soh" />
            </LineChart>
          </ResponsiveContainer>
          <table style={{marginTop:10}}>
            <thead><tr><th>Cell</th><th>SoC %</th><th>SoH %</th><th>RUL cycles</th><th>Flags</th></tr></thead>
            <tbody>{(health.data||localHealth).results.map(r=>(
              <tr key={r.id}>
                <td>{r.id}</td><td>{r.soc}</td><td>{r.soh}</td><td>{r.rul_cycles}</td>
                <td>
                  {r.flags.hot && <span className="badge bad">hot</span>}
                  {' '}
                  {r.flags.lowV && <span className="badge">lowV</span>}
                </td>
              </tr>
            ))}</tbody>
          </table>
        </div>

        <div className="card col-span-4">
          <h3 style={{marginTop:0}}>Forecast — SoC trajectory (24h)</h3>
          <ResponsiveContainer width="100%" height={260}>
            <LineChart data={(soc.data||localSoc).trajectory}>
              <CartesianGrid strokeDasharray="3 3"/><XAxis dataKey="hour"/><YAxis/><Tooltip/><Legend/>
              <Line type="monotone" dataKey="soc_pct" />
            </LineChart>
          </ResponsiveContainer>
          <div className="muted" style={{marginTop:8}}>Final SoC: <b>{(soc.data||localSoc).final_soc_pct}%</b></div>
        </div>

        <div className="card col-span-12">
          <h3 style={{marginTop:0}}>Anomaly Scores</h3>
          <div style={{display:'grid',gridTemplateColumns:'repeat(3,1fr)',gap:16}}>
            {(anomaly.data||localAnom).anomalies.map(a => (
              <div className="card" key={a.id} style={{padding:12}}>
                <div style={{display:'flex',justifyContent:'space-between',alignItems:'center'}}>
                  <div><b>{a.id}</b></div>
                  <span className={`badge ${a.severity==='critical'?'bad':''}`}>{a.severity}</span>
                </div>
                <div style={{height:180}}>
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={a.points}>
                      <CartesianGrid strokeDasharray="3 3"/><XAxis dataKey="t"/><YAxis/><Tooltip/><Legend/>
                      <Line type="monotone" dataKey="score" />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  </div>)
}

createRoot(document.getElementById('root')).render(<App/>)
